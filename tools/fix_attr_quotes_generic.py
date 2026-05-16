from pathlib import Path
import re
import sys
if len(sys.argv)<3:
    print('Usage: fix_attr_quotes_generic.py <in.xml> <out.xml>')
    sys.exit(2)

p=Path(sys.argv[1])
if not p.exists():
    print('input not found',p)
    sys.exit(1)
s=p.read_text(encoding='utf-8',errors='replace')
# convert =&quot;...&quot; to ="..."
s2 = re.sub(r'=(?:&quot;)([^&]*?)(?:&quot;)', r'="\1"', s)
Path(sys.argv[2]).write_text(s2,encoding='utf-8')
print('Wrote',sys.argv[2])
