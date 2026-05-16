console.log('form.js loaded at', new Date().toISOString());

const STORAGE_KEYS = {
  JIRA_DATA: "jiraData",
  FORM_DRAFT: "formDraft"
};

const FIELD_IDS = [
  "project",
  "date",
  "developer",
  "jiraNumber",
  "jiraTitle",
  "requirementsOverview",
  "triagePoint",
  "bugFeature",
  "storyPoint",
  "eta",
  "scope",
  "existingStructure",
  "whyNotWorking",
  "proposalStructure",
  "rootCauseAnalysis",
  "analyzedEnvironment",
  "failedTicketNotes",
  "testEnvironment",
  "currentBehavior",
  "expectedBehavior",
  "stepsScopeTesting",
  "unitTestCases",
  "regressionTesting"
];

const tabs = Array.from(document.querySelectorAll(".tab"));
const statusMsg = document.getElementById("statusMsg");
const capturedMeta = document.getElementById("capturedMeta");
const previewEl = document.getElementById("preview");

// Runtime vendor check (moved from inline script to comply with extension CSP)
(() => {
  function missing(name) {
    console.warn(`JIRA Analysis Generator: ${name} not found. Please add vendor libs in libs/ or ensure CDN is accessible.`);
  }

  if (!window.PizZip) missing('PizZip (pizzip)');
  if (!window.docxtemplater && !window.Docxtemplater) missing('docxtemplater');
  if (!window.saveAs) missing('FileSaver (saveAs)');
})();

function setStatus(msg, isError = false) {
  statusMsg.textContent = msg;
  statusMsg.style.color = isError ? "#9f1f1f" : "#2e4952";
}

function todayISO() {
  const date = new Date();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function toPrettyDate(isoDate) {
  if (!isoDate) {
    return "";
  }
  const d = new Date(`${isoDate}T00:00:00`);
  return d.toLocaleDateString();
}

const RTE_FIELDS = [
  "requirementsOverview",
  "existingStructure",
  "whyNotWorking",
  "proposalStructure",
  "rootCauseAnalysis",
  "analyzedEnvironment",
  "failedTicketNotes"
];

const rteEditors = {};

function initRichTextEditors() {
  RTE_FIELDS.forEach((id) => {
    const textarea = document.getElementById(id);
    if (!textarea) return;

    // Hide original textarea
    textarea.style.display = "none";

    // Create container
    const container = document.createElement("div");
    container.className = "rte-container";

    // Create toolbar
    const toolbar = document.createElement("div");
    toolbar.className = "rte-toolbar";

    // Helper to create toolbar button
    function createButton(text, command, title) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "rte-btn";
      btn.innerHTML = text;
      btn.title = title || "";
      btn.addEventListener("mousedown", (e) => {
        e.preventDefault();
        document.execCommand(command, false, null);
        editor.focus();
        updateToolbarState();
      });
      return btn;
    }

    const btnBold = createButton("<b>B</b>", "bold", "Bold (Ctrl+B)");
    const btnItalic = createButton("<i>I</i>", "italic", "Italic (Ctrl+I)");
    const btnBullet = createButton("• Bullet", "insertUnorderedList", "Bullet List");
    const btnNumber = createButton("1. Number", "insertOrderedList", "Numbered List");
    const btnUndo = createButton("↶ Undo", "undo", "Undo");
    const btnRedo = createButton("↷ Redo", "redo", "Redo");

    toolbar.appendChild(btnBold);
    toolbar.appendChild(btnItalic);
    toolbar.appendChild(btnBullet);
    toolbar.appendChild(btnNumber);
    toolbar.appendChild(btnUndo);
    toolbar.appendChild(btnRedo);

    // Create editor element
    const editor = document.createElement("div");
    editor.className = "rte-editor";
    editor.contentEditable = "true";
    
    // Set initial content
    const initVal = textarea.value || "";
    editor.innerHTML = initVal.includes('<') ? initVal : initVal.replace(/\r?\n/g, '<br>');

    // Sync from editor to textarea on input
    editor.addEventListener("input", () => {
      textarea.value = editor.innerHTML;
      textarea.dispatchEvent(new Event('change', { bubbles: true }));
    });

    // Update toolbar active states on selection change
    function updateToolbarState() {
      btnBold.classList.toggle("active", document.queryCommandState("bold"));
      btnItalic.classList.toggle("active", document.queryCommandState("italic"));
      btnBullet.classList.toggle("active", document.queryCommandState("insertUnorderedList"));
      btnNumber.classList.toggle("active", document.queryCommandState("insertOrderedList"));
    }

    editor.addEventListener("keyup", updateToolbarState);
    editor.addEventListener("mouseup", updateToolbarState);

    container.appendChild(toolbar);
    container.appendChild(editor);

    // Insert container after textarea
    textarea.parentNode.insertBefore(container, textarea.nextSibling);

    // Store reference
    rteEditors[id] = editor;
  });
}

function getValue(id) {
  if (id === "eta") {
    const dateInput = document.getElementById("etaDate");
    const reasonInput = document.getElementById("etaReason");
    if (!dateInput) return "";
    const dateVal = dateInput.value;
    const reasonVal = reasonInput ? reasonInput.value.trim() : "";
    if (!dateVal) return "";
    const prettyDate = toPrettyDate(dateVal); // e.g. "10/05/2026"
    return reasonVal ? `${prettyDate} - ${reasonVal}` : prettyDate;
  }

  const element = document.getElementById(id);
  if (!element) return "";
  if (RTE_FIELDS.includes(id) && rteEditors[id]) {
    return rteEditors[id].innerHTML.trim();
  }
  return element.value.trim();
}

function setValue(id, value) {
  if (id === "eta") {
    const dateInput = document.getElementById("etaDate");
    const reasonInput = document.getElementById("etaReason");
    if (!dateInput) return;

    if (!value) {
      dateInput.value = "";
      if (reasonInput) reasonInput.value = "";
      return;
    }

    // Parse combined value, e.g., "10/05/2026 - Reason" or ISO date
    const parts = String(value).split(" - ");
    const datePart = parts[0] ? parts[0].trim() : "";
    const reasonPart = parts[1] ? parts[1].trim() : "";

    let isoDate = "";
    if (datePart.match(/^\d{4}-\d{2}-\d{2}$/)) {
      isoDate = datePart;
    } else if (datePart.match(/^\d{1,2}\/\d{1,2}\/\d{4}$/)) {
      const dParts = datePart.split("/");
      const day = dParts[0].padStart(2, "0");
      const month = dParts[1].padStart(2, "0");
      const year = dParts[2];
      isoDate = `${year}-${month}-${day}`;
    } else {
      try {
        const d = new Date(datePart);
        if (!isNaN(d.getTime())) {
          const month = String(d.getMonth() + 1).padStart(2, "0");
          const day = String(d.getDate()).padStart(2, "0");
          isoDate = `${d.getFullYear()}-${month}-${day}`;
        }
      } catch (e) {}
    }

    dateInput.value = isoDate;
    if (reasonInput) reasonInput.value = reasonPart;
    return;
  }

  const element = document.getElementById(id);
  if (element) {
    element.value = value || "";
    
    if (RTE_FIELDS.includes(id) && rteEditors[id]) {
      const formatted = value || "";
      const targetHtml = formatted.includes('<') ? formatted : formatted.replace(/\r?\n/g, '<br>');
      if (rteEditors[id].innerHTML !== targetHtml) {
        rteEditors[id].innerHTML = targetHtml;
      }
    }
    
    console.log('setValue: set', id, 'to', value ? value.substring(0, 50) : "(empty)");
    element.dispatchEvent(new Event('change', { bubbles: true }));
  } else {
    console.log('setValue: ERROR - element', id, 'not found!');
  }
}

function collectFormData() {
  return FIELD_IDS.reduce((acc, id) => {
    acc[id] = getValue(id);
    return acc;
  }, {});
}

function hydrateFromObject(data) {
  FIELD_IDS.forEach((id) => {
    if (Object.prototype.hasOwnProperty.call(data, id)) {
      setValue(id, data[id]);
    }
  });
}

function activateTab(tabName) {
  tabs.forEach((tab) => {
    const active = tab.dataset.tab === tabName;
    tab.classList.toggle("active", active);
    tab.setAttribute("aria-selected", active ? "true" : "false");
  });

  document.querySelectorAll(".panel").forEach((panel) => {
    const active = panel.id === `panel-${tabName}`;
    panel.classList.toggle("active", active);
    panel.hidden = !active;
  });

  if (tabName === "preview") {
    renderPreview();
  }
}

function renderPreview() {
  const data = collectFormData();
  // Build a small HTML document preview that resembles the DOCX layout (table rows)
  const analysisRows = [
    ['Project', data.project],
    ['Date', toPrettyDate(data.date)],
    ['Developer', data.developer],
    ['JIRA Number', data.jiraNumber],
    ['JIRA Title', data.jiraTitle],
    ['Requirements overview', data.requirementsOverview],
    ['Triage Point', data.triagePoint],
    ['Bug/Feature', data.bugFeature],
    ['Story Point', data.storyPoint],
    ['ETA / Estimated Time of Arrival', data.eta],
    ['Scope', data.scope],
    ['Existing Structure', data.existingStructure],
    ['Why it is not working', data.whyNotWorking],
    ['Proposal Structure', data.proposalStructure],
    ['Root Cause Analysis', data.rootCauseAnalysis],
    ['Analyzed Environment', data.analyzedEnvironment]
  ];

  const testRows = [
    ['Test Environment', data.testEnvironment],
    ['Current Behavior', data.currentBehavior],
    ['Expected Behavior', data.expectedBehavior],
    ['Steps / Scope for Testing', data.stepsScopeTesting],
    ['Unit Test Cases', data.unitTestCases],
    ['Regression Testing', data.regressionTesting]
  ];

  const buildTable = (rows) => {
    return `
      <table class="doc-table">
        ${rows.map(([label, value]) => `
          <tr>
            <td class="label">${label}</td>
            <td class="value">${value || ''}</td>
          </tr>
        `).join('')}
      </table>
    `;
  };

  const html = `
    <div class="doc-page">
      <h3>Analysis:</h3>
      ${buildTable(analysisRows)}
      <h3 class="doc-section-title">Test:</h3>
      ${buildTable(testRows)}
    </div>
  `;

  previewEl.innerHTML = html;
}

function normalizeForTemplate(data) {
  return {
    project: data.project,
    date: toPrettyDate(data.date),
    developer: data.developer,
    jiraNumber: data.jiraNumber,
    jiraTitle: data.jiraTitle,
    description: data.requirementsOverview,
    requirementsOverview: data.requirementsOverview,
    triagePoint: data.triagePoint,
    bugFeature: data.bugFeature,
    storyPoint: data.storyPoint,
    eta: data.eta,
    scope: data.scope,
    existingStructure: data.existingStructure,
    whyNotWorking: data.whyNotWorking,
    proposalStructure: data.proposalStructure,
    rootCauseAnalysis: data.rootCauseAnalysis,
    analyzedEnvironment: data.analyzedEnvironment,
    failedTicketNotes: data.failedTicketNotes,
    testEnvironment: data.testEnvironment,
    currentBehavior: data.currentBehavior,
    expectedBehavior: data.expectedBehavior,
    stepsScopeTesting: data.stepsScopeTesting,
    unitTestCases: data.unitTestCases,
    regressionTesting: data.regressionTesting
  };
}

function autosave() {
  const draft = collectFormData();
  chrome.storage.local.set({ [STORAGE_KEYS.FORM_DRAFT]: draft });
}

async function saveDraft() {
  const draft = collectFormData();
  await chrome.storage.local.set({ [STORAGE_KEYS.FORM_DRAFT]: draft });
  setStatus("Draft saved to local storage.");
}

async function loadDraft() {
  const stored = await chrome.storage.local.get([STORAGE_KEYS.FORM_DRAFT]);
  const draft = stored[STORAGE_KEYS.FORM_DRAFT];

  if (!draft) {
    setStatus("No saved draft found.", true);
    return;
  }

  hydrateFromObject(draft);
  renderPreview();
  setStatus("Draft loaded.");
}

function bindTabs() {
  tabs.forEach((tab) => {
    tab.addEventListener("click", () => activateTab(tab.dataset.tab));
  });
}

function bindActions() {
  document.getElementById("saveDraftBtn").addEventListener("click", saveDraft);
  document.getElementById("loadDraftBtn").addEventListener("click", loadDraft);
  document.getElementById("exportAnalysisBtn").addEventListener("click", () => exportDoc("analysis"));
  document.getElementById("exportTestBtn").addEventListener("click", () => exportDoc("test"));
  document.getElementById("exportBothBtn").addEventListener("click", () => exportDoc("both"));

  const allInputs = [...FIELD_IDS, "etaDate", "etaReason"];
  allInputs.forEach((id) => {
    const input = document.getElementById(id);
    if (!input) {
      return;
    }

    input.addEventListener("input", () => {
      autosave();
      if (document.getElementById("panel-preview").classList.contains("active")) {
        renderPreview();
      }
    });
  });
}

async function initializeFromJira() {
  const stored = await chrome.storage.local.get([STORAGE_KEYS.JIRA_DATA, STORAGE_KEYS.FORM_DRAFT]);
  const jiraData = stored[STORAGE_KEYS.JIRA_DATA] || {};
  console.log('initializeFromJira: stored keys=', Object.keys(stored), 'jiraData=', jiraData);
  console.log('initializeFromJira: jiraData.ticketNumber=', jiraData.ticketNumber, 'jiraData.title=', jiraData.title);

  if (!getValue("date")) {
    setValue("date", todayISO());
    console.log('initializeFromJira: set date to', todayISO());
  }

  if (jiraData.ticketNumber && !getValue("jiraNumber")) {
    console.log('initializeFromJira: setting jiraNumber to', jiraData.ticketNumber);
    setValue("jiraNumber", jiraData.ticketNumber);
  } else {
    console.log('initializeFromJira: skipping jiraNumber - ticketNumber exists?', !!jiraData.ticketNumber, 'current jiraNumber=', getValue("jiraNumber"));
  }

  if (jiraData.title && !getValue("jiraTitle")) {
    console.log('initializeFromJira: setting jiraTitle to', jiraData.title);
    setValue("jiraTitle", jiraData.title);
  } else {
    console.log('initializeFromJira: skipping jiraTitle - title exists?', !!jiraData.title, 'current jiraTitle=', getValue("jiraTitle"));
  }

  if (jiraData.description && !getValue("requirementsOverview")) {
    console.log('initializeFromJira: setting requirementsOverview');
    setValue("requirementsOverview", jiraData.description);
  } else {
    console.log('initializeFromJira: skipping requirementsOverview - description exists?', !!jiraData.description, 'current requirementsOverview=', getValue("requirementsOverview"));
  }

  if (jiraData.capturedAt) {
    const captured = new Date(jiraData.capturedAt).toLocaleString();
    console.log('initializeFromJira: setting capturedMeta to', captured);
    capturedMeta.textContent = `Captured: ${captured}`;
  }

  // IMPORTANT: Only load the draft if we DON'T have fresh JIRA data
  // If there's JIRA data, keep it and don't overwrite with old empty draft values
  const draft = stored[STORAGE_KEYS.FORM_DRAFT];
  if (draft && !jiraData.ticketNumber) {
    console.log('initializeFromJira: hydrating from draft (no fresh JIRA data)');
    hydrateFromObject(draft);
  } else if (!draft && !jiraData.ticketNumber) {
    console.log('initializeFromJira: no draft and no JIRA data');
  } else {
    console.log('initializeFromJira: SKIPPING draft hydration - we have fresh JIRA data, not overwriting!');
  }
  
  // VERIFY: Check if values are actually in the form after all initialization
  console.log('initializeFromJira: FINAL CHECK - jiraNumber field value=', getValue('jiraNumber'));
  console.log('initializeFromJira: FINAL CHECK - jiraTitle field value=', getValue('jiraTitle'));
  console.log('initializeFromJira: FINAL CHECK - requirementsOverview field value=', getValue('requirementsOverview'));
}

async function fetchTemplateBuffer(path) {
  const url = chrome.runtime.getURL(path);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Template not found: ${path}`);
  return await res.arrayBuffer();
}

function normalizeForTestTemplate(data) {
  return {
    jiraNumber: data.jiraNumber,
    jiraTitle: data.jiraTitle,
    testEnvironment: data.testEnvironment,
    currentBehavior: data.currentBehavior,
    expectedBehavior: data.expectedBehavior,
    stepsScopeTesting: data.stepsScopeTesting,
    unitTestCases: data.unitTestCases,
    regressionTesting: data.regressionTesting,
    developer: data.developer,
    date: toPrettyDate(data.date)
  };
}

async function exportSingle(templatePath, dataObj, outName) {
  if (!window.PizZip || !window.saveAs) {
    throw new Error("DOCX libraries are missing. Add vendor files in libs/ or enable CDN for PizZip/FileSaver.");
  }

  // Try a robust direct-replace template path first (works reliably for placeholders inserted as single runs)
  try {
    const buffer = await fetchTemplateBuffer(templatePath);
    let zip;
    try {
      // basic diagnostics: check buffer length and PK (zip) signature
      try {
        console.log('Template buffer length:', buffer && buffer.byteLength);
        const u8 = new Uint8Array(buffer.slice(0, 8));
        console.log('Template first bytes:', Array.from(u8));
        if (!(u8[0] === 0x50 && u8[1] === 0x4B)) {
          console.error('Template does not appear to be a ZIP/DOCX (missing PK header).');
          // Save diagnostic copy so user can inspect the fetched bytes
          try { window.saveAs(new Blob([buffer]), `diagnostic-${outName}.bin`); } catch (saveErr) { console.warn('Could not save diagnostic blob', saveErr); }
        }
      } catch (diagErr) {
        console.warn('Template diagnostics failed', diagErr);
      }

      zip = new window.PizZip(buffer);
      // Some environments/builds may parse differently. Try multiple fallbacks:
      // 1) Uint8Array view, 2) binary (Latin1) string â€” PizZip accepts binary strings too.
      try {
        let initialKeys = Object.keys(zip.files || {});
        if (!initialKeys.length) {
          console.warn('PizZip parsed but returned no files; retrying with Uint8Array');
          zip = new window.PizZip(new Uint8Array(buffer));
          initialKeys = Object.keys(zip.files || {});
        }

        if (!initialKeys.length) {
          console.warn('PizZip still has no files; retrying by converting ArrayBuffer to binary string (latin1).');
          // Convert ArrayBuffer -> binary string (latin1) safely in chunks to avoid stack issues
          const u8 = new Uint8Array(buffer);
          const CHUNK = 0x8000;
          let binary = '';
          for (let i = 0; i < u8.length; i += CHUNK) {
            const slice = u8.subarray(i, i + CHUNK);
            binary += String.fromCharCode.apply(null, slice);
          }
          zip = new window.PizZip(binary);
          initialKeys = Object.keys(zip.files || {});
        }

        // Log a sample of files to aid debugging when templates don't show expected parts
        const keysAfter = Object.keys(zip.files || {});
        if (!keysAfter.length) {
          console.warn('PizZip produced empty files map after retries. First 64 bytes of buffer saved as diagnostic.');
          try { window.saveAs(new Blob([buffer.slice(0, 4096)]), `diagnostic-${outName}-head.bin`); } catch (e) { /* ignore */ }
        } else {
          console.log('PizZip files sample:', keysAfter.slice(0, 40));
        }
      } catch (retryErr) {
        console.warn('Retrying PizZip with alternative input forms failed', retryErr);
      }
    } catch (zipErr) {
      console.error('PizZip failed to parse template:', zipErr);
      // fallback immediately to programmatic writer to avoid delivering unmodified template
      console.warn('Falling back to programmatic DOCX writer due to PizZip failure.');
      exportFallbackDocx(dataObj, outName, /* originalZip */ undefined);
      return;
    }

    function normalizeZipPath(path) {
      return String(path || '').replace(/\\/g, '/');
    }

    function getZipEntry(zipInstance, logicalPath) {
      if (!zipInstance || typeof zipInstance.file !== 'function') {
        return null;
      }

      const target = normalizeZipPath(logicalPath).toLowerCase();
      const keys = Object.keys(zipInstance.files || {});
      for (const key of keys) {
        if (normalizeZipPath(key).toLowerCase() === target) {
          return zipInstance.file(key);
        }
      }

      return zipInstance.file(logicalPath) || zipInstance.file(logicalPath.replace(/\//g, '\\')) || null;
    }

    // If document.xml exists, perform direct placeholder replacement
    const docXmlFile = getZipEntry(zip, 'word/document.xml');
    console.log('Loaded template:', templatePath);
    const fileKeys = Object.keys(zip.files || {});
    console.log('Template files:', fileKeys.filter((k) => /^word[\\/]/i.test(k)).map(normalizeZipPath));
    if (docXmlFile) {
      let docXml = docXmlFile.asText();

      // Replace placeholders even when Word splits text across multiple <w:t> runs.
      function replacePlaceholdersAcrossRuns(xml, data) {
        // A more robust replacer: operate at <w:r> (run) level so we can preserve
        // the first run's `w:rPr` (formatting) when a token spans multiple runs.
        const runRegex = /<w:r[^>]*>[\s\S]*?<\/w:r>/g;
        const runs = [];
        let m;
        while ((m = runRegex.exec(xml)) !== null) {
          const runXml = m[0];
          // capture inner <w:t> if present
          const tMatch = /<w:t[^>]*>([\s\S]*?)<\/w:t>/.exec(runXml);
          const raw = tMatch ? tMatch[1] : "";
          const normalized = raw.replace(/\u00A0/g, ' ').replace(/\u200B/g, '').replace(/\uFEFF/g, '').replace(/\u00AD/g, '');
          // capture run-level rPr and the opening w:t tag (to preserve xml:space etc.)
          const rPrMatch = /<w:rPr[\s\S]*?<\/w:rPr>/.exec(runXml);
          const rPr = rPrMatch ? rPrMatch[0] : '';
          let tOpening = '<w:t>';
          if (tMatch) {
            const tOpenIdx = runXml.indexOf('<w:t');
            const tOpenEnd = runXml.indexOf('>', tOpenIdx) + 1;
            tOpening = runXml.slice(tOpenIdx, tOpenEnd);
          }
          runs.push({ runXml, text: normalized, rPr, tOpening, start: m.index, end: m.index + m[0].length });
        }

        if (runs.length === 0) {
          console.log('replacer: no runs found in XML');
          return { xml, replaced: new Set() };
        }

        console.log('replacer: found', runs.length, 'runs. data keys=', Object.keys(data));
        const texts = runs.map(r => r.text);
        const concat = texts.join('');
        console.log('replacer: concat sample (first 500 chars):', concat.slice(0, 500));
        console.log('replacer: searching for tokens:', Object.keys(data).map(k => `{${k}}`));

        const buildConcat = () => texts.join('');
        const replacedTokens = new Set();

        Object.keys(data).forEach((k) => {
          const token = `{${k}}`;
          const value = data[k] != null ? String(data[k]) : '';
          const escaped = escapeXml(value);
          console.log(`replacer: looking for token "${token}" (value="${value}") in concat`);
          const tokenFoundAt = concat.indexOf(token);
          console.log(`replacer: token "${token}" found at index: ${tokenFoundAt}`);

          let concat = buildConcat();
          let searchFrom = 0;

          while (true) {
            const idx = concat.indexOf(token, searchFrom);
            if (idx === -1) break;

            // locate which runs cover [idx, idx+token.length)
            let cum = 0;
            let first = -1;
            let last = -1;
            for (let i = 0; i < texts.length; i++) {
              const runStart = cum;
              const runEnd = cum + texts[i].length;
              if (first === -1 && idx >= runStart && idx < runEnd) first = i;
              if (first !== -1 && idx + token.length > runStart && idx + token.length <= runEnd) { last = i; break; }
              cum = runEnd;
            }

            if (first === -1) break;

            // compute prefix and suffix
            const runStarts = [];
            cum = 0;
            for (let i = 0; i < texts.length; i++) { runStarts.push(cum); cum += texts[i].length; }

            const prefix = texts[first].slice(0, idx - runStarts[first]);
            const suffix = texts[last].slice(idx + token.length - runStarts[last]);

            // update the texts array to reflect replacement
            texts[first] = prefix + value + suffix;
            for (let j = first + 1; j <= last; j++) texts[j] = '';

            // mark replacement at run-level: modify the original first run's XML
            const firstRun = runs[first];
            const newRunText = prefix + value + suffix;
            // replace only the inner text of the first <w:t> within the runXml to preserve attributes
            const replacedRunXml = firstRun.runXml.replace(/(<w:t[^>]*>)[\s\S]*?(<\/w:t>)/, (m, open, close) => {
              return open + escapeXml(newRunText) + close;
            });
            // store replacements on the runs so we can rebuild xml later
            runs[first].replacement = replacedRunXml;
            for (let j = first + 1; j <= last; j++) runs[j].replacement = '';

            replacedTokens.add(token);

            // rebuild concat and continue after replacement
            concat = buildConcat();
            searchFrom = (prefix + escaped).length + runStarts[first];
          }
        });

        // rebuild xml by iterating the original runs and substituting replacements when present
        let out = '';
        let lastIndex = 0;
        let ri = 0;
        runRegex.lastIndex = 0;
        while ((m = runRegex.exec(xml)) !== null) {
          out += xml.slice(lastIndex, m.index);
          const rep = runs[ri] && Object.prototype.hasOwnProperty.call(runs[ri], 'replacement') ? runs[ri].replacement : undefined;
          out += rep === undefined ? m[0] : rep;
          lastIndex = m.index + m[0].length;
          ri++;
        }
        out += xml.slice(lastIndex);
        return { xml: out, replaced: replacedTokens };
      }
      // Apply replacer across common Word parts so template tables in headers/footers are covered
      let anyReplaced = false;
      for (const key of fileKeys) {
        const normalizedKey = normalizeZipPath(key);
        if (!/\.xml$/i.test(normalizedKey)) continue;
        const file = zip.file(key);
        if (!file) continue;
        const original = file.asText();
        console.log(`Inspecting ${normalizedKey} (${original.length} chars)`);
        const result = replacePlaceholdersAcrossRuns(original, dataObj);
        if (result && result.replaced && result.replaced.size > 0) {
          anyReplaced = true;
          zip.file(key, result.xml);
          console.log(`Direct replacements in ${normalizedKey}:`, Array.from(result.replaced));
        } else {
          console.log(`No replacements found in ${normalizedKey}`);
        }
      }

      console.log('After direct replacer: anyReplaced=', anyReplaced);

      // If tokens were replaced, write the modified zip back as a DOCX and finish.
      if (anyReplaced) {
        // Some templates end up with escaped Word XML like &lt;w:tcPr&gt; â€” undo only
        // the Word-tag-like escapes inside XML parts we've modified to avoid
        // introducing other changes.
        try {
          const keys = Object.keys(zip.files || {});
          for (const k of keys) {
            if (!/\.xml$/i.test(k)) continue;
            const text = zip.file(k).asText();
            // replace sequences like &lt;w:...&gt; with <w:...>
            // Unescape only Word-tag-like sequences produced by replacements.
            // NOTE: do NOT unescape &amp; globally â€” leave &amp; intact to avoid
            // introducing invalid entities. We will selectively convert
            // attribute-style &quot; sequences to real quotes and fix malformed
            // empty <w:t ...> tags which can appear after replacements.
            let fixed = text.replace(/(&lt;\/?w:[^&]*?&gt;)/g, (m) => {
              return m.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'");
            });

            // Convert attribute delimiters of the form =&quot;...&quot; into ="..."
            // This mirrors the offline repair step that fixed constructs like
            // w:w=&quot;4596&quot; into w:w="4596" which XML parsers accept.
            const attrBefore = fixed;
            fixed = fixed.replace(/=(?:&quot;)([^&]*?)(?:&quot;)/g, '="$1"');

            // Fix malformed empty <w:t ... </w:t> occurrences that can break XML.
            // Replace "<w:t   </w:t>" (with accidental space/attributes) with a
            // well-formed empty element pair.
            fixed = fixed.replace(/<w:t\s+<\/w:t>/g, '<w:t></w:t>');

            if (fixed !== text) {
              zip.file(k, fixed);
              console.log('Applied XML post-fixes in', k);
              if (fixed !== attrBefore) console.log(' - attribute-quote fixes applied in', k);
            }
          }
        } catch (unescErr) {
          console.warn('Automatic unescape of Word-tags failed', unescErr);
        }

        // Token replacement succeeded — but use our styled fallback writer
        // so the output always matches Grid Table 5 Dark - Accent 1 theme.
        exportFallbackDocx(dataObj, outName);
        setStatus('Exported analysis document.');
        return;
      }

      // Fallback: if expected tokens weren't present in the template, try a
      // label-based cell replacement for common fields (developer, jiraNumber,
      // date). Also try to replace any literal ticket-like text (e.g. SCRUM-2).
      const labelMap = { developer: 'Developer', jiraNumber: 'JIRA Number', date: 'Date' };
      let fallbackApplied = false;
      console.log('Label-fallback: dataObj=', dataObj);
      try {
        for (const key of Object.keys(labelMap)) {
          const value = dataObj[key] != null ? String(dataObj[key]) : '';
          if (!value) continue;
          const label = labelMap[key];
          const labelPattern = label.replace(/\s+/g, '[\\s\\u00A0]*');

          for (const k of fileKeys) {
            const normalizedKey = normalizeZipPath(k);
            if (!/\.xml$/i.test(normalizedKey)) continue;
            const file = zip.file(k);
            if (!file) continue;
            let txt = file.asText();

            // Stronger match: find the <w:tc> cell containing the label, then
            // target the following <w:tc> cell's first <w:t> for replacement.
            const cellRe = new RegExp(`<w:tc[\\s\\S]*?<w:t[^>]*>\\s*${labelPattern}\\s*<\\/w:t>[\\s\\S]*?<\\/w:tc>[\\s\\S]*?<w:tc[\\s\\S]*?<w:t[^>]*>([\\s\\S]*?)<\\/w:t>`, 'i');
            const m = cellRe.exec(txt);
            if (m) {
              const newInner = escapeXml(value);
              const replacedTxt = txt.slice(0, m.index) + txt.slice(m.index).replace(m[1], newInner);
              zip.file(k, replacedTxt);
              fallbackApplied = true;
              console.log(`Label-based replacement for ${key} applied in ${normalizedKey}`);
              continue;
            }

            // Special-case for ticket numbers: replace any literal token like
            // SCRUM-123 if present in a <w:t> element.
            if (key === 'jiraNumber') {
              const ticketRe = /<w:t[^>]*>([A-Z]{2,}-\d+)<\/w:t>/i;
              const tm = ticketRe.exec(txt);
              if (tm) {
                const replacedTxt = txt.replace(ticketRe, `<w:t>${escapeXml(value)}</w:t>`);
                zip.file(k, replacedTxt);
                fallbackApplied = true;
                console.log(`Literal-ticket replacement for ${key} applied in ${normalizedKey}`);
                continue;
              }
            }
          }
        }
      } catch (lblErr) {
        console.warn('Label-based fallback failed', lblErr);
      }

      if (fallbackApplied) {
        // label-based replacement also uses styled fallback so colours are consistent
        exportFallbackDocx(dataObj, outName);
        setStatus('Exported analysis document.');
        return;
      }

      // No replacements applied â€” collect diagnostics to help debugging why tokens weren't matched
      try {
        const diagnostics = [];
        const expectedTokens = Object.keys(dataObj).map((k) => `{${k}}`);
        console.log('Replacement diagnostics: expected tokens=', expectedTokens);
        console.log('Replacement diagnostics: data keys=', Object.keys(dataObj));
        for (const key of fileKeys) {
          const normalizedKey = normalizeZipPath(key);
          if (!/\.xml$/i.test(normalizedKey)) continue;
          const file = zip.file(key);
          if (!file) continue;
          const txt = file.asText();

          // quick check: any literal token present?
          const foundLiterals = expectedTokens.filter((t) => txt.indexOf(t) !== -1);

          // collect runs around any brace characters so we can see splitting
          const braceRegex = /<w:t[^>]*>([\s\S]*?)<\/w:t>/g;
          const runs = [];
          let rm;
          while ((rm = braceRegex.exec(txt)) !== null) runs.push(rm[1]);

          // find sequences that contain brace characters when concatenated in windows
          const concat = runs.join('||');
          const hasBrace = concat.indexOf('{') !== -1 || concat.indexOf('}') !== -1;

          // find brace positions in concat to show splitting locations
          const bracePositions = [];
          for (let i = 0; i < concat.length; i++) if (concat[i] === '{' || concat[i] === '}') bracePositions.push({ pos: i, ch: concat[i] });

          // for each expected token, report its index in concat (-1 if missing)
          const tokenIndexes = expectedTokens.reduce((acc, t) => { acc[t] = concat.indexOf(t); return acc; }, {});

          diagnostics.push({ part: normalizedKey, foundLiterals, runCount: runs.length, runsSample: runs.slice(0, 40), hasBrace, bracePositions, tokenIndexes, concatSample: concat.slice(0, 600) });
        }

        console.warn('DOCX template replacement diagnostics:', diagnostics);
        // Token replacement found nothing â€” use the styled fallback writer so the
        // user always gets a properly-themed document instead of nothing.
        setStatus('Template tokens not found â€” using styled fallback.');
      } catch (diagErr) {
        console.error('Diagnostics failed', diagErr);
      }
      // Template tokens were not matched â†’ fall through to styled fallback writer
      // (do NOT return here â€” let exportFallbackDocx produce the themed output)
      exportFallbackDocx(dataObj, outName);
      return;
    }

    // Always use the programmatic fallback writer â€” it produces the correct
    // dark-navy themed table document regardless of template token status.
    console.warn('Using programmatic DOCX fallback writer (themed table output).');
    exportFallbackDocx(dataObj, outName);
    return;
  } catch (err) {
    try {
      exportFallbackDocx(dataObj, outName);
      return;
    } catch (err2) {
      throw new Error(`Both template and fallback export failed: ${err.message}; ${err2.message}`);
    }
  }
}

function wrapTextInParagraphs(text) {
  if (!text) return [];
  return String(text).split(/\r?\n/).map((line) => `<w:p><w:r><w:t>${escapeXml(line)}</w:t></w:r></w:p>`);
}

function escapeXml(unsafe) {
  return unsafe
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function exportFallbackDocx(dataObj, outName) {
  // â”€â”€ Column widths (twips = 1/1440 inch) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const LABEL_W = 3000;   // ~37% of page
  const VALUE_W = 5800;   // ~63% of page
  const TABLE_W = LABEL_W + VALUE_W;

  // Explicit inline colours — guaranteed to work in every Word version
  const LABEL_FILL     = '4472C4';  // Accent 1 (Grid Table 5 Dark - Accent 1)
  const VALUE_FILL     = 'BDD7EE';  // Accent1 Lighter 60% (band1)
  const VALUE_FILL_ALT = 'DEEAF6';  // Accent1 Lighter 80% (band2)


  function convertHtmlToOoxml(html, isLabel, rowIdx) {
    const parser = new DOMParser();
    // Convert newlines to breaks if they aren't HTML already
    const formattedHtml = String(html || '').includes('<') ? html : String(html || '').replace(/\r?\n/g, '<br>');
    const doc = parser.parseFromString(`<div>${formattedHtml || ''}</div>`, 'text/html');
    const root = doc.body.firstChild;

    const fill = (rowIdx === 0) ? LABEL_FILL : (isLabel ? LABEL_FILL : (rowIdx % 2 === 0 ? VALUE_FILL : VALUE_FILL_ALT));
    const defaultBold = (isLabel || rowIdx === 0);
    const defaultColor = (isLabel || rowIdx === 0) ? 'FFFFFF' : '000000';

    let paragraphsXml = [];
    let currentRuns = [];

    function flushParagraph(isBullet = false, isNumbered = false, numIndex = 1) {
      if (currentRuns.length === 0 && !isBullet && !isNumbered) {
        return;
      }
      const runsXml = currentRuns.join('');
      currentRuns = [];

      const beforeSp = isBullet || isNumbered ? "20" : "60";
      const afterSp = isBullet || isNumbered ? "20" : "60";

      let pPrInner = `<w:spacing w:before="${beforeSp}" w:after="${afterSp}"/>`;
      if (isBullet || isNumbered) {
        pPrInner += `<w:ind w:left="360" w:hanging="180"/>`;
      }

      paragraphsXml.push(`<w:p><w:pPr>${pPrInner}</w:pPr>${runsXml}</w:p>`);
    }

    function traverse(node, state = { bold: defaultBold, italic: false }) {
      if (node.nodeType === Node.TEXT_NODE) {
        const text = node.textContent;
        if (text) {
          const boldPart = state.bold ? '<w:b/><w:bCs/>' : '';
          const italicPart = state.italic ? '<w:i/><w:iCs/>' : '';
          const colorPart = `<w:color w:val="${defaultColor}"/>`;

          currentRuns.push(
            `<w:r><w:rPr>${boldPart}${italicPart}${colorPart}<w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr>` +
            `<w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r>`
          );
        }
      } else if (node.nodeType === Node.ELEMENT_NODE) {
        const tagName = node.tagName.toLowerCase();
        const nextState = { ...state };

        if (tagName === 'b' || tagName === 'strong') {
          nextState.bold = true;
        } else if (tagName === 'i' || tagName === 'em') {
          nextState.italic = true;
        } else if (tagName === 'br') {
          currentRuns.push('<w:r><w:br w:type="textWrapping"/></w:r>');
        } else if (tagName === 'li') {
          flushParagraph();

          const isBullet = node.parentNode && node.parentNode.tagName.toLowerCase() === 'ul';
          const isNumbered = node.parentNode && node.parentNode.tagName.toLowerCase() === 'ol';
          
          let index = 1;
          if (isNumbered) {
            let sibling = node.previousSibling;
            while (sibling) {
              if (sibling.nodeType === Node.ELEMENT_NODE && sibling.tagName.toLowerCase() === 'li') {
                index++;
              }
              sibling = sibling.previousSibling;
            }
          }

          const prefix = isBullet ? '• ' : `${index}. `;
          const prefixBold = defaultBold ? '<w:b/><w:bCs/>' : '';
          const prefixColor = `<w:color w:val="${defaultColor}"/>`;
          currentRuns.push(
            `<w:r><w:rPr>${prefixBold}${prefixColor}<w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr>` +
            `<w:t xml:space="preserve">${prefix}</w:t></w:r>`
          );

          for (let child of node.childNodes) {
            traverse(child, nextState);
          }

          flushParagraph(isBullet, isNumbered, index);
          return;
        } else if (tagName === 'p' || tagName === 'div') {
          flushParagraph();
          for (let child of node.childNodes) {
            traverse(child, nextState);
          }
          flushParagraph();
          return;
        }

        for (let child of node.childNodes) {
          traverse(child, nextState);
        }
      }
    }

    for (let child of root.childNodes) {
      traverse(child);
    }
    flushParagraph();

    if (paragraphsXml.length === 0) {
      paragraphsXml.push(`<w:p><w:pPr><w:spacing w:before="60" w:after="60"/></w:pPr></w:p>`);
    }

    return paragraphsXml.join('');
  }

  function cellXml(text, width, isLabel, rowIdx) {
    const fill = (rowIdx === 0) ? LABEL_FILL : (isLabel ? LABEL_FILL : (rowIdx % 2 === 0 ? VALUE_FILL : VALUE_FILL_ALT));
    const shd = `<w:shd w:val="clear" w:color="auto" w:fill="${fill}"/>`;
    const bdr =
      '<w:tcBorders>' +
      '<w:top    w:val="single" w:sz="4" w:space="0" w:color="FFFFFF"/>' +
      '<w:left   w:val="single" w:sz="4" w:space="0" w:color="FFFFFF"/>' +
      '<w:bottom w:val="single" w:sz="4" w:space="0" w:color="FFFFFF"/>' +
      '<w:right  w:val="single" w:sz="4" w:space="0" w:color="FFFFFF"/>' +
      '</w:tcBorders>';
    const bodyXml = convertHtmlToOoxml(text, isLabel, rowIdx);
    return `<w:tc>` +
      `<w:tcPr><w:tcW w:w="${width}" w:type="dxa"/>${bdr}${shd}</w:tcPr>` +
      `${bodyXml}` +
      `</w:tc>`;
  }

  function tableRow(label, value, rowIdx) {
    return `<w:tr>${cellXml(label, LABEL_W, true, rowIdx)}${cellXml(value, VALUE_W, false, rowIdx)}</w:tr>`;
  }

  // Table — NO tblStyle; all colours are inline direct formatting
  function buildTable(rows) {
    const tblPr =
      `<w:tblPr>` +
      `<w:tblW w:w="${TABLE_W}" w:type="dxa"/>` +
      `<w:tblLook w:val="0000" w:firstRow="0" w:lastRow="0" ` +
        `w:firstColumn="0" w:lastColumn="0" w:noHBand="1" w:noVBand="1"/>` +
      `<w:tblCellMar>` +
        `<w:top w:w="80" w:type="dxa"/>` +
        `<w:left w:w="115" w:type="dxa"/>` +
        `<w:bottom w:w="80" w:type="dxa"/>` +
        `<w:right w:w="115" w:type="dxa"/>` +
      `</w:tblCellMar>` +
      `</w:tblPr>`;
    return `<w:tbl>${tblPr}${rows.map(([l, v], i) => tableRow(l, v, i)).join('')}</w:tbl>`;
  }

  function boldTitle(text) {
    return `<w:p>` +
      `<w:pPr><w:spacing w:before="120" w:after="80"/></w:pPr>` +
      `<w:r><w:rPr><w:b/><w:bCs/><w:sz w:val="28"/><w:szCs w:val="28"/></w:rPr>` +
      `<w:t>${escapeXml(text)}</w:t></w:r></w:p>`;
  }

  function sectionTitle(text) {
    return `<w:p>` +
      `<w:pPr><w:spacing w:before="200" w:after="80"/></w:pPr>` +
      `<w:r><w:rPr><w:b/><w:bCs/><w:sz w:val="24"/><w:szCs w:val="24"/></w:rPr>` +
      `<w:t>${escapeXml(text)}</w:t></w:r></w:p>`;
  }

  // â”€â”€ Row data â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const analysisRows = [
    ['Project',                           dataObj.project              || ''],
    ['Date',                              dataObj.date                 || ''],
    ['Developer',                         dataObj.developer            || ''],
    ['JIRA Number',                       dataObj.jiraNumber           || ''],
    ['JIRA Title',                        dataObj.jiraTitle            || ''],
    ['Requirements overview/ Issue mentioned in\nthe Ticket',
                                          dataObj.requirementsOverview || dataObj.description || ''],
    ['Triage Point',                      dataObj.triagePoint          || ''],
    ['Bug/Feature',                       dataObj.bugFeature           || ''],
    ['Story Point',                       dataObj.storyPoint           || ''],
    ['ETA / Estimated Time of Arrival',   dataObj.eta                  || ''],
    ['Scope',                             dataObj.scope                || ''],
    ['Existing Structure',                dataObj.existingStructure    || ''],
    ['Why it is not working',             dataObj.whyNotWorking        || ''],
    ['Proposal Structure',                dataObj.proposalStructure    || ''],
    ['Root Cause Analysis',               dataObj.rootCauseAnalysis    || ''],
    ['Analyzed Environment',              dataObj.analyzedEnvironment  || ''],
    ['If Ticket was Failed, We need to Mention why it\nwas failing and how it was missed, Actions taken',
                                          dataObj.failedTicketNotes    || ''],
  ];

  const testRows = [
    ['Test Environment',          dataObj.testEnvironment   || ''],
    ['Current Behavior',          dataObj.currentBehavior   || ''],
    ['Expected Behavior',         dataObj.expectedBehavior  || ''],
    ['Steps / Scope for Testing', dataObj.stepsScopeTesting || ''],
    ['Unit Test Cases',           dataObj.unitTestCases     || ''],
    ['Regression Testing',        dataObj.regressionTesting || ''],
  ];
  const hasTestData = testRows.some(([, v]) => v.trim() !== '');

  // â”€â”€ document.xml â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  let body = boldTitle('Analysis Document');
  body += buildTable(analysisRows);
  if (hasTestData) {
    body += sectionTitle('Test:');
    body += buildTable(testRows);
  }
  body += `<w:sectPr>` +
    `<w:pgSz w:w="12240" w:h="15840"/>` +
    `<w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" ` +
      `w:header="709" w:footer="709" w:gutter="0"/>` +
    `</w:sectPr>`;

  const W  = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const documentXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<w:document xmlns:w="${W}" ` +
      `xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
    `<w:body>${body}</w:body>` +
    `</w:document>`;

  // â”€â”€ styles.xml â€” registers GridTable4-Accent1 as a known latent style â”€â”€â”€â”€
  // Word reads this and applies its built-in definition for the style.
  const stylesXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<w:styles xmlns:w="${W}" ` +
      `xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006" ` +
      `mc:Ignorable="w14" ` +
      `xmlns:w14="http://schemas.microsoft.com/office/word/2010/wordml">` +
    `<w:docDefaults>` +
      `<w:rPrDefault><w:rPr>` +
        `<w:rFonts w:asciiTheme="minorHAnsi" w:hAnsiTheme="minorHAnsi" w:cstheme="minorBidi"/>` +
        `<w:sz w:val="20"/><w:szCs w:val="20"/>` +
      `</w:rPr></w:rPrDefault>` +
    `</w:docDefaults>` +
    `<w:latentStyles w:defLockedState="0" w:defUIPriority="99" ` +
      `w:defSemiHidden="0" w:defUnhideWhenUsed="0" w:defQFormat="0" w:count="376">` +
      `<w:lsdException w:name="Grid Table 4 - Accent 1" w:uiPriority="99" ` +
        `w:unhideWhenUsed="0"/>` +
    `</w:latentStyles>` +
    `</w:styles>`;

  // â”€â”€ theme1.xml â€” standard Office theme (Accent 1 = blue #4472C4) â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const A = 'http://schemas.openxmlformats.org/drawingml/2006/main';
  const themeXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<a:theme xmlns:a="${A}" name="Office Theme">` +
    `<a:themeElements>` +
      `<a:clrScheme name="Office">` +
        `<a:dk1><a:sysClr val="windowText" lastClr="000000"/></a:dk1>` +
        `<a:lt1><a:sysClr val="window" lastClr="FFFFFF"/></a:lt1>` +
        `<a:dk2><a:srgbClr val="44546A"/></a:dk2>` +
        `<a:lt2><a:srgbClr val="E7E6E6"/></a:lt2>` +
        `<a:accent1><a:srgbClr val="4472C4"/></a:accent1>` +
        `<a:accent2><a:srgbClr val="ED7D31"/></a:accent2>` +
        `<a:accent3><a:srgbClr val="A9D18E"/></a:accent3>` +
        `<a:accent4><a:srgbClr val="FFC000"/></a:accent4>` +
        `<a:accent5><a:srgbClr val="5B9BD5"/></a:accent5>` +
        `<a:accent6><a:srgbClr val="70AD47"/></a:accent6>` +
        `<a:hlink><a:srgbClr val="0563C1"/></a:hlink>` +
        `<a:folHlink><a:srgbClr val="954F72"/></a:folHlink>` +
      `</a:clrScheme>` +
      `<a:fontScheme name="Office">` +
        `<a:majorFont><a:latin typeface="Calibri Light"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont>` +
        `<a:minorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont>` +
      `</a:fontScheme>` +
      `<a:fmtScheme name="Office">` +
        `<a:fillStyleLst>` +
          `<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>` +
          `<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>` +
          `<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>` +
        `</a:fillStyleLst>` +
        `<a:lnStyleLst>` +
          `<a:ln w="6350"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln>` +
          `<a:ln w="12700"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln>` +
          `<a:ln w="19050"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln>` +
        `</a:lnStyleLst>` +
        `<a:effectStyleLst>` +
          `<a:effectStyle><a:effectLst/></a:effectStyle>` +
          `<a:effectStyle><a:effectLst/></a:effectStyle>` +
          `<a:effectStyle><a:effectLst/></a:effectStyle>` +
        `</a:effectStyleLst>` +
        `<a:bgFillStyleLst>` +
          `<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>` +
          `<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>` +
          `<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>` +
        `</a:bgFillStyleLst>` +
      `</a:fmtScheme>` +
    `</a:themeElements>` +
    `</a:theme>`;

  // â”€â”€ Package manifest files â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const PKG  = 'http://schemas.openxmlformats.org/package/2006';
  const OFC  = 'http://schemas.openxmlformats.org/officeDocument/2006';

  const contentTypes =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Types xmlns="${PKG}/content-types">` +
    `<Default Extension="rels" ContentType="${PKG}/relationships+xml"/>` +
    `<Default Extension="xml"  ContentType="application/xml"/>` +
    `<Override PartName="/word/document.xml"` +
      ` ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>` +
    `<Override PartName="/word/styles.xml"` +
      ` ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>` +
    `<Override PartName="/word/theme/theme1.xml"` +
      ` ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>` +
    `</Types>`;

  const pkgRels =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Relationships xmlns="${PKG}/relationships">` +
    `<Relationship Id="rId1" Target="word/document.xml"` +
      ` Type="${OFC}/relationships/officeDocument"/>` +
    `</Relationships>`;

  // word/_rels/document.xml.rels â€” links styles + theme into the document
  const docRels =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Relationships xmlns="${PKG}/relationships">` +
    `<Relationship Id="rId1" Target="styles.xml"` +
      ` Type="${OFC}/relationships/styles"/>` +
    `<Relationship Id="rId2" Target="theme/theme1.xml"` +
      ` Type="${OFC}/relationships/theme"/>` +
    `</Relationships>`;

  const coreXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<cp:coreProperties` +
      ` xmlns:cp="${PKG}/metadata/core-properties"` +
      ` xmlns:dc="http://purl.org/dc/elements/1.1/"` +
      ` xmlns:dcterms="http://purl.org/dc/terms/"` +
      ` xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">` +
    `<dc:creator>${escapeXml(dataObj.developer || '')}</dc:creator>` +
    `<dcterms:created xsi:type="dcterms:W3CDTF">${new Date().toISOString()}</dcterms:created>` +
    `</cp:coreProperties>`;

  // â”€â”€ Build ZIP â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const zip = new window.PizZip();
  zip.file('[Content_Types].xml', contentTypes);
  zip.folder('_rels').file('.rels', pkgRels);
  zip.folder('docProps').file('core.xml', coreXml);
  zip.folder('word').file('document.xml', documentXml);
  zip.folder('word').file('styles.xml', stylesXml);
  zip.folder('word').folder('theme').file('theme1.xml', themeXml);
  zip.folder('word').folder('_rels').file('document.xml.rels', docRels);

  const blob = zip.generate({
    type: 'blob',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  });
  window.saveAs(blob, outName);
}

function escapeRegExp(string) {
  return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function exportDoc(kind = "analysis") {
  const data = collectFormData();

  if (!data.jiraNumber) {
    setStatus("JIRA number is required before export.", true);
    return;
  }

  try {
    setStatus("Preparing DOCX export...");

    const safeTicket = data.jiraNumber.replace(/[^a-zA-Z0-9-_]/g, "_");

    if (kind === "analysis" || kind === "both") {
      const analysisData = normalizeForTemplate(data);
      await exportSingle("template/Analysis_Document_Template.docx", analysisData, `${safeTicket}_analysis.docx`);
      chrome.runtime.sendMessage({ type: "SAVE_EXPORT_HISTORY", payload: { jiraNumber: data.jiraNumber, jiraTitle: data.jiraTitle, exportedAt: new Date().toISOString(), type: "analysis" } });
    }

    if (kind === "test" || kind === "both") {
      const testData = normalizeForTestTemplate(data);
      await exportSingle("template/Test_Document_Template.docx", testData, `${safeTicket}_test.docx`);
      chrome.runtime.sendMessage({ type: "SAVE_EXPORT_HISTORY", payload: { jiraNumber: data.jiraNumber, jiraTitle: data.jiraTitle, exportedAt: new Date().toISOString(), type: "test" } });
    }

    setStatus("DOCX export(s) completed.");
  } catch (error) {
    setStatus(`Export failed: ${error.message}`, true);
  }
}

async function boot() {
  bindTabs();
  bindActions();
  initRichTextEditors();
  await initializeFromJira();
  renderPreview();
}

boot().catch((error) => setStatus(error.message, true));

