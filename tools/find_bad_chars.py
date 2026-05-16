b=open('tmp/analysis_document_out.xml','rb').read()
bad_indexes=[]
for i,byte in enumerate(b):
    if byte==0x9 or byte==0xA or byte==0xD:
        continue
    if byte<0x20:
        bad_indexes.append((i,byte))
        if len(bad_indexes)>200:
            break
print('Found',len(bad_indexes),'bad control bytes (showing up to 200)')
for i,byte in bad_indexes[:200]:
    print(i,hex(byte))
