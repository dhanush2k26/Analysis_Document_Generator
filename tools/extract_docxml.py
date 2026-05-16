import sys, zipfile
from pathlib import Path

if len(sys.argv) < 3:
    print('Usage: extract_docxml.py <docx-file> <out-xml>')
    sys.exit(2)

src = Path(sys.argv[1])
out = Path(sys.argv[2])

if not src.exists():
    print('Source not found:', src)
    sys.exit(1)

with zipfile.ZipFile(src, 'r') as z:
    try:
        data = z.read('word/document.xml')
    except KeyError:
        print('word/document.xml not found in', src)
        sys.exit(1)

open(out, 'wb').write(data)
print('Wrote', out)
