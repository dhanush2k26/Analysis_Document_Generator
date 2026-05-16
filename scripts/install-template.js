#!/usr/bin/env node
/*
  install-template.js

  Usage:
    node scripts/install-template.js /path/to/your/Analysis_Test_Document_Formats.docx

  This script copies the provided DOCX into the extension's template folder
  as both Analysis_Document_Template.docx and Test_Document_Template.docx
  (so both export flows work). It will overwrite existing template files.
*/

const fs = require('fs');
const path = require('path');

function usage() {
  console.log('Usage: node scripts/install-template.js /full/path/to/your/docx');
  process.exit(1);
}

const src = process.argv[2];
if (!src) usage();

if (!fs.existsSync(src)) {
  console.error('Source file not found:', src);
  process.exit(2);
}

const workspaceRoot = path.resolve(__dirname, '..');
const templateDir = path.join(workspaceRoot, 'template');
if (!fs.existsSync(templateDir)) fs.mkdirSync(templateDir, { recursive: true });

const destAnalysis = path.join(templateDir, 'Analysis_Document_Template.docx');
const destTest = path.join(templateDir, 'Test_Document_Template.docx');

try {
  // Install Test template as an exact copy
  fs.copyFileSync(src, destTest);
  console.log('Installed Test template:', destTest);
  // Also create an Analysis-only template by removing Test tables from document.xml
  const os = require('os');
  const { execSync } = require('child_process');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'install-template-'));
  const unzipDir = path.join(tmp, 'unzipped');
  fs.mkdirSync(unzipDir, { recursive: true });
  const tempZip = path.join(tmp, 'in.zip');
  fs.copyFileSync(src, tempZip);
  try {
    execSync(`powershell -NoProfile -Command "Expand-Archive -Force -Path '${tempZip}' -DestinationPath '${unzipDir}'"`, { stdio: 'inherit' });
  } catch (err) {
    console.error('Failed to expand source docx with PowerShell:', err.message);
    process.exit(4);
  }
  const docXmlPath = path.join(unzipDir, 'word', 'document.xml');
  if (!fs.existsSync(docXmlPath)) {
    console.error('document.xml not found in extracted source; aborting Analysis template creation');
    process.exit(5);
  }
  let xml = fs.readFileSync(docXmlPath, 'utf8');
  function normalizeXmlText(value) {
    return String(value || '').replace(/\u00A0/g, ' ').replace(/\u200B/g, '').replace(/\uFEFF/g, '').replace(/\s+/g, ' ').trim();
  }
  const TEST_SECTION_TOKENS = [
    'Test Environment',
    'Current Behavior',
    'Expected Behavior',
    'Steps/Scope for Testing',
    'Unit Test Cases',
    'Regression Testing'
  ];
  function stripTestSectionFromDocumentXml(xml) {
    if (!xml || typeof xml !== 'string') return xml;
    const bodyCloseIdx = xml.lastIndexOf('</w:body>');
    if (bodyCloseIdx === -1) return xml;
    const paragraphRe = /<w:p\b[\s\S]*?<\/w:p>/gi;
    let match;
    while ((match = paragraphRe.exec(xml)) !== null) {
      const paragraphText = Array.from(match[0].matchAll(/<w:t[^>]*>([\s\S]*?)<\/w:t>/gi), (item) => item[1]).join('');
      const normalized = normalizeXmlText(paragraphText);
      if (/^Test:?$/i.test(normalized) || /^Test\b/i.test(normalized)) {
        const trimmed = xml.slice(0, match.index) + xml.slice(bodyCloseIdx);
        return trimmed.replace(/<w:tbl[\s\S]*?<\/w:tbl>/gi, (tbl) => {
          const tableText = Array.from(tbl.matchAll(/<w:t[^>]*>([\s\S]*?)<\/w:t>/gi), (item) => item[1]).join('');
          const normalizedTable = normalizeXmlText(tableText);
          return TEST_SECTION_TOKENS.some((token) => normalizedTable.indexOf(token) !== -1) ? '' : tbl;
        });
      }
    }
    return xml.replace(/<w:tbl[\s\S]*?<\/w:tbl>/gi, (tbl) => {
      const tableText = Array.from(tbl.matchAll(/<w:t[^>]*>([\s\S]*?)<\/w:t>/gi), (item) => item[1]).join('');
      const normalizedTable = normalizeXmlText(tableText);
      return TEST_SECTION_TOKENS.some((token) => normalizedTable.indexOf(token) !== -1) ? '' : tbl;
    });
  }
  // Preserve any existing Analysis paragraph (may be split across runs)
  let analysisParaXml = null;
  try {
    const paraRe = /(<w:p[\s\S]*?<\/w:p>)/gi;
    let m;
    while ((m = paraRe.exec(xml)) !== null) {
      const paraXml = m[1];
      const texts = Array.from(paraXml.matchAll(/<w:t[^>]*>([\s\S]*?)<\/w:t>/gi), r => r[1]).join('');
      if (texts && /analysis:/i.test(texts.replace(/\s+/g, ' '))) {
        analysisParaXml = paraXml;
        // remove from original xml so strip doesn't accidentally drop it
        xml = xml.slice(0, m.index) + xml.slice(m.index + paraXml.length);
        break;
      }
    }
  } catch (err) {
    console.warn('Failed to extract existing Analysis paragraph:', err && err.message);
  }

  // Strip Test sections and also remove explicit table positioning (<w:tblpPr>)
  let stripped = stripTestSectionFromDocumentXml(xml);
  // remove both self-closing and explicit <w:tblpPr> elements
  let cleaned = stripped.replace(/<w:tblpPr[\s\S]*?\/>/gi, '');
  cleaned = cleaned.replace(/<w:tblpPr[\s\S]*?<\/w:tblpPr>/gi, '');

  // If we extracted an Analysis paragraph, insert it at the top (before first table)
  if (analysisParaXml) {
    try {
      const firstTblIdx = cleaned.search(/<w:tbl[\s\S]*?>/i);
      if (firstTblIdx !== -1) {
        cleaned = cleaned.slice(0, firstTblIdx) + analysisParaXml + cleaned.slice(firstTblIdx);
        console.log('Reinserted Analysis paragraph before first table');
      } else {
        cleaned = cleaned.replace(/<w:body>/i, '<w:body>' + analysisParaXml);
        console.log('Inserted Analysis paragraph at start of body');
      }
    } catch (err) {
      console.warn('Failed to reinsert Analysis paragraph:', err && err.message);
    }
  }
  else {
    // If no Analysis paragraph existed, insert a simple one before the first table
    try {
      const newPara = '<w:p><w:r><w:t>Analysis:</w:t></w:r></w:p>';
      const firstTblIdx2 = cleaned.search(/<w:tbl[\s\S]*?>/i);
      if (firstTblIdx2 !== -1) {
        cleaned = cleaned.slice(0, firstTblIdx2) + newPara + cleaned.slice(firstTblIdx2);
        console.log('Inserted new Analysis paragraph before first table');
      } else {
        cleaned = cleaned.replace(/<w:body>/i, '<w:body>' + newPara);
        console.log('Inserted new Analysis paragraph at start of body');
      }
    } catch (err) {
      console.warn('Failed to insert new Analysis paragraph:', err && err.message);
    }
  }

  fs.writeFileSync(docXmlPath, cleaned, 'utf8');
  try {
    const destZip = destAnalysis + '.zip';
    const compressCmd = `powershell -NoProfile -Command "Compress-Archive -Force -Path '${unzipDir}\\*' -DestinationPath '${destZip}'"`;
    execSync(compressCmd, { stdio: 'inherit' });
    // Copy zip to .docx (zip format is compatible)
    // Attempt copies with retries in case the file is locked by Word
    let copied = false;
    const maxRetries = 5;
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        fs.copyFileSync(destZip, destAnalysis);
        copied = true;
        break;
      } catch (err) {
        if (attempt === maxRetries) {
          console.error('Failed to write Analysis template (file may be open in Word):', err.message);
          console.error('A zip copy was written to:', destZip);
          console.error('Close the file and re-run this script to replace', destAnalysis);
          process.exit(7);
        }
        // wait briefly and retry
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 200);
      }
    }
    if (copied) {
      console.log('Installed Analysis template (Test sections removed and table positioning cleaned):', destAnalysis);
    }
  } catch (err) {
    console.error('Failed to compress Analysis template with PowerShell:', err.message);
    process.exit(6);
  }
} catch (err) {
  console.error('Failed to install templates:', err.message);
  process.exit(3);
}

process.exit(0);
