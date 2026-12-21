#!/usr/bin/env python3
import base64
import hmac
import time
import hashlib
import json
import os
import re
import shutil
import sys
import tempfile
import plistlib
import threading
import subprocess
from datetime import datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlparse


PORT = int(os.environ.get("FILIP_CRM_STORAGE_PORT", "48730"))
DEFAULT_BASE_DIR = Path.home() / "Library" / "Application Support" / "FILIP CRM" / "data"
BASE_DIR = Path(os.environ.get("FILIP_CRM_DATA_DIR", str(DEFAULT_BASE_DIR))).expanduser()
STATE_FILE = BASE_DIR / "state" / "crm-state.json"
BACKUP_DIR = BASE_DIR / "backups"
ATTACHMENT_DIR = BASE_DIR / "attachments"
LOG_DIR = BASE_DIR / "logs"
MAX_BODY = 250 * 1024 * 1024
ALLOWED_ORIGINS = {"https://filipsolar202-blip.github.io", "http://127.0.0.1:48730", "http://localhost:48730", "null"}


STATE_LOCK = threading.RLock()


def revision(content):
    return hashlib.sha256(content).hexdigest()


def mobile_changes():
    agent = Path.home() / "Library/LaunchAgents/cz.filipcrm.drive-snapshot.plist"
    if not agent.exists():
        return []
    root = Path(plistlib.loads(agent.read_bytes())["ProgramArguments"][-1])
    folder = root / "FILIP CRM – automatické zálohy"
    folder_id = subprocess.check_output(["/usr/bin/xattr", "-p", "com.google.drivefs.item-id#S", str(folder)], text=True).strip()
    prefix = "FILIP-CRM-mobil-" + folder_id + "-"
    result = []
    for path in root.glob(prefix + "*.json"):
        if path.is_symlink() or path.stat().st_size > MAX_BODY:
            continue
        batch = json.loads(path.read_bytes())
        if (isinstance(batch, dict) and isinstance(batch.get("edits"), list)
                and batch.get("folder") == folder_id and isinstance(batch.get("at"), str)
                and re.fullmatch(r"[a-f0-9-]{36}", str(batch.get("id", "")))
                and path.name == prefix + batch["id"] + ".json"):
            result.append(batch)
    return result


def now_stamp():
    return datetime.now().strftime("%Y-%m-%d_%H-%M-%S")


def safe_name(value, fallback="soubor"):
    value = str(value or fallback)
    value = re.sub(r"[^\w.\-() ]+", "_", value, flags=re.UNICODE).strip(" .")
    return value[:120] or fallback


def ensure_dirs():
    for path in (STATE_FILE.parent, BACKUP_DIR, ATTACHMENT_DIR, LOG_DIR):
        path.mkdir(parents=True, exist_ok=True)


def origin_allowed(handler):
    origin = handler.headers.get("Origin")
    return not origin or origin in ALLOWED_ORIGINS


def atomic_write(path: Path, text: str):
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(prefix=path.name + ".", dir=str(path.parent))
    with os.fdopen(fd, "w", encoding="utf-8") as f:
        f.write(text)
    os.replace(tmp, path)


def read_state():
    if not STATE_FILE.exists():
        return None
    with STATE_FILE.open("r", encoding="utf-8") as f:
        return json.load(f)


def backup_state_file(reason="auto"):
    if not STATE_FILE.exists():
        return None
    target = BACKUP_DIR / f"{now_stamp()}_{safe_name(reason)}_crm-state.json"
    shutil.copy2(STATE_FILE, target)
    return str(target)


def backup_info(path: Path):
    state = None
    try:
        with path.open("r", encoding="utf-8") as f:
            state = json.load(f)
    except Exception:
        state = None
    return {
        "name": path.name,
        "path": str(path),
        "size": path.stat().st_size,
        "updatedAt": datetime.fromtimestamp(path.stat().st_mtime).isoformat(timespec="seconds"),
        "counts": counts(state),
    }


def list_backups():
    if not BACKUP_DIR.exists():
        return []
    return [
        backup_info(path)
        for path in sorted(BACKUP_DIR.glob("*_crm-state.json"), key=lambda p: p.stat().st_mtime, reverse=True)
        if path.is_file()
    ]


def backup_path_from_name(name):
    safe = Path(str(name or "")).name
    target = (BACKUP_DIR / safe).resolve()
    root = BACKUP_DIR.resolve()
    if not str(target).startswith(str(root)) or not target.exists() or not target.is_file():
        return None
    return target


def decode_data_url(data_url):
    if not isinstance(data_url, str) or not data_url.startswith("data:") or "," not in data_url:
        return None, None
    meta, raw = data_url.split(",", 1)
    mime = "application/octet-stream"
    m = re.match(r"data:([^;]+)", meta)
    if m:
        mime = m.group(1)
    return mime, base64.b64decode(raw)


def attachment_ref(contract_id, attachment, collection="contracts"):
    att_id = safe_name(attachment.get("id") or now_stamp(), "priloha")
    name = safe_name(attachment.get("name") or "priloha")
    return f"{collection}/{safe_name(contract_id, 'bez-zaznamu')}/{att_id}_{name}"


def store_client_file(client_id, data):
    name = safe_name(data.get("name"), "podklad")
    if Path(name).suffix.lower() not in {".pdf", ".png", ".jpg", ".jpeg", ".webp", ".docx", ".xlsx", ".pptx", ".txt"}:
        raise ValueError("Nepodporovaný formát podkladu")
    mime, content = decode_data_url(data.get("dataUrl"))
    if not content or len(content) > 10 * 1024 * 1024:
        raise ValueError("Podklad musí mít nejvýše 10 MB")
    digest = hashlib.sha256(content).hexdigest()
    ref = f"clientDocuments/{safe_name(client_id, 'klient')}/{digest}_{name}"
    target = ATTACHMENT_DIR / ref
    target.parent.mkdir(parents=True, exist_ok=True)
    if not target.exists():
        with tempfile.NamedTemporaryFile(dir=target.parent, delete=False) as f:
            f.write(content)
            temp_path = f.name
        os.replace(temp_path, target)
    return {"name": data.get("name") or name, "size": len(content), "type": mime,
            "fileRef": ref, "storage": "disk"}


def externalize_attachments(state):
    changed = 0
    records = [("contracts", row) for row in state.get("contracts", [])] if isinstance(state, dict) else []
    records += [("insuranceClaims", row) for row in state.get("insuranceClaims", [])] if isinstance(state, dict) else []
    for collection, contract in records:
        if not isinstance(contract, dict):
            continue
        contract_id = contract.get("id") or "bez-zaznamu"
        attachments = contract.get("attachments")
        if not isinstance(attachments, list):
            continue
        for attachment in attachments:
            if not isinstance(attachment, dict):
                continue
            data_url = attachment.get("dataUrl")
            if not data_url:
                continue
            mime, payload = decode_data_url(data_url)
            if not payload:
                continue
            if collection == "insuranceClaims":
                owner = safe_name(contract.get("syncId") or contract_id, "udalost")
                digest = hashlib.sha256(payload).hexdigest()[:20]
                ref = f"insuranceClaims/{owner}/{digest}_{safe_name(attachment.get('name'), 'priloha')}"
            else:
                ref = attachment.get("fileRef") or attachment_ref(contract_id, attachment, collection)
            target = (ATTACHMENT_DIR / ref).resolve()
            if ATTACHMENT_DIR.resolve() not in target.parents:
                raise ValueError("Neplatný odkaz na přílohu")
            if collection == "insuranceClaims" and attachment.get("fileRef") == ref and target.is_file() and target.read_bytes() == payload:
                continue
            target.parent.mkdir(parents=True, exist_ok=True)
            with target.open("wb") as f:
                f.write(payload)
            attachment["fileRef"] = ref
            attachment["storage"] = "disk"
            attachment["type"] = attachment.get("type") or mime
            attachment["size"] = attachment.get("size") or len(payload)
            attachment["savedAt"] = datetime.now().isoformat(timespec="seconds")
            # Claims must remain portable in JSON/Google backups, even on another device.
            if collection != "insuranceClaims":
                attachment.pop("dataUrl", None)
            changed += 1
    for client in state.get("clients", []):
        for document in client.get("documents", []):
            for entry in [document] + document.get("revisions", []):
                file = entry.get("file")
                if isinstance(file, dict) and file.get("dataUrl"):
                    entry["file"] = store_client_file(client.get("id"), file)
                    changed += 1
    return changed


def counts(state):
    state = state or {}
    contracts = state.get("contracts") or []
    claims = state.get("insuranceClaims") or []
    attachments = sum(len(c.get("attachments") or []) for c in contracts + claims if isinstance(c, dict))
    attachments += sum(len(c.get("documents") or []) for c in state.get("clients", []) if isinstance(c, dict))
    return {
        "clients": len(state.get("clients") or []),
        "contracts": len(contracts),
        "deals": len(state.get("deals") or []),
        "opportunities": len(state.get("opportunities") or []),
        "insuranceClaims": len(claims),
        "notes": len(state.get("notes") or []),
        "attachments": attachments,
    }


def json_response(handler, status, payload):
    body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    handler.send_response(status)
    handler.send_header("Content-Type", "application/json; charset=utf-8")
    handler.send_header("Content-Length", str(len(body)))
    origin = handler.headers.get("Origin")
    if origin in ALLOWED_ORIGINS:
        handler.send_header("Access-Control-Allow-Origin", origin)
        handler.send_header("Vary", "Origin")
    handler.send_header("Access-Control-Allow-Headers", "Content-Type")
    handler.send_header("Access-Control-Allow-Methods", "GET,POST,OPTIONS")
    handler.send_header("Access-Control-Allow-Private-Network", "true")
    handler.end_headers()
    handler.wfile.write(body)


FORM_ID = re.compile(r"[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}")
FORM_TYPES = {"life-health","dps-visit","dps-call","life","family","claims","loans","consumer","investments","car","property","pets","liability","travel"}


def form_api(handler, ticket=None):
    if handler.headers.get("Origin") != "https://filipsolar202-blip.github.io" or handler.headers.get("Host") not in {"localhost:"+str(PORT), "127.0.0.1:"+str(PORT)}:
        return json_response(handler, 403, {"ok":False})
    try:
        drive = Path.home() / "Library/CloudStorage/GoogleDrive-filip.solar202@gmail.com"
        config = drive / "Můj disk" / "FILIP CRM – příjem dotazníků" / "pripojeni.json"
        config.stat()
        if ticket is not None:
            request, kind = ticket["id"], ticket["formId"]
            if not FORM_ID.fullmatch(request) or kind not in FORM_TYPES:
                raise ValueError()
            secret = json.loads(config.read_text())["secret"]
            expires = int((time.time()+90*86400)*1000)
            mac = hmac.digest(secret.encode(), f"{request}|{kind}|{expires}".encode(), "sha256")
            result = {"expires":expires,"signature":base64.urlsafe_b64encode(mac).decode().rstrip("=")}
        else:
            query = parse_qs(urlparse(handler.path).query)
            if "id" in query:
                request = query["id"][0]
                if not FORM_ID.fullmatch(request):
                    raise ValueError()
                file = config.parent / ("odpoved-"+request+".json")
                if file.stat().st_size > 5100000:
                    raise ValueError()
                answer = json.loads(file.read_text())
                if answer.get("crmFormRequest") != request:
                    raise ValueError()
                result = {"answer":answer, "receivedAt":int(file.stat().st_mtime * 1000)}
            else:
                result = {"ids":[f.stem[7:] for f in config.parent.iterdir() if f.name.startswith("odpoved-") and f.suffix==".json" and FORM_ID.fullmatch(f.stem[7:])]}
        return json_response(handler, 200, {"ok":True, **result})
    except (ValueError, KeyError, TypeError, OSError) as exc:
        handler.log_message("form-api: %s (%s)", type(exc).__name__, getattr(exc,"errno",None))
        return json_response(handler, 503, {"ok":False,"error":"Zkontrolujte připojení Google Disku."})


class Handler(BaseHTTPRequestHandler):
    server_version = "FILIPCRMStorage/1.0"

    def log_message(self, fmt, *args):
        try:
            LOG_DIR.mkdir(parents=True, exist_ok=True)
            with (LOG_DIR / "local-storage.log").open("a", encoding="utf-8") as f:
                f.write("[%s] %s\n" % (datetime.now().isoformat(timespec="seconds"), fmt % args))
        except OSError:
            pass

    def do_OPTIONS(self):
        if not origin_allowed(self):
            self.send_response(403)
            self.end_headers()
            return
        self.send_response(204)
        origin = self.headers.get("Origin")
        if origin in ALLOWED_ORIGINS:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Access-Control-Allow-Methods", "GET,POST,OPTIONS")
        self.send_header("Access-Control-Allow-Private-Network", "true")
        self.end_headers()

    def do_GET(self):
        ensure_dirs()
        parsed = urlparse(self.path)
        if parsed.path == "/mobile-changes":
            if not origin_allowed(self):
                return json_response(self, 403, {"ok": False})
            try:
                return json_response(self, 200, mobile_changes())
            except (OSError, ValueError, KeyError):
                return json_response(self, 503, {"error": "Disk není připraven"})
        if parsed.path == "/form-inbox":
            return form_api(self)
        if parsed.path == "/status":
            state = read_state()
            json_response(self, 200, {
                "ok": True,
                "baseDir": str(BASE_DIR),
                "stateFile": str(STATE_FILE),
                "hasState": state is not None,
                "updatedAt": datetime.fromtimestamp(STATE_FILE.stat().st_mtime).isoformat(timespec="seconds") if STATE_FILE.exists() else "",
                "counts": counts(state),
            })
            return
        if parsed.path == "/state":
            content = STATE_FILE.read_bytes() if STATE_FILE.exists() else b""
            state = json.loads(content) if content else None
            json_response(self, 200, {
                "ok": True,
                "state": state,
                "revision": revision(content),
                "hasState": state is not None,
                "updatedAt": datetime.fromtimestamp(STATE_FILE.stat().st_mtime).isoformat(timespec="seconds") if STATE_FILE.exists() else "",
                "counts": counts(state),
            })
            return
        if parsed.path == "/backups":
            json_response(self, 200, {
                "ok": True,
                "backups": list_backups(),
            })
            return
        if parsed.path == "/file":
            qs = parse_qs(parsed.query)
            ref = unquote((qs.get("ref") or [""])[0])
            target = (ATTACHMENT_DIR / ref).resolve()
            root = ATTACHMENT_DIR.resolve()
            if root not in target.parents or not target.is_file():
                json_response(self, 404, {"ok": False, "error": "Soubor nenalezen."})
                return
            mime = "application/octet-stream"
            name = target.name.lower()
            if name.endswith(".pdf"):
                mime = "application/pdf"
            elif name.endswith((".png", ".jpg", ".jpeg", ".gif", ".webp")):
                mime = "image/" + ("jpeg" if name.endswith((".jpg", ".jpeg")) else name.rsplit(".", 1)[-1])
            payload = target.read_bytes()
            self.send_response(200)
            self.send_header("Content-Type", mime)
            self.send_header("Content-Length", str(len(payload)))
            origin = self.headers.get("Origin")
            if origin in ALLOWED_ORIGINS:
                self.send_header("Access-Control-Allow-Origin", origin)
                self.send_header("Vary", "Origin")
            self.send_header("Access-Control-Allow-Private-Network", "true")
            self.end_headers()
            self.wfile.write(payload)
            return
        json_response(self, 404, {"ok": False, "error": "Neznámá adresa."})

    def do_POST(self):
        ensure_dirs()
        parsed = urlparse(self.path)
        if not origin_allowed(self):
            json_response(self, 403, {"ok": False, "error": "Tento web nemá povolený přístup k lokálnímu CRM pomocníkovi."})
            return
        length = int(self.headers.get("Content-Length") or 0)
        if length > MAX_BODY:
            json_response(self, 413, {"ok": False, "error": "Data jsou moc velká."})
            return
        raw = self.rfile.read(length)
        try:
            payload = json.loads(raw.decode("utf-8") or "{}")
        except Exception as e:
            json_response(self, 400, {"ok": False, "error": "Neplatný JSON: " + str(e)})
            return
        if parsed.path == "/form-ticket":
            return form_api(self,payload)
        if parsed.path == "/client-file":
            try:
                file = store_client_file(payload.get("clientId"), payload)
                json_response(self, 200, {"ok": True, "file": file})
            except Exception as e:
                json_response(self, 400, {"ok": False, "error": str(e)})
            return
        if parsed.path == "/state":
            state = payload.get("state")
            if not isinstance(state, dict):
                json_response(self, 400, {"ok": False, "error": "Chybí CRM data."})
                return
            with STATE_LOCK:
                if STATE_FILE.exists():
                    current = STATE_FILE.read_bytes()
                    old = json.loads(current)
                    if old.get("clients") and not state.get("clients"):
                        return json_response(self, 409, {"ok": False, "error": "Prázdný seznam klientů nelze automaticky zapsat přes existující CRM."})
                    if old.get("_investmentRepair") and state.get("_investmentRepair") != old["_investmentRepair"]:
                        return json_response(self, 409, {"ok": False, "error": "Na disku je opravené portfolio. Načtěte aktuální data."})
                    applied = set(old.get("_mobileApplied", []))
                    if ((payload.get("revision") or applied) and payload.get("revision") != revision(current)
                            or not applied.issubset(state.get("_mobileApplied", []))):
                        return json_response(self, 409, {"ok": False, "error": "Stará verze CRM"})
                previous_backup = None
                if STATE_FILE.exists() and payload.get("backup", True):
                    previous_backup = backup_state_file(payload.get("reason") or "pred-ulozenim")
                attachment_count = externalize_attachments(state)
                state.setdefault("_diskStorage", {})
                state["_diskStorage"].update({
                    "savedAt": datetime.now().isoformat(timespec="seconds"),
                    "baseDir": str(BASE_DIR),
                    "attachmentsExternalized": attachment_count,
                })
                saved = json.dumps(state, ensure_ascii=False, indent=2)
                atomic_write(STATE_FILE, saved)
                json_response(self, 200, {
                    "ok": True,
                    "state": state,
                    "stateFile": str(STATE_FILE),
                    "revision": revision(saved.encode()),
                    "backup": previous_backup,
                    "counts": counts(state),
                    "attachmentsExternalized": attachment_count,
                })
            return
        if parsed.path == "/backup":
            target = backup_state_file(payload.get("reason") or "manual")
            json_response(self, 200, {"ok": True, "backup": target, "backups": list_backups()})
            return
        if parsed.path == "/restore-backup":
            target = backup_path_from_name(payload.get("name"))
            if not target:
                json_response(self, 404, {"ok": False, "error": "Záloha nenalezena."})
                return
            with STATE_LOCK:
                previous_backup = backup_state_file("pred-obnovou-ze-zalohy")
                content = target.read_bytes()
                state = json.loads(content)
                atomic_write(STATE_FILE, content.decode("utf-8"))
            json_response(self, 200, {
                "ok": True,
                "state": state,
                "revision": revision(content),
                "restored": backup_info(target),
                "backup": previous_backup,
                "counts": counts(state),
            })
            return
        json_response(self, 404, {"ok": False, "error": "Neznámá adresa."})


def main():
    ensure_dirs()
    server = ThreadingHTTPServer(("127.0.0.1", PORT), Handler)
    print(f"FILIP CRM lokální úložiště běží.")
    print(f"Data: {BASE_DIR}")
    print(f"Kontrola: http://127.0.0.1:{PORT}/status")
    server.serve_forever()


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        sys.exit(0)
