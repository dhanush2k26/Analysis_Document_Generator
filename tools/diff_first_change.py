from difflib import SequenceMatcher
A=open('tmp/template_document.xml','rb').read().decode('utf-8',errors='replace')
B=open('tmp/analysis_document_out.xml','rb').read().decode('utf-8',errors='replace')
s=SequenceMatcher(None,A,B)
for tag,a0,a1,b0,b1 in s.get_opcodes():
    if tag!='equal':
        print(tag,a0,a1,b0,b1)
        print('Template snippet:',A[a0:a1][:400])
        print('Exported snippet:',B[b0:b1][:400])
        break
