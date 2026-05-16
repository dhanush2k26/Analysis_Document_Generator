const STORAGE_KEYS = {
  JIRA_DATA: "jiraData",
  FORM_DRAFT: "formDraft",
  HISTORY: "exportHistory"
};

async function getActiveTab() {
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  return tabs[0];
}

async function requestJiraDataFromTab(tabId) {
  // Ensure the content script is available by injecting it programmatically
  const ensure = () =>
    new Promise((res) => {
      try {
        chrome.scripting.executeScript(
          { target: { tabId }, files: ["content.js"] },
          () => {
            if (chrome.runtime.lastError) {
              res({ ok: false, error: chrome.runtime.lastError.message });
              return;
            }
            res({ ok: true });
          }
        );
      } catch (e) {
        res({ ok: false, error: e.message });
      }
    });

  const injected = await ensure();
  if (!injected.ok) {
    return { ok: false, error: injected.error };
  }

  return new Promise((resolve) => {
    chrome.tabs.sendMessage(tabId, { type: "GET_JIRA_DATA" }, (response) => {
      if (chrome.runtime.lastError) {
        resolve({ ok: false, error: chrome.runtime.lastError.message });
        return;
      }

      resolve({ ok: true, data: response || {} });
    });
  });
}

async function openFormWithActiveTabData() {
  const tab = await getActiveTab();

  if (!tab || !tab.id) {
    throw new Error("No active tab was found.");
  }

  console.log('background: requesting JIRA data from tab', tab.id, 'url:', tab.url);
  const result = await requestJiraDataFromTab(tab.id);
  console.log('background: requestJiraDataFromTab result=', result);

  if (!result.ok) {
    throw new Error(result.error || "Unable to read data from the active tab.");
  }

  const jiraData = {
    ...result.data,
    sourceUrl: tab.url || "",
    capturedAt: new Date().toISOString()
  };

  console.log('background: storing jiraData=', jiraData);
  await chrome.storage.local.set({ [STORAGE_KEYS.JIRA_DATA]: jiraData });
  console.log('background: opening form.html');
  await chrome.tabs.create({ url: chrome.runtime.getURL("form.html") });

  return jiraData;
}

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request?.type === "OPEN_FORM_FROM_ACTIVE_TAB") {
    openFormWithActiveTabData()
      .then((jiraData) => sendResponse({ ok: true, jiraData }))
      .catch((error) => sendResponse({ ok: false, error: error.message }));

    return true;
  }

  if (request?.type === "SAVE_EXPORT_HISTORY") {
    chrome.storage.local.get([STORAGE_KEYS.HISTORY], (res) => {
      const history = Array.isArray(res[STORAGE_KEYS.HISTORY]) ? res[STORAGE_KEYS.HISTORY] : [];
      const next = [request.payload, ...history].slice(0, 25);
      chrome.storage.local.set({ [STORAGE_KEYS.HISTORY]: next }, () => {
        sendResponse({ ok: true, count: next.length });
      });
    });

    return true;
  }

  return false;
});
