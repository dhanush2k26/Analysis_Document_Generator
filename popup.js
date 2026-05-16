const statusEl = document.getElementById("status");
const openFormBtn = document.getElementById("openFormBtn");

function setStatus(message, isError = false) {
  statusEl.textContent = message;
  statusEl.style.color = isError ? "#a12323" : "#1f2328";
}

openFormBtn.addEventListener("click", () => {
  openFormBtn.disabled = true;
  setStatus("Reading active JIRA ticket...");

  chrome.runtime.sendMessage({ type: "OPEN_FORM_FROM_ACTIVE_TAB" }, (res) => {
    openFormBtn.disabled = false;

    if (chrome.runtime.lastError) {
      setStatus(chrome.runtime.lastError.message, true);
      return;
    }

    if (!res?.ok) {
      const message = res?.error || "Unable to open analysis form.";
      setStatus(message, true);
      return;
    }

    setStatus("Form opened in a new tab.");
    window.close();
  });
});
