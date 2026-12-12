// Content script injected into https://gemini.google.com/*
// Auto-pastes the prompt into Gemini's rich-textarea input and optionally clicks Send.

(() => {
  function findGeminiEditor() {
    return (
      document.querySelector('rich-textarea div.ql-editor[contenteditable="true"]') ||
      document.querySelector('div[contenteditable="true"][role="textbox"]') ||
      document.querySelector('textarea[placeholder]')
    );
  }

  function findSendButton() {
    return (
      document.querySelector('button.send-button:not([disabled])') ||
      document.querySelector('button[aria-label*="Send" i]:not([disabled])') ||
      document.querySelector('button[aria-label*="Kirim" i]:not([disabled])')
    );
  }

  function injectPrompt(prompt, autoSend = true) {
    let attempts = 0;
    const maxAttempts = 40; // wait up to ~12s for Gemini SPA to finish mounting

    const timer = setInterval(() => {
      attempts++;
      const editor = findGeminiEditor();
      if (!editor) {
        if (attempts >= maxAttempts) clearInterval(timer);
        return;
      }
      clearInterval(timer);

      editor.focus();
      if (editor.tagName === "TEXTAREA") {
        editor.value = prompt;
        editor.dispatchEvent(new Event("input", { bubbles: true }));
      } else {
        // Insert cleanly as paragraphs for Quill / contenteditable
        editor.innerHTML = "";
        const lines = prompt.split("\n");
        lines.forEach((line) => {
          const p = document.createElement("p");
          p.textContent = line || "\u200B";
          editor.appendChild(p);
        });
        editor.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText" }));
      }

      if (autoSend) {
        setTimeout(() => {
          const btn = findSendButton();
          if (btn) {
            btn.click();
          } else {
            editor.dispatchEvent(
              new KeyboardEvent("keydown", { key: "Enter", code: "Enter", keyCode: 13, bubbles: true })
            );
          }
        }, 450);
      }
    }, 300);
  }

  // 1. Listen for live messages when Gemini tab is already open
  chrome.runtime.onMessage.addListener((msg) => {
    if (msg?.type === "UKMPPD_INJECT_PROMPT" && msg.prompt) {
      injectPrompt(msg.prompt, msg.autoSend !== false);
    }
  });

  // 2. Check storage on fresh page load (if prompt was sent within last 30 seconds)
  chrome.storage.local.get("ukmppd_pending_prompt", (res) => {
    const item = res?.ukmppd_pending_prompt;
    if (item && item.prompt && Date.now() - item.ts < 30000) {
      chrome.storage.local.remove("ukmppd_pending_prompt");
      injectPrompt(item.prompt, item.autoSend !== false);
    }
  });
})();
