"""Index visible files in the supplied Silkroad client without changing the archives."""
import json
from pathlib import Path
from pk2api import Pk2Stream

root = Path(__file__).resolve().parents[1]
cache = root / ".work"
cache.mkdir(exist_ok=True)
source = Path.home() / "Documents/Games/Srl"

for name in ("Data", "Map", "Music", "Media"):
    with Pk2Stream(source / (name + ".pk2"), "169841", read_only=True) as pk:
        entries = {
            f.get_full_path().replace("\\", "/"): [f.offset, f.size]
            for f in pk.iter_files()
        }
    (cache / (name + ".json")).write_text(json.dumps(entries))
    print(name, len(entries))
