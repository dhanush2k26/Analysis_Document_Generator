import re
p='tmp/analysis_document_out_attrfixed.xml'
s=open(p,'rb').read().decode('utf-8',errors='replace')
# replace '<w:t   </w:t>' with '<w:t></w:t>'
s2 = re.sub(r'<w:t\s+</w:t>', '<w:t></w:t>', s)
open('tmp/analysis_document_out_attrfixed2.xml','wb').write(s2.encode('utf-8'))
print('Wrote tmp/analysis_document_out_attrfixed2.xml')
