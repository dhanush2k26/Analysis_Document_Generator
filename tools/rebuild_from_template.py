from difflib import SequenceMatcher
from pathlib import Path
import re

tpl_path=Path('tmp/template_document.xml')
exp_path=Path('tmp/analysis_document_out.xml')
assert tpl_path.exists() and exp_path.exists()
A=tpl_path.read_text(encoding='utf-8',errors='replace')
B=exp_path.read_text(encoding='utf-8',errors='replace')

s=SequenceMatcher(None,A,B)
replacements={}
for tag,a0,a1,b0,b1 in s.get_opcodes():
    if tag=='replace':
        ta=A[a0:a1]
        if re.match(r'^\{[^}]+\}$', ta):
            replacements[ta]=B[b0:b1]

print('Recovered',len(replacements),'placeholders:')
for k,v in replacements.items():
    print(k,'->',v[:60].replace('\n',' '))

# Apply replacements to template with XML escaping
import html
out = A
for k,v in replacements.items():
    esc = (v.replace('&','&amp;').replace('<','&lt;').replace('>','&gt;')
            .replace('"','&quot;').replace("'","&apos;"))
    out = out.replace(k, esc)

out_path=Path('tmp/rebuilt_document.xml')
out_path.write_text(out, encoding='utf-8')
print('Wrote', out_path)

# inject into template docx
import subprocess
res = subprocess.run(['python','tools/replace_docx_document.py','template/Analysis_Document_Template.docx',str(out_path),'tmp/exported_analysis_rebuilt.docx'])
print('replace exit',res.returncode)
