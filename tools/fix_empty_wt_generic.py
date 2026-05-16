from pathlib import Path
import re
import sys
if len(sys.argv)<3:
    print('Usage: fix_empty_wt_generic.py <in.xml> <out.xml>')
    sys.exit(2)

p=Path(sys.argv[1])
if not p.exists():
    print('input not found',p)
    sys.exit(1)
s=p.read_text(encoding='utf-8',errors='replace')
s2 = re.sub(r'<w:t\s+</w:t>', '<w:t></w:t>', s)
Path(sys.argv[2]).write_text(s2,encoding='utf-8')
print('Wrote',sys.argv[2])
