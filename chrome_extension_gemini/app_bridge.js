// Content script injected into UKMPPD App (localhost / 127.0.0.1 / file://)
// Bridges window.postMessage from app.js to the Chrome Extension background worker.

(() => {
  // Announce extension presence to app.js
  document.documentElement.dataset.ukmppdGeminiExt = "ready";
  window.postMessage({ type: "UKMPPD_GEMINI_EXT_READY" }, "*");

  window.addEventListener("message", (event) => {
    if (event.source !== window) return;
    if (event.data?.type === "UKMPPD_LEARN_SEND") {
      chrome.runtime.sendMessage(
        {
          type: "UKMPPD_SEND_TO_GEMINI",
          prompt: event.data.prompt,
          autoSend: event.data.autoSend !== false
        },
        (resp) => {
          window.postMessage(
            { type: "UKMPPD_LEARN_SEND_ACK", ok: !!resp?.ok, reused: !!resp?.reused },
            "*"
          );
        }
      );
    }
  });
})();
