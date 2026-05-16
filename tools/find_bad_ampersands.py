s=open('tmp/analysis_document_out.xml','rb').read().decode('utf-8',errors='replace')
valid_prefixes=('lt;','gt;','amp;','quot;','apos;','#')
bad=[]
for i,ch in enumerate(s):
    if ch=='&':
        rest=s[i+1:i+10]
        if not rest.startswith(valid_prefixes):
            bad.append((i,rest[:10]))
            if len(bad)>200:
                break
print('Found',len(bad),'ampersands not followed by standard entities (showing up to 200)')
for i,r in bad[:200]:
    print(i, r)
