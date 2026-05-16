import sys
import zipfile
from pathlib import Path

if len(sys.argv) < 4:
    print("Usage: replace_docx_document.py <template.docx> <document.xml> <out.docx>")
    sys.exit(2)

template = Path(sys.argv[1])
docxml = Path(sys.argv[2])
out = Path(sys.argv[3])

if not template.exists():
    print(f"Template not found: {template}")
    sys.exit(1)
if not docxml.exists():
    print(f"Document XML not found: {docxml}")
    sys.exit(1)

with zipfile.ZipFile(template, 'r') as zin:
    with zipfile.ZipFile(out, 'w', compression=zipfile.ZIP_DEFLATED) as zout:
        for item in zin.infolist():
            name = item.filename
            if name == 'word/document.xml':
                # write the provided document.xml content
                with open(docxml, 'rb') as f:
                    data = f.read()
                zout.writestr(name, data)
                print(f"Replaced {name}")
            else:
                data = zin.read(name)
                zout.writestr(name, data)
                # print(f"Copied {name}")

print(f"Wrote {out}")
