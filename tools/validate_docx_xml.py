import sys, zipfile
from xml.etree import ElementTree as ET

if len(sys.argv) < 2:
    print('Usage: validate_docx_xml.py <docx-file>')
    sys.exit(2)

path = sys.argv[1]
errors = 0
with zipfile.ZipFile(path, 'r') as z:
    for info in z.infolist():
        name = info.filename
        if name.lower().endswith('.xml'):
            data = z.read(name)
            try:
                ET.fromstring(data)
            except ET.ParseError as e:
                errors += 1
                print(f'PARSE ERROR in {name}: {e}')
                # print a small snippet
                s = data.decode('utf-8', errors='replace')
                start = max(0, e.position[1]-40) if hasattr(e, 'position') else 0
                print('...snippet...')
                print(s[start:start+160])

print(f'Done. XML files checked: {len([i for i in z.infolist() if i.filename.lower().endswith(".xml")])}, errors: {errors}')
sys.exit(1 if errors else 0)
