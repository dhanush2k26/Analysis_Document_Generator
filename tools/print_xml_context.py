import sys
if len(sys.argv)<3:
    print('Usage: print_xml_context.py <file> <index>')
    sys.exit(2)
fn=sys.argv[1]
idx=int(sys.argv[2])
s=open(fn,'rb').read().decode('utf-8',errors='replace')
start=max(0,idx-250)
end=idx+250
print(s[start:end])
