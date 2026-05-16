from pathlib import Path
s=Path('tmp/template_document.xml').read_text(encoding='utf-8',errors='replace')
# insert {developer} into the first empty <w:t></w:t> encountered after the Developer label
s = s.replace('<w:r><w:t></w:t></w:r>', '<w:r><w:t>{developer}</w:t></w:r>', 1)
# replace the first occurrence of a literal SCRUM-2 (JIRA number) with placeholder
s = s.replace('SCRUM-2', '{jiraNumber}', 1)
Path('tmp/template_document_with_placeholders.xml').write_text(s,encoding='utf-8')
print('Wrote tmp/template_document_with_placeholders.xml')
