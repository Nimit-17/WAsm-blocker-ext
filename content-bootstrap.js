(function injectPageGuard() {
  const script = document.createElement("script");
  script.src = chrome.runtime.getURL("injected-guard.js");
  script.onload = () => script.remove();

  const parent = document.documentElement || document.head || document.body;
  if (parent) {
    parent.prepend(script);
  }
})();
