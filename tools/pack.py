"""Package a local browser build. Keep development dependencies outside of the ZIP."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
from html.parser import HTMLParser
import re

root = Path(__file__).resolve().parents[1]
html = (root / 'index.html').read_text(encoding='utf-8')
css = (root / 'style.css').read_text(encoding='utf-8')
bundle = (root / 'assets/game.js').read_text(encoding='utf-8')

class Elements(HTMLParser):
    def __init__(self):
        super().__init__()
        self.ids = set()

    def handle_starttag(self, tag, attrs):
        key = dict(attrs).get('id')
        if key:
            assert key not in self.ids, f"Duplicate id {key}"
            self.ids.add(key)

check = Elements()
check.feed(html)
assert {'shareButton','downloadButton'} <= check.ids
assert 'shareButton' in bundle and 'downloadButton' in bundle
assert 'data:image/png' in bundle and 'data:image/svg+xml' in bundle
assets = set(re.findall('assets/[a-zA-Z0-9.-]+', html + css))
assets.update(p.relative_to(root).as_posix() for p in (root/'assets').glob('*LICENSE*'))
output = root/'La-ruta-del-Movoi.zip'
with ZipFile(output, 'w', compression=ZIP_DEFLATED, compresslevel=6) as archive:
    for fn in ['index.html','style.css',*sorted(assets)]:
        archive.write(root / fn,fn)
with ZipFile(output) as archive:
    assert archive.testzip() is None
    print(archive.namelist())
    print(output.name, output.stat().st_size)
