s=open('tmp/analysis_document_out.xml','rb').read().decode('utf-8',errors='replace')
idx=4051
for i in range(idx, idx+30):
    ch=s[i]
    print(i, repr(ch), hex(ord(ch)))
print('next 60 chars:')
print(s[idx:idx+60])
