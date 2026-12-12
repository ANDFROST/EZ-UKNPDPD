// Background Service Worker (Manifest V3)
// Manages a dedicated Gemini side-window and delivers prompts to gemini_injector.js

let geminiWindowId = null;
let geminiTabId = null;
let isOpeningGemini = false;

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg?.type !== "UKMPPD_SEND_TO_GEMINI") return;

  const prompt = (msg.prompt || "").trim();
  const autoSend = !!msg.autoSend;
  if (!prompt) {
    sendResponse({ ok: false, error: "Prompt kosong" });
    return true;
  }

  chrome.storage.local.set({
    ukmppd_pending_prompt: {
      prompt,
      autoSend,
      ts: Date.now()
    }
  }, () => {
    openOrFocusGeminiWindow(prompt, autoSend, sendResponse);
  });

  return true;
});

async function findExistingGeminiTab() {
  // 1. Check cached tabId first
  if (geminiTabId !== null) {
    try {
      const tab = await chrome.tabs.get(geminiTabId);
      if (tab && tab.url && tab.url.startsWith("https://gemini.google.com")) {
        return tab;
      }
    } catch (_) {
      geminiTabId = null;
      geminiWindowId = null;
    }
  }
  // 2. Also check persisted tabId in storage (survives MV3 service worker sleep!)
  try {
    const stored = await chrome.storage.local.get("ukmppd_gemini_tab_id");
    const savedId = stored?.ukmppd_gemini_tab_id;
    if (typeof savedId === "number") {
      try {
        const tab = await chrome.tabs.get(savedId);
        if (tab && tab.url && tab.url.startsWith("https://gemini.google.com")) {
          geminiTabId = tab.id;
          geminiWindowId = tab.windowId;
          return tab;
        }
      } catch (_) {}
    }
  } catch (_) {}

  // 3. Fallback: scan any open Gemini popup/tab so we NEVER open a duplicate
  try {
    const tabs = await chrome.tabs.query({ url: "https://gemini.google.com/*" });
    if (tabs && tabs.length > 0) {
      geminiTabId = tabs[0].id;
      geminiWindowId = tabs[0].windowId;
      chrome.storage.local.set({ ukmppd_gemini_tab_id: geminiTabId });
      return tabs[0];
    }
  } catch (_) {}

  return null;
}

async function openOrFocusGeminiWindow(prompt, autoSend, sendResponse) {
  if (isOpeningGemini) {
    sendResponse({ ok: true, reused: true });
    return;
  }
  try {
    const existingTab = await findExistingGeminiTab();
    if (existingTab) {
      if (existingTab.windowId) {
        await chrome.windows.update(existingTab.windowId, { focused: true });
      }
      await chrome.tabs.update(existingTab.id, { active: true });
      chrome.tabs.sendMessage(existingTab.id, {
        type: "UKMPPD_INJECT_PROMPT",
        prompt,
        autoSend
      }).catch(() => {});
      sendResponse({ ok: true, reused: true });
      return;
    }

    isOpeningGemini = true;
    let winWidth = 480;
    let winHeight = 860;
    let left = 900;
    let top = 0;
    try {
      const curWin = await chrome.windows.getLastFocused();
      if (curWin && curWin.width && curWin.height) {
        winWidth = Math.min(500, Math.max(400, Math.floor(curWin.width * 0.36)));
        winHeight = curWin.height;
        left = Math.max(0, (curWin.left || 0) + curWin.width - winWidth);
        top = curWin.top || 0;
      }
    } catch (_) {}

    const created = await chrome.windows.create({
      url: "https://gemini.google.com/app",
      type: "popup",
      width: winWidth,
      height: winHeight,
      left,
      top,
      focused: true
    });

    geminiWindowId = created.id;
    geminiTabId = created.tabs?.[0]?.id ?? null;
    if (geminiTabId !== null) {
      chrome.storage.local.set({ ukmppd_gemini_tab_id: geminiTabId });
    }
    sendResponse({ ok: true, reused: false });
  } catch (err) {
    sendResponse({ ok: false, error: String(err) });
  } finally {
    isOpeningGemini = false;
  }
}

chrome.tabs.onRemoved.addListener((tabId) => {
  if (tabId === geminiTabId) {
    geminiTabId = null;
    geminiWindowId = null;
    chrome.storage.local.remove("ukmppd_gemini_tab_id");
  }
});
