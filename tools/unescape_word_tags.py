import re,sys
p='tmp/analysis_document_out.xml'
s=open(p,'rb').read().decode('utf-8',errors='replace')
# replace sequences like &lt;w:...&gt; with <w:...>
pattern=re.compile(r'(&lt;/?w:[^&]*?&gt;)')
changed=False

def unesc(m):
    global changed
    t=m.group(1)
    t2 = t.replace('&lt;','<').replace('&gt;','>').replace('&quot;','"').replace('&amp;','&').replace('&apos;','\'')
    changed=True
    return t2

s2 = pattern.sub(unesc,s)
if changed:
    out='tmp/analysis_document_out_unescaped.xml'
    open(out,'wb').write(s2.encode('utf-8'))
    print('Wrote',out)
else:
    print('No escaped tags found')
