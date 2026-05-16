import re
p='tmp/analysis_document_out.xml'
s=open(p,'rb').read().decode('utf-8',errors='replace')
# Replace patterns like =&quot;...&quot; with ="..."
s2 = re.sub(r'=(?:&quot;)([^&]*?)(?:&quot;)', r'="\1"', s)
open('tmp/analysis_document_out_attrfixed.xml','wb').write(s2.encode('utf-8'))
print('Wrote tmp/analysis_document_out_attrfixed.xml')
