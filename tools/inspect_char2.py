s=open('tmp/analysis_document_out.xml','rb').read().decode('utf-8',errors='replace')
idx=4051
print('char repr:',repr(s[idx]))
print('ord:',ord(s[idx]))
print(s[idx-40:idx+40])
