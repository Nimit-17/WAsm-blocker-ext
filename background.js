const BLOCKED_URL_PREFIXES = ["blob:", "data:"];

function isBlockedDownload(downloadItem) {
  const url = downloadItem.finalUrl || downloadItem.url || "";
  return BLOCKED_URL_PREFIXES.some((prefix) => url.startsWith(prefix));
}

chrome.downloads.onCreated.addListener((downloadItem) => {
  if (!isBlockedDownload(downloadItem)) {
    return;
  }

  chrome.downloads.cancel(downloadItem.id, () => {
    if (chrome.runtime.lastError) {
      console.warn(
        "Blob/Data Download Blocker could not cancel download:",
        chrome.runtime.lastError.message
      );
    }
  });
});
