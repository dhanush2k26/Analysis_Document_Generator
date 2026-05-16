s=open('tmp/analysis_document_out_attrfixed.xml','rb').read().decode('utf-8',errors='replace')
needle='<w:t </w:t>'
idx=s.find(needle)
print('idx',idx)
start=max(0,idx-120)
print(s[start:idx+120])
