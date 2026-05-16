function textFromSelector(selectors) {
  for (const selector of selectors) {
    const element = document.querySelector(selector);
    if (element?.innerText?.trim()) {
      return element.innerText.trim();
    }
  }
  return "";
}

function getTicketNumber() {
  const fromBreadcrumb = textFromSelector([
    '[data-testid="issue.views.issue-base.foundation.breadcrumbs.current-issue.item"]',
    '[data-testid="issue.views.issue-base.foundation.breadcrumbs.current-issue.key"]'
  ]);

  if (fromBreadcrumb) {
    return fromBreadcrumb;
  }

  const fromUrl = window.location.pathname.match(/\/browse\/([A-Z][A-Z0-9]+-\d+)/i);
  return fromUrl?.[1] || "";
}

function getJiraData() {
  const ticketNumber = getTicketNumber();
  const title = textFromSelector([
    '[data-testid="issue.views.issue-base.foundation.summary.heading"]',
    '[data-testid="issue-field-summary.ui.issue-field-heading"]',
    'h1[data-test-id="issue.views.issue-base.foundation.summary.heading"]',
    'h1'
  ]);

  const description = textFromSelector([
    '[data-testid="issue.views.field.rich-text.description"]',
    '[data-testid="issue.views.field.description.description-field"]',
    '[data-testid="description-field"]',
    '#description-val',
    '[id*="description"]'
  ]);

  return {
    ticketNumber,
    title,
    description
  };
}

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request?.type === "GET_JIRA_DATA") {
    sendResponse(getJiraData());
  }
});
