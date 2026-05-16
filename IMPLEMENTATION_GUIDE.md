# Chromium JIRA Extension Starter Guide

## What is implemented

This starter includes a complete Manifest V3 extension flow:

1. User opens a JIRA issue page.
2. User clicks extension icon and presses Open Analysis Form.
3. Extension extracts ticket number, title, and description from JIRA.
4. A full-screen extension form opens in a separate tab.
5. User fills analysis and testing sections.
6. User exports a DOCX file using a template.

## Files

- manifest.json
- background.js
- content.js
- popup.html
- popup.css
- popup.js
- form.html
- form.css
- form.js
- libs/README.md
- template/README.md

## How extraction works

content.js reads issue data with stable selectors and fallbacks:

- ticket number from JIRA breadcrumb or URL
- ticket title from summary heading selectors
- description from common description selectors

## How form data maps to DOCX placeholders

### Analysis section

| Placeholder | Value Source |
| --- | --- |
| {project} | User input |
| {date} | User input (default today) |
| {developer} | User input |
| {jiraNumber} | Auto from JIRA (editable) |
| {jiraTitle} | Auto from JIRA (editable) |
| {description} | Requirements overview |
| {requirementsOverview} | User input (prefilled from JIRA description) |
| {triagePoint} | User input |
| {bugFeature} | User input |
| {storyPoint} | User input |
| {eta} | User input |
| {scope} | User input |
| {existingStructure} | User input |
| {whyNotWorking} | User input |
| {proposalStructure} | User input |
| {rootCauseAnalysis} | User input |
| {analyzedEnvironment} | User input |

### Test section

| Placeholder | Value Source |
| --- | --- |
| {testEnvironment} | User input |
| {currentBehavior} | User input |
| {expectedBehavior} | User input |
| {stepsScopeTesting} | User input |
| {unitTestCases} | User input |
| {regressionTesting} | User input |

## Required manual step before DOCX export

Add these files to libs/:

- pizzip.js
- docxtemplater.js
- FileSaver.js

Then place your template file at:

- template/Analysis_Document_Template.docx

If libraries/template are missing, export shows a clear error message.

## Load extension in Chromium browser

1. Open chrome://extensions or edge://extensions.
2. Enable Developer mode.
3. Click Load unpacked.
4. Select this folder.
5. Open a JIRA issue page and run the extension.

## Notes for enterprise hardening

- Add selector telemetry and fallback metrics.
- Add strict field validation before export.
- Add role-based default values (developer/team/project).
- Add export history page backed by chrome.storage.local.
- Move to React + TypeScript + Vite when scaling.
