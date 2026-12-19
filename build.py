"""Build the Chromium extension from the userscript using Python 3."""
import json
import re
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

root = Path(__file__).resolve().parent
ext = root / "extension"
source = (root / "WikiSpine.user.js").read_text(encoding="utf-8")
meta, panel = source.split("// ==/UserScript==\n", 1)
manifest = json.loads((ext / "manifest.json").read_text(encoding="utf-8"))
assert re.search(r"@version\s+([\d.]+)", meta)[1] == manifest["version"]
assert re.findall(r"@match\s+(\S+)", meta) == manifest["content_scripts"][0]["matches"]
(ext / "panel.js").write_bytes(panel.encode("utf-8"))
with ZipFile(root / "WikiSpine-Chrome.zip", "w") as out:
    for name in ("manifest.json", "open.html", "open.js", "panel.js"):
        out.writestr(ZipInfo(name), (ext / name).read_bytes(), compress_type=ZIP_DEFLATED)
