s=open('tmp/analysis_document_out.xml','rb').read().decode('utf-8',errors='replace')
idx=3994
print('char at idx:',repr(s[idx]))
print('ord:',ord(s[idx]))
start=max(0,idx-40)
print(s[start:idx+40])
