"""Run from the webapp root after archiving iOS and building the Android bundle."""

import plistlib
from pathlib import Path
from zipfile import ZipFile

web = Path("dist/companion")
ios = Path("tmp/Companion-unsigned.xcarchive/Products/Applications/App.app")
android = Path("android/app/build/outputs/bundle/release/app-release.aab")
info = plistlib.loads((ios / "Info.plist").read_bytes())
if info["CFBundleIdentifier"] != "cl.derivastudio.companion":
    raise SystemExit("Unexpected iOS target")

files = {p.relative_to(web).as_posix(): p for p in web.rglob("*") if p.is_file()}
if not {"index.html", "main.js", "main.css"}.issubset(files):
    raise SystemExit("Incomplete Companion bundle")
with ZipFile(android) as bundle:
    for name, source in files.items():
        expected = source.read_bytes()
        if (ios / "public" / name).read_bytes() != expected:
            raise SystemExit(f"iPhone mismatch in {name}")
        if bundle.read("base/assets/public/" + name) != expected:
            raise SystemExit(f"Android mismatch in {name}")
print(f"Verified {len(files)} bundled files in both packages. Signing is checked separately.")
