"""Materialize a saved CRM model for Apple Mail, using its content-addressed reference."""
import hashlib
import http.client
from pathlib import Path
import re
import sys
import tempfile
from urllib.parse import quote


def materialize(ref, name):
    match = re.fullmatch(r"clientDocuments/[0-9]+/([0-9a-f]{64})_[\w.() -]+", ref)
    if not match or Path(name).name != name or not name.lower().endswith(".pdf") or any(ord(c) < 32 for c in name):
        raise ValueError("Neplatný odkaz nebo název modelace.")
    limit = 10 * 1024 * 1024
    conn = http.client.HTTPConnection("127.0.0.1", 48730, timeout=20)
    try:
        conn.request("GET", "/file?ref=" + quote(ref, safe=""))
        response = conn.getresponse()
        if response.status != 200:
            raise ValueError("Uložená modelace není dostupná v diskovém úložišti CRM.")
        content = response.read(limit + 1)
    finally:
        conn.close()
    if len(content) > limit or b"%PDF-" not in content[:1024] or hashlib.sha256(content).hexdigest() != match[1]:
        raise ValueError("Obsah souboru neodpovídá uložené modelaci.")
    path = Path(tempfile.mkdtemp(prefix="filip-crm-model-")) / name
    path.write_bytes(content)
    return path


if __name__ == "__main__":
    try:
        print(materialize(*sys.argv[1:]))
    except (ValueError, OSError, http.client.HTTPException) as exc:
        sys.exit(f"Modelaci se nepodařilo připojit. {exc}")
