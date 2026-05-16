import sys
fn='tmp/analysis_document_out.xml'
idx=3994
b=open(fn,'rb').read()
start=max(0,idx-40)
seg=b[start:idx+40]
print(seg)
print(seg.hex())
