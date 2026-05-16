from xml.etree import ElementTree as ET
s=open('tmp/analysis_document_out.xml','rb').read().decode('utf-8',errors='replace')
try:
    ET.fromstring(s)
    print('Parsed OK')
except ET.ParseError as e:
    print('Error:',e)
    print('position:',e.position)
    line,col = e.position
    lines = s.splitlines(True)
    idx=0
    for i in range(line-1):
        idx += len(lines[i])
    idx += col
    print('approx char index:',idx)
    start=max(0,idx-120)
    print('context around error:')
    print(s[start:idx+120])
