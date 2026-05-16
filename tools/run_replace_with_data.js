const fs = require('fs');
const path = require('path');
const xmlPath = path.resolve(__dirname, '..', 'tmp', 'analysis_document.xml');
const outPath = path.resolve(__dirname, '..', 'tmp', 'analysis_document_out.xml');
if (!fs.existsSync(xmlPath)) { console.error('Missing', xmlPath); process.exit(1); }
let xml = fs.readFileSync(xmlPath,'utf8');

function escapeXml(unsafe) {
  return unsafe
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function replacePlaceholdersAcrossRuns(xml, data) {
  const tRegex = /<w:t[^>]*>([\s\S]*?)<\/w:t>/g;
  const matches = [];
  let m;
  while ((m = tRegex.exec(xml)) !== null) {
    const rawText = m[1] || '';
    const normText = rawText.replace(/\u00A0/g, ' ').replace(/\u200B/g, '');
    matches.push({ full: m[0], text: normText, raw: rawText });
  }
  if (matches.length === 0) return { xml, replaced: new Set() };
  const texts = matches.map(mi => mi.text);
  const rawTexts = matches.map(mi => mi.raw);
  const buildConcat = () => texts.join('');
  const replacedTokens = new Set();
  Object.keys(data).forEach((k) => {
    const token = `{${k}}`;
    const value = data[k] != null ? String(data[k]) : '';
    const escaped = escapeXml(value);
    let concat = buildConcat();
    let searchFrom = 0;
    while (true) {
      const idx = concat.indexOf(token, searchFrom);
      if (idx === -1) break;
      let cum = 0; let first = -1; let last = -1;
      for (let i=0;i<texts.length;i++){
        const runStart = cum; const runEnd = cum + texts[i].length;
        if (first === -1 && idx >= runStart && idx < runEnd) first = i;
        if (first !== -1 && idx + token.length > runStart && idx + token.length <= runEnd) { last = i; break; }
        cum = runEnd;
      }
      if (first === -1) break;
      const runStarts = []; cum = 0; for (let i=0;i<texts.length;i++){ runStarts.push(cum); cum += texts[i].length; }
      const prefix = texts[first].slice(0, idx - runStarts[first]);
      const suffix = texts[last].slice(idx + token.length - runStarts[last]);
      texts[first] = prefix + escaped + suffix;
      for (let j=first+1;j<=last;j++) texts[j] = '';
      replacedTokens.add(token);
      concat = buildConcat();
      searchFrom = (prefix + escaped).length + runStarts[first];
    }
  });
  // rebuild
  let out = ''; let lastIndex = 0; tRegex.lastIndex = 0; let miIndex = 0; while ((m = tRegex.exec(xml)) !== null) {
    out += xml.slice(lastIndex, m.index);
    const opening = m[0].slice(0, m[0].indexOf(m[1]));
    const closing = '</w:t>';
    const originalNorm = matches[miIndex].text;
    const current = texts[miIndex] || '';
    let writeText;
    if (current === originalNorm) {
      writeText = rawTexts[miIndex] || '';
    } else {
      writeText = escapeXml(current);
    }
    out += opening + writeText + closing;
    lastIndex = m.index + m[0].length; miIndex++;
  }
  out += xml.slice(lastIndex);
  return { xml: out, replaced: replacedTokens };
}

const data = {
  project: 'Uniphy',
  date: '16/5/2026',
  developer: '',
  jiraNumber: 'SCRUM-2'
};

const result = replacePlaceholdersAcrossRuns(xml, data);
console.log('Replaced tokens:', Array.from(result.replaced));
fs.writeFileSync(outPath, result.xml, 'utf8');
console.log('Wrote', outPath);

// invoke repack script to produce docx
const { spawnSync } = require('child_process');
const repack = spawnSync('node', [path.resolve(__dirname, 'repack_from_src.js'), path.resolve(__dirname, '..', 'Analysis_Document_Formats.docx')], { stdio: 'inherit' });
if (repack.status !== 0) process.exit(repack.status);
