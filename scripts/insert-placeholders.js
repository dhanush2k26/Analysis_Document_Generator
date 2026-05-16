#!/usr/bin/env node
/*
  insert-placeholders.js

  Usage:
    node scripts/insert-placeholders.js /full/path/to/Analysis_Test_Document_Formats.docx

  This script will:
  - extract the DOCX to a temp folder (requires PowerShell on Windows)
  - locate table rows where the left cell contains a known label
  - replace the right cell contents with the corresponding placeholder (e.g. {jiraTitle})
  - repackage the DOCX and write to template/Analysis_Document_Template.docx
  - also copy to template/Test_Document_Template.docx

  Notes:
  - This script uses simple XML string matching; it preserves table styling because it replaces the inner XML of the right-hand cell only.
  - Run from the workspace root. PowerShell must be available (Windows). For other platforms adapt the unzip/rezip commands.
*/

const fs = require('fs');
const path = require('path');
const os = require('os');
const { execSync } = require('child_process');

function usage() {
  console.log('Usage: node scripts/insert-placeholders.js /full/path/to/Analysis_Test_Document_Formats.docx');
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

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'docx-'));
const unzipDir = path.join(tmp, 'unzipped');
fs.mkdirSync(unzipDir);

try {
  // PowerShell Expand-Archive expects a .zip extension. Copy to a temp .zip first.
  const tempZip = path.join(tmp, 'in.zip');
  fs.copyFileSync(src, tempZip);
  // Use PowerShell Expand-Archive to unzip the copied zip
  execSync(`powershell -NoProfile -Command "Expand-Archive -Force -Path '${tempZip}' -DestinationPath '${unzipDir}'"`, { stdio: 'inherit' });
} catch (err) {
  console.error('Failed to extract DOCX with PowerShell:', err.message);
  process.exit(3);
}

const documentXmlPath = path.join(unzipDir, 'word', 'document.xml');
if (!fs.existsSync(documentXmlPath)) {
  console.error('document.xml not found inside DOCX');
  process.exit(4);
}

let xml = fs.readFileSync(documentXmlPath, 'utf8');

// Mapping of visible left-cell labels to placeholder names
const LABELS = {
  'Project': '{project}',
  'Date': '{date}',
  'Developer': '{developer}',
  'JIRA Number': '{jiraNumber}',
  'JIRA Title': '{jiraTitle}',
  'Requirements overview': '{requirementsOverview}',
  'Requirements overview/ Issue mentioned in the Ticket': '{requirementsOverview}',
  'Triage Point': '{triagePoint}',
  'Bug/Feature': '{bugFeature}',
  'Story Point': '{storyPoint}',
  'ETA / Estimated Time of Arrival': '{eta}',
  'ETA': '{eta}',
  'Scope': '{scope}',
  'Existing Structure': '{existingStructure}',
  'Why it is not working': '{whyNotWorking}',
  'Proposal Structure': '{proposalStructure}',
  'Root Cause Analysis': '{rootCauseAnalysis}',
  'Analyzed Environment': '{analyzedEnvironment}',
  'If Ticket was Failed, We need to Mention why it was failing and how it was missed, Actions taken': '{whyNotWorking}',

  // Test section labels
  'Test Environment': '{testEnvironment}',
  'Current Behavior': '{currentBehavior}',
  'Expected Behavior': '{expectedBehavior}',
  'Steps/Scope for Testing': '{stepsScopeTesting}',
  'Unit Test Cases': '{unitTestCases}',
  'Regression Testing': '{regressionTesting}'
};

// Helper: strip xml tags and whitespace to get plain text
function stripTags(s) {
  return s.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
}

// Regex to find table row with two cells: left cell followed by right cell
const rowRegex = /(<w:tr[\s\S]*?<\/w:tr>)/g;
const matches = xml.match(rowRegex) || [];

let replacedCount = 0;

matches.forEach((tr) => {
  // Find all <w:tc> blocks inside this row
  const tcMatches = tr.match(/<w:tc[\s\S]*?<\/w:tc>/g);
  if (!tcMatches || tcMatches.length < 2) return;

  const left = stripTags(tcMatches[0]);
  const right = tcMatches[1];

  // Try to match a label from the left cell (case-insensitive, trim)
  const foundKey = Object.keys(LABELS).find((k) => left.toLowerCase().includes(k.toLowerCase()));
  if (foundKey) {
    const placeholder = LABELS[foundKey];

    // Build new right cell content keeping the cell wrapper but replacing inner content with a simple paragraph containing the placeholder
    const newRightInner = `<w:tc><w:tcPr></w:tcPr><w:p><w:r><w:t>${placeholder}</w:t></w:r></w:p></w:tc>`;

    // Replace the second tc in the row
    const newTr = tr.replace(tcMatches[1], newRightInner);
    xml = xml.replace(tr, newTr);
    replacedCount += 1;
  }
});

if (replacedCount === 0) {
  console.warn('No table cells were matched and replaced. Please verify left-cell labels match expected labels.');
}

// Write back modified document.xml
fs.writeFileSync(documentXmlPath, xml, 'utf8');

// Repack the folder into a new DOCX using PowerShell Compress-Archive
const outAnalysis = path.join(templateDir, 'Analysis_Document_Template.docx');
const outTest = path.join(templateDir, 'Test_Document_Template.docx');
const packTemp = path.join(tmp, 'pack');
fs.mkdirSync(packTemp);

try {
  // Use Compress-Archive to create zip, then rename to .docx
  const zipPath = path.join(packTemp, 'out.zip');
  execSync(`powershell -NoProfile -Command "Compress-Archive -Path '${unzipDir}\\*' -DestinationPath '${zipPath}' -Force"`, { stdio: 'inherit' });
  // Copy and rename
  fs.copyFileSync(zipPath, outAnalysis);
  fs.copyFileSync(zipPath, outTest);
  console.log('Wrote templates:');
  console.log(' -', outAnalysis);
  console.log(' -', outTest);
} catch (err) {
  console.error('Failed to repackage DOCX:', err.message);
  process.exit(5);
}

// Cleanup optional: leave temp for inspection
console.log(`Replaced ${replacedCount} table cell(s) with placeholders.`);
process.exit(0);
