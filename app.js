/**
 * CBT UKMPPD Simulator — Core Application Logic (Desktop & Android PWA)
 * Fitur: Bank Soal Modular, Mode CBT & Mode Belajar, Auto-Save Sesi,
 * Coret Opsi, Navigasi Mobile Drawer & Swipe, Dark Mode, Editor Soal & Paste Gambar.
 */

// =============================================================================
// 1. STATE GLOBAL APLIKASI
// =============================================================================
const appState = {
  packs: [],
  sourcePack: null,
  activePack: null,
  shuffleEnabled: true,
  activeShufflePlan: null,
  currentQuestionIdx: 0,
  answers: {},        // { [nomor]: 'A' | 'B' | 'C' | 'D' | 'E' }
  flags: {},          // { [nomor]: boolean }
  eliminated: {},     // { [nomor]: { A: true, ... } }
  totalSeconds: 0,
  remainingSeconds: 0,
  elapsedSeconds: 0,
  timerId: null,
  isPaused: false,
  fontSizePx: 15,
  durationMode: 60,   // detik per soal (default 60 = 1 menit)
  examMode: "cbt",    // "cbt" | "study"
  // Filter & Foldering
  filterTipe: "ALL",
  filterSumber: "ALL",
  folders: [],
  activeFolderId: null,
  editingFolderId: null,
  folderFormColor: "teal",
  folderPickerFolderId: null,
  folderPickerSelectedIds: new Set(),
  folderPickerFilter: "all",
  ptfPackId: null,

  // Editor Paket
  editingPack: null,
  editingQuestionIdx: 0,

  // Merge Tool
  mergeFilesData: [],

  // PWA Install Prompt
  deferredInstallPrompt: null
};

const SESSION_STORAGE_KEY = "ukmppd_active_session_v2";
const IS_HTTP_SERVER = location.protocol === "http:" || location.protocol === "https:";

// Safe storage wrapper (anti-crash di Android content:// & WebView ketat)
const _memStore = {};
const safeStorage = {
  getItem(key) {
    try { return window.localStorage.getItem(key); } catch (e) { return Object.prototype.hasOwnProperty.call(_memStore, key) ? _memStore[key] : null; }
  },
  setItem(key, val) {
    _memStore[key] = String(val);
    try { window.localStorage.setItem(key, String(val)); } catch (e) {}
  },
  removeItem(key) {
    delete _memStore[key];
    try { window.localStorage.removeItem(key); } catch (e) {}
  }
};

// =============================================================================
// 2. PWA REGISTRATION, DARK MODE & DROPDOWN MENU
// =============================================================================
if ("serviceWorker" in navigator && (location.protocol === "http:" || location.protocol === "https:")) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  });
}

window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  appState.deferredInstallPrompt = e;
  const btn = document.getElementById("btn-install-pwa");
  if (btn) {
    btn.classList.remove("hidden");
    btn.classList.add("inline-flex");
  }
});

document.getElementById("btn-install-pwa")?.addEventListener("click", async () => {
  if (!appState.deferredInstallPrompt) return;
  appState.deferredInstallPrompt.prompt();
  const { outcome } = await appState.deferredInstallPrompt.userChoice;
  if (outcome === "accepted") {
    showToast("Aplikasi sedang dipasang ke layar utama!", "success");
  }
  appState.deferredInstallPrompt = null;
  document.getElementById("btn-install-pwa")?.classList.add("hidden");
});

function applyTheme(theme) {
  const isDark = theme === "dark";
  document.documentElement.classList.toggle("dark", isDark);
  document.getElementById("icon-sun")?.classList.toggle("hidden", !isDark);
  document.getElementById("icon-moon")?.classList.toggle("hidden", isDark);
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) metaTheme.setAttribute("content", isDark ? "#0f172a" : "#0d9488");
  try {
    safeStorage.setItem("ukmppd_theme", theme);
  } catch (e) {}
}

(function initTheme() {
  const saved = safeStorage.getItem("ukmppd_theme");
  if (saved === "dark" || saved === "light") {
    applyTheme(saved);
  } else if (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches) {
    applyTheme("dark");
  } else {
    applyTheme("light");
  }
})();

document.getElementById("btn-toggle-theme")?.addEventListener("click", () => {
  const isDark = document.documentElement.classList.contains("dark");
  applyTheme(isDark ? "light" : "dark");
});

// Header overflow menu
const headerMenuBtn = document.getElementById("btn-header-menu");
const headerDropdown = document.getElementById("header-dropdown-menu");

headerMenuBtn?.addEventListener("click", (e) => {
  e.stopPropagation();
  headerDropdown?.classList.toggle("hidden");
});

document.addEventListener("click", (e) => {
  if (headerDropdown && !headerDropdown.classList.contains("hidden")) {
    if (!headerDropdown.contains(e.target) && e.target !== headerMenuBtn) {
      headerDropdown.classList.add("hidden");
    }
  }
});

headerDropdown?.querySelectorAll("button").forEach((btn) => {
  btn.addEventListener("click", () => headerDropdown.classList.add("hidden"));
});

// =============================================================================
// 3. UTILITAS UI (TOAST, MODAL, FORMAT WAKTU)
// =============================================================================
let toastTimeout = null;
function showToast(message, type = "info") {
  const banner = document.getElementById("toast-banner");
  const icon = document.getElementById("toast-icon");
  const msgEl = document.getElementById("toast-message");
  if (!banner || !icon || !msgEl) return;

  msgEl.textContent = message;
  if (type === "error") {
    icon.textContent = "✕";
    icon.className = "text-rose-400 font-extrabold text-sm shrink-0";
  } else if (type === "success") {
    icon.textContent = "✓";
    icon.className = "text-emerald-400 font-extrabold text-sm shrink-0";
  } else {
    icon.textContent = "ℹ";
    icon.className = "text-teal-400 font-extrabold text-sm shrink-0";
  }

  banner.classList.remove("hidden");
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => banner.classList.add("hidden"), 3800);
}

document.getElementById("toast-close")?.addEventListener("click", () => {
  document.getElementById("toast-banner")?.classList.add("hidden");
});

function openModal(id) {
  document.getElementById(id)?.classList.remove("hidden");
}

function closeModal(id) {
  document.getElementById(id)?.classList.add("hidden");
}

document.querySelectorAll("[data-close-modal]").forEach((btn) => {
  btn.addEventListener("click", () => closeModal(btn.getAttribute("data-close-modal")));
});

[
  "modal-confirm-finish",
  "modal-pause",
  "modal-lab",
  "modal-ai-guide",
  "modal-image-zoom",
  "modal-edit-pack",
  "modal-merge-packs",
  "modal-single-question-edit",
  "modal-mobile-connect",
  "modal-calculator",
  "modal-folders-manager",
  "modal-folder-form",
  "modal-folder-add-packs",
  "modal-pack-to-folder"
].forEach((id) => {
  const modal = document.getElementById(id);
  if (modal) {
    modal.addEventListener("click", (e) => {
      if (e.target === modal) closeModal(id);
    });
  }
});

function openImageZoom(src) {
  if (!src) return;
  const zoomEl = document.getElementById("zoomed-image-el");
  if (zoomEl) {
    zoomEl.src = src;
    openModal("modal-image-zoom");
  }
}

document.getElementById("exam-q-image")?.addEventListener("click", (e) => openImageZoom(e.target.src));
document.getElementById("study-feedback-img")?.addEventListener("click", (e) => openImageZoom(e.target.src));

function switchView(viewId) {
  ["view-dashboard", "view-exam", "view-review"].forEach((id) => {
    document.getElementById(id)?.classList.toggle("hidden", id !== viewId);
  });
  window.scrollTo({ top: 0, behavior: "instant" });
}

function formatHMS(totalSec) {
  const safe = Math.max(0, Math.floor(totalSec));
  const h = String(Math.floor(safe / 3600)).padStart(2, "0");
  const m = String(Math.floor((safe % 3600) / 60)).padStart(2, "0");
  const s = String(safe % 60).padStart(2, "0");
  return `${h}:${m}:${s}`;
}

function formatMS(totalSec) {
  const safe = Math.max(0, Math.floor(totalSec));
  const m = String(Math.floor(safe / 60)).padStart(2, "0");
  const s = String(safe % 60).padStart(2, "0");
  return `${m}:${s}`;
}

function copyText(text, successMsg) {
  if (navigator.clipboard && window.isSecureContext) {
    navigator.clipboard.writeText(text).then(
      () => showToast(successMsg, "success"),
      () => fallbackCopy(text, successMsg)
    );
  } else {
    fallbackCopy(text, successMsg);
  }
}

function fallbackCopy(text, successMsg) {
  const ta = document.createElement("textarea");
  ta.value = text;
  document.body.appendChild(ta);
  ta.select();
  document.execCommand("copy");
  document.body.removeChild(ta);
  showToast(successMsg, "success");
}

function downloadJsonFile(filename, jsonData) {
  const str = typeof jsonData === "string" ? jsonData : JSON.stringify(jsonData, null, 2);
  const blob = new Blob([str], { type: "application/json;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename.endsWith(".json") ? filename : `${filename}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// =============================================================================
// 4. MODAL BUKA DI HP / ANDROID (QR CODE & LOCAL WIFI URL)
// =============================================================================
document.getElementById("btn-open-mobile-connect")?.addEventListener("click", async () => {
  openModal("modal-mobile-connect");
  const statusEl = document.getElementById("mobile-url-status");
  const urlBox = document.getElementById("mobile-url-box");
  const urlText = document.getElementById("mobile-url-text");
  const qrImg = document.getElementById("mobile-qr-img");

  statusEl.textContent = "Mendeteksi alamat WiFi lokal...";
  statusEl.classList.remove("hidden");
  urlBox.classList.add("hidden");
  qrImg.classList.add("hidden");

  try {
    const res = await fetch("/api/network-info", { cache: "no-store" });
    if (!res.ok) throw new Error("Offline");
    const info = await res.json();
    const mobileUrl = info.mobile_url;

    urlText.textContent = mobileUrl;
    urlBox.classList.remove("hidden");
    statusEl.textContent = "Scan QR Code dengan kamera HP Android Anda:";
    qrImg.src = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&margin=6&data=${encodeURIComponent(mobileUrl)}`;
    qrImg.onload = () => qrImg.classList.remove("hidden");
    qrImg.onerror = () => qrImg.classList.add("hidden");
  } catch (err) {
    statusEl.innerHTML = "Jalankan aplikasi lewat <strong>start_app.bat</strong> di laptop agar HP Android dapat terhubung langsung melalui WiFi lokal.";
  }
});

document.getElementById("btn-copy-mobile-url")?.addEventListener("click", () => {
  const url = document.getElementById("mobile-url-text")?.textContent;
  if (url) copyText(url, "Alamat akses HP berhasil disalin!");
});

// =============================================================================
// 5. PEMUATAN & PENYIMPANAN PACK SOAL
// =============================================================================
async function loadQuestionPacks() {
  let loaded = [];
  let serverBackend = null;
  let serverPackIds = new Set();

  if (window.BUNDLED_PACKS && Array.isArray(window.BUNDLED_PACKS)) {
    loaded = JSON.parse(JSON.stringify(window.BUNDLED_PACKS));
  }

  if (IS_HTTP_SERVER) {
    try {
      const res = await fetch(`/api/packs?t=${Date.now()}`, { cache: "no-store" });
      if (res.ok) {
        serverBackend = res.headers.get("X-Storage-Backend") || "local-server";
        const data = await res.json();
        if (Array.isArray(data)) {
          if (serverBackend === "vercel-blob") {
            // Merge cloud packs on top of bundled CDN packs so every device sees all imported/edited packs
            data.forEach((cp) => {
              const id = cp.pack_info?.id;
              if (id) serverPackIds.add(id);
              const idx = loaded.findIndex((p) => p.pack_info?.id === id);
              if (idx >= 0) loaded[idx] = cp;
              else loaded.unshift(cp);
            });
          } else if (data.length > 0) {
            // Local Python server (start_app.py) returns the full disk library
            loaded = data;
            data.forEach((p) => {
              if (p.pack_info?.id) serverPackIds.add(p.pack_info.id);
            });
          }
        }
      } else {
        const errData = await res.json().catch(() => ({}));
        console.warn("[Cloud Sync] /api/packs gagal:", res.status, errData?.error || errData?.message || "");
      }
    } catch (err) {
      console.warn("[Cloud Sync] Tidak dapat menghubungi /api/packs:", err?.message || err);
    }
  }

  try {
    const customSaved = safeStorage.getItem("ukmppd_custom_packs");
    if (customSaved) {
      const customPacks = JSON.parse(customSaved);
      if (Array.isArray(customPacks)) {
        customPacks.forEach((cp) => {
          const id = cp.pack_info?.id;
          // Server/cloud version always takes priority over local cache
          if (id && serverPackIds.has(id)) return;
          const idx = loaded.findIndex((p) => p.pack_info?.id === id);
          if (idx >= 0) loaded[idx] = cp;
          else loaded.unshift(cp);
        });
      }
    }
  } catch (e) {}

  try {
    const hiddenRaw = safeStorage.getItem("ukmppd_hidden_packs");
    const hiddenIds = hiddenRaw ? JSON.parse(hiddenRaw) : [];
    if (Array.isArray(hiddenIds) && hiddenIds.length > 0) {
      const hiddenSet = new Set(hiddenIds);
      loaded = loaded.filter((p) => !hiddenSet.has(p.pack_info?.id) || serverPackIds.has(p.pack_info?.id));
    }
  } catch (e) {}

  appState.packs = loaded;
  appState.storageBackend = serverBackend;
  loadFoldersFromLocal();
  renderDashboard();
  checkSavedSessionBanner();
  syncFoldersFromServer();
}

function getHiddenPackIds() {
  try {
    const raw = safeStorage.getItem("ukmppd_hidden_packs");
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch (e) {
    return [];
  }
}

function setHiddenPackIds(list) {
  try {
    safeStorage.setItem("ukmppd_hidden_packs", JSON.stringify(Array.from(new Set(list))));
  } catch (e) {}
}

function removeCustomPackFromStorage(packId) {
  if (!packId) return;
  try {
    const customSaved = safeStorage.getItem("ukmppd_custom_packs");
    if (!customSaved) return;
    let list = JSON.parse(customSaved);
    if (Array.isArray(list)) {
      list = list.filter((p) => p.pack_info?.id !== packId);
      safeStorage.setItem("ukmppd_custom_packs", JSON.stringify(list));
    }
  } catch (e) {}
}

async function deletePackFromServerAndStorage(pack) {
  if (!pack || !pack.pack_info) {
    return { deletedFromServer: false, error: "INVALID_PACK" };
  }
  const targetId = pack.pack_info.id;
  const filename = pack.pack_info._filename || `${(targetId || pack.pack_info.judul || "pack").toLowerCase().replace(/\.json$/i, "").replace(/[^a-z0-9_-]/g, "_")}.json`;
  const isBundledPack = Array.isArray(window.BUNDLED_PACKS) && window.BUNDLED_PACKS.some((p) => p.pack_info?.id === targetId);

  appState.packs = appState.packs.filter((p) => p.pack_info?.id !== targetId);
  removeCustomPackFromStorage(targetId);

  // Bersihkan ID paket yang dihapus dari seluruh folder
  if (targetId && Array.isArray(appState.folders)) {
    let foldersChanged = false;
    appState.folders.forEach((f) => {
      if (Array.isArray(f.packIds) && f.packIds.includes(targetId)) {
        f.packIds = f.packIds.filter((pid) => pid !== targetId);
        f.updatedAt = Date.now();
        foldersChanged = true;
      }
    });
    if (foldersChanged) saveFoldersToStorageAndServer();
  }

  let serverRes = { deletedFromServer: false, storage: null, error: null, message: "" };

  if (IS_HTTP_SERVER) {
    try {
      const res = await fetch("/api/delete-pack", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: targetId, filename })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        serverRes = {
          deletedFromServer: Boolean(data.deleted),
          storage: data.storage || "local-server",
          error: null,
          message: data.message || ""
        };
      } else {
        serverRes.error = data.error || `HTTP_${res.status}`;
        serverRes.message = data.message || "";
      }
    } catch (e) {
      serverRes.error = "NETWORK_ERROR";
      serverRes.message = e?.message || "";
    }
  }

  // Jika paket bawaan (bundled) dihapus pada mode cloud/statis, sembunyikan di localStorage agar tetap hilang setelah refresh
  if (isBundledPack && !serverRes.deletedFromServer && targetId) {
    const hidden = getHiddenPackIds();
    hidden.push(targetId);
    setHiddenPackIds(hidden);
    serverRes.hiddenLocally = true;
  }

  return serverRes;
}

function saveCustomPackToStorage(newPack) {
  try {
    const customSaved = safeStorage.getItem("ukmppd_custom_packs");
    let list = customSaved ? JSON.parse(customSaved) : [];
    list = list.filter((p) => p.pack_info?.id !== newPack.pack_info?.id);
    list.unshift(newPack);
    safeStorage.setItem("ukmppd_custom_packs", JSON.stringify(list));
  } catch (e) {}
}

async function savePackToServerAndStorage(pack) {
  if (!pack || !pack.pack_info) {
    return { savedToServer: false, error: "INVALID_PACK" };
  }
  const targetId = pack.pack_info.id;
  const existingIdx = appState.packs.findIndex((p) => p.pack_info?.id === targetId);
  if (existingIdx >= 0) appState.packs[existingIdx] = pack;
  else appState.packs.unshift(pack);

  saveCustomPackToStorage(pack);

  // Jika paket ini sebelumnya pernah disembunyikan, tampilkan kembali saat disimpan/diimpor ulang
  if (targetId) {
    const hidden = getHiddenPackIds();
    if (hidden.includes(targetId)) {
      setHiddenPackIds(hidden.filter((id) => id !== targetId));
    }
  }

  if (!IS_HTTP_SERVER) {
    return { savedToServer: false, error: "OFFLINE_MODE" };
  }

  try {
    const safeName = (pack.pack_info._filename || pack.pack_info.id || pack.pack_info.judul || "pack")
      .toLowerCase()
      .replace(/\.json$/i, "")
      .replace(/[^a-z0-9_-]/g, "_");
    const filename = `${safeName}.json`;
    const res = await fetch("/api/save-pack", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pack, filename })
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.success) {
      pack.pack_info._filename = data.filename || filename;
      pack.pack_info._cloud = data.storage === "vercel-blob";
      return {
        savedToServer: true,
        storage: data.storage || "local-server",
        filename: data.filename || filename,
        message: data.message
      };
    }
    return {
      savedToServer: false,
      error: data.error || `HTTP_${res.status}`,
      message: data.message
    };
  } catch (e) {
    return { savedToServer: false, error: "NETWORK_ERROR", message: e?.message };
  }
}

async function uploadImageToServer(filename, dataUrl) {
  if (!IS_HTTP_SERVER) return dataUrl;
  try {
    const res = await fetch("/api/upload-image", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ filename, data_url: dataUrl })
    });
    if (res.ok) {
      const data = await res.json();
      if (data.path) return data.path;
    }
  } catch (err) {}
  return dataUrl;
}

// =============================================================================
// 6. AUTO-SAVE & RESUME SESI UJIAN
// =============================================================================
function persistActiveSession() {
  if (!appState.activePack) return;
  try {
    const snapshot = {
      packId: appState.activePack.pack_info?.id,
      packTitle: appState.activePack.pack_info?.judul || "Latihan UKMPPD",
      totalQuestions: appState.activePack.soal?.length || 0,
      examMode: appState.examMode,
      durationMode: appState.durationMode,
      shuffleEnabled: appState.shuffleEnabled,
      shufflePlan: appState.activeShufflePlan,
      currentQuestionIdx: appState.currentQuestionIdx,
      answers: appState.answers,
      flags: appState.flags,
      eliminated: appState.eliminated,
      totalSeconds: appState.totalSeconds,
      remainingSeconds: appState.remainingSeconds,
      elapsedSeconds: appState.elapsedSeconds,
      savedAt: Date.now()
    };
    safeStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(snapshot));
  } catch (e) {}
}

function clearSavedSession() {
  try {
    safeStorage.removeItem(SESSION_STORAGE_KEY);
  } catch (e) {}
  document.getElementById("resume-session-banner")?.classList.add("hidden");
}

function checkSavedSessionBanner() {
  const banner = document.getElementById("resume-session-banner");
  const desc = document.getElementById("resume-session-desc");
  if (!banner || !desc) return;

  try {
    const raw = safeStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) {
      banner.classList.add("hidden");
      return;
    }
    const snap = JSON.parse(raw);
    const matchingPack = appState.packs.find((p) => p.pack_info?.id === snap.packId);
    if (!matchingPack) {
      banner.classList.add("hidden");
      return;
    }
    const ansCount = Object.keys(snap.answers || {}).length;
    const modeLabel = snap.examMode === "study" ? "Mode Belajar" : "Ujian CBT";
    desc.textContent = `${snap.packTitle} • ${ansCount}/${snap.totalQuestions} terjawab (${modeLabel})`;
    banner.classList.remove("hidden");
  } catch (e) {
    banner.classList.add("hidden");
  }
}

document.getElementById("btn-discard-session")?.addEventListener("click", () => {
  clearSavedSession();
  showToast("Sesi tersimpan dihapus.", "info");
});

document.getElementById("btn-resume-saved-session")?.addEventListener("click", () => {
  try {
    const raw = safeStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return;
    const snap = JSON.parse(raw);
    const pack = appState.packs.find((p) => p.pack_info?.id === snap.packId);
    if (!pack) {
      clearSavedSession();
      showToast("Paket soal tidak ditemukan.", "error");
      return;
    }
    startExam(pack, snap);
  } catch (e) {
    clearSavedSession();
  }
});

// =============================================================================
// 7. DASHBOARD: STATS, PILLS, MODE & RENDER KARTU
// =============================================================================
function updateDashboardStats() {
  const totalPacks = appState.packs.length;
  const totalQuestions = appState.packs.reduce((sum, p) => sum + (Array.isArray(p.soal) ? p.soal.length : 0), 0);

  let scoreSum = 0;
  let scoreCount = 0;
  appState.packs.forEach((p, idx) => {
    const id = p.pack_info?.id || `pack-${idx}`;
    const raw = safeStorage.getItem(`ukmppd_result_${id}`);
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (!isNaN(Number(parsed.score))) {
          scoreSum += Number(parsed.score);
          scoreCount++;
        }
      } catch (e) {}
    }
  });

  document.getElementById("stat-total-packs").textContent = String(totalPacks);
  document.getElementById("stat-total-questions").textContent = String(totalQuestions);
  document.getElementById("stat-avg-score").textContent = scoreCount > 0 ? `${(scoreSum / scoreCount).toFixed(1)}%` : "-";
}

function getPackSumber(pack) {
  if (pack?.pack_info?.sumber) return pack.pack_info.sumber;
  const title = (pack?.pack_info?.judul || "").toLowerCase();
  const known = [
    ["medsense", "Medsense"],
    ["mediko", "Mediko"],
    ["ingenio", "Ingenio"],
    ["atria", "Atria"],
    ["optima", "Optima"],
    ["fdi", "FDI"],
    ["sejawat", "Sejawat"],
    ["padi", "PADI"],
    ["ukdi corner", "UKDI Corner"],
    ["vosmed", "VOSMED"],
    ["lectus", "Lectus"]
  ];
  for (const [kw, label] of known) {
    if (title.includes(kw)) return label;
  }
  return "Umum";
}

function renderSourcePills() {
  const container = document.getElementById("source-pills-container");
  if (!container) return;

  const counts = {};
  appState.packs.forEach((p) => {
    const s = getPackSumber(p);
    counts[s] = (counts[s] || 0) + 1;
  });

  const sources = Object.keys(counts).sort((a, b) => counts[b] - counts[a]);
  const active = appState.filterSumber || "ALL";

  container.innerHTML = "";
  const makePill = (val, label, cnt) => {
    const btn = document.createElement("button");
    btn.type = "button";
    const isAct = active === val;
    btn.className = isAct
      ? "shrink-0 px-3 py-1 rounded-full text-xs font-bold bg-teal-600 text-white cursor-pointer transition"
      : "shrink-0 px-3 py-1 rounded-full text-xs font-semibold bg-teal-50/70 dark:bg-slate-800 text-teal-800 dark:text-teal-300 border border-teal-200/60 dark:border-slate-700 hover:bg-teal-100 dark:hover:bg-slate-700 cursor-pointer transition";
    btn.textContent = `${label} (${cnt})`;
    btn.addEventListener("click", () => {
      appState.filterSumber = val;
      renderDashboard();
    });
    return btn;
  };

  container.appendChild(makePill("ALL", "Semua Sumber", appState.packs.length));
  sources.forEach((s) => container.appendChild(makePill(s, s, counts[s])));
}

function renderDashboard() {
  updateDashboardStats();
  renderFoldersSection();
  renderGroupPills();
  renderActiveFolderBanner();
  renderSourcePills();

  const filterTipe = appState.filterTipe || "ALL";
  const filterSumber = appState.filterSumber || "ALL";
  const activeFolder = appState.activeFolderId
    ? appState.folders.find((f) => f.id === appState.activeFolderId) || null
    : null;
  if (appState.activeFolderId && !activeFolder) {
    appState.activeFolderId = null;
  }
  const activeFolderSet = activeFolder ? new Set(activeFolder.packIds || []) : null;

  const searchKeyword = (document.getElementById("dashboard-search-input")?.value || "").toLowerCase().trim();
  const container = document.getElementById("pack-cards-container");
  if (!container) return;

  container.innerHTML = "";

  const filtered = appState.packs.filter((pack, idx) => {
    const info = pack.pack_info || {};
    const packId = info.id || `pack-${idx}`;
    const tipe = info.tipe || "CBT";
    const sumber = getPackSumber(pack);
    const judul = (info.judul || "").toLowerCase();
    const deskripsi = (info.deskripsi || "").toLowerCase();
    const hasTopic = Array.isArray(pack.soal) && pack.soal.some((q) => (q.bidang || "").toLowerCase().includes(searchKeyword));

    const matchesFolder = !activeFolderSet || activeFolderSet.has(packId);
    const matchesTipe = filterTipe === "ALL" || tipe === filterTipe;
    const matchesSumber = filterSumber === "ALL" || sumber === filterSumber;
    const matchesSearch = !searchKeyword || judul.includes(searchKeyword) || deskripsi.includes(searchKeyword) || sumber.toLowerCase().includes(searchKeyword) || hasTopic;
    return matchesFolder && matchesTipe && matchesSumber && matchesSearch;
  });

  if (filtered.length === 0) {
    container.innerHTML = activeFolder && (!activeFolder.packIds || activeFolder.packIds.length === 0)
      ? `
      <div class="col-span-full bg-white dark:bg-slate-900 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center space-y-3">
        <p class="text-sm font-bold text-slate-700 dark:text-slate-200">Group "${escapeHtml(activeFolder.name)}" masih kosong.</p>
        <p class="text-xs text-slate-500 dark:text-slate-400">Klik tombol di bawah untuk memilih dan memasukkan paket soal yang sudah ada.</p>
        <button type="button" id="btn-empty-folder-add-packs" class="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold px-4 py-2 transition cursor-pointer shadow-2xs">
          + Tambah Paket ke Group
        </button>
      </div>
    `
      : `
      <div class="col-span-full bg-white dark:bg-slate-900 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center">
        <p class="text-sm font-bold text-slate-700 dark:text-slate-200">Tidak ada paket soal yang cocok.</p>
        <p class="text-xs text-slate-500 dark:text-slate-400 mt-1">Ubah filter pencarian atau klik "+ Impor" untuk menambah paket baru.</p>
      </div>
    `;
    document.getElementById("btn-empty-folder-add-packs")?.addEventListener("click", () => {
      openFolderPickerModal(activeFolder.id);
    });
    return;
  }

  filtered.forEach((pack, index) => {
    const info = pack.pack_info || {};
    const packId = info.id || `pack-${index}`;
    const jmlSoal = Array.isArray(pack.soal) ? pack.soal.length : 0;
    const secPerSoal = appState.durationMode > 0 ? appState.durationMode : (info.durasi_per_soal_detik || 60);
    const totalMenit = Math.max(1, Math.round((jmlSoal * secPerSoal) / 60));

    const histRaw = safeStorage.getItem(`ukmppd_result_${packId}`);
    const hist = histRaw ? JSON.parse(histRaw) : null;

    const categories = Array.isArray(pack.soal) ? [...new Set(pack.soal.map((q) => q.bidang).filter(Boolean))] : [];
    const catChips = categories.slice(0, 2).map((c) =>
      `<span class="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[11px] font-medium px-2 py-0.5 rounded-md truncate max-w-[140px]">${c}</span>`
    ).join("") + (categories.length > 2 ? `<span class="text-[11px] text-slate-400 font-medium">+${categories.length - 2}</span>` : "");

    let tipeClass = "text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/70";
    if (info.tipe === "Stase") tipeClass = "text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/70";
    else if (info.tipe === "Custom") tipeClass = "text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/70";
    else if (info.tipe === "Batch") tipeClass = "text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/70";

    const card = document.createElement("article");
    card.className = "bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-2xs hover:border-teal-500/70 dark:hover:border-teal-500/70 hover:shadow-md transition flex flex-col justify-between group";

    const sumberLabel = getPackSumber(pack);
    card.innerHTML = `
      <div>
        <div class="flex items-center justify-between gap-2 mb-2.5">
          <div class="flex items-center gap-1.5 flex-wrap">
            <span class="text-[11px] font-bold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 px-2 py-0.5 rounded-full">${sumberLabel}</span>
            <span class="text-[11px] font-bold ${tipeClass} px-2 py-0.5 rounded-full">${info.tipe || "CBT"}</span>
          </div>
          <span class="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
            ${jmlSoal} Soal &bull; ${appState.durationMode === 0 ? "Santai" : `${totalMenit} mnt`}
          </span>
        </div>

        <h3 class="text-base font-bold text-slate-900 dark:text-white leading-snug group-hover:text-teal-600 dark:group-hover:text-teal-400 transition">
          ${info.judul || "Paket Latihan UKMPPD"}
        </h3>

        <p class="text-xs text-slate-500 dark:text-slate-400 mt-1.5 line-clamp-2 leading-relaxed">
          ${info.deskripsi || "Latihan soal kasus klinis UKMPPD dengan pembahasan."}
        </p>

        <div class="mt-3.5 flex flex-wrap items-center gap-1.5">${catChips}</div>

        ${
          hist
            ? `<div class="mt-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 px-3 py-2 text-xs flex items-center justify-between">
                <span class="text-slate-500 dark:text-slate-400">Skor terakhir</span>
                <span class="font-bold ${Number(hist.score) >= 66 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'} tabular-nums">
                  ${hist.score}% <span class="text-[10px] font-normal text-slate-400">(${hist.date})</span>
                </span>
              </div>`
            : ""
        }
      </div>

      <div class="mt-4 pt-3.5 border-t border-slate-100 dark:border-slate-800 flex items-center gap-1.5">
        <button type="button" data-start-pack="${packId}" class="flex-1 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs sm:text-sm font-semibold py-2.5 transition cursor-pointer shadow-2xs">
          ${appState.examMode === "study" ? "Mulai Belajar" : "Mulai Ujian"} &rarr;
        </button>
        ${
          activeFolder
            ? `<button type="button" data-remove-from-folder="${packId}" class="rounded-xl border border-rose-200 dark:border-rose-800/70 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/60 text-rose-600 dark:text-rose-400 p-2.5 transition cursor-pointer" title="Keluarkan dari group ${escapeHtml(activeFolder.name)}">
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
              </button>`
            : `<button type="button" data-assign-folder="${packId}" class="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 p-2.5 transition cursor-pointer" title="Simpan ke group">
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2V7z"/></svg>
              </button>`
        }
        <button type="button" data-edit-pack="${packId}" class="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 text-xs font-semibold px-3 py-2.5 transition cursor-pointer" title="Edit paket & soal">
          Kelola
        </button>
      </div>
    `;

    card.querySelector(`[data-start-pack="${packId}"]`)?.addEventListener("click", () => startExam(pack));
    card.querySelector(`[data-edit-pack="${packId}"]`)?.addEventListener("click", () => openEditPackModal(pack));
    card.querySelector(`[data-assign-folder="${packId}"]`)?.addEventListener("click", () => openPackToFolderModal(packId));
    card.querySelector(`[data-remove-from-folder="${packId}"]`)?.addEventListener("click", () => removePackFromFolder(activeFolder.id, packId));
    container.appendChild(card);
  });
}

// =============================================================================
// 7B. SISTEM FOLDERING KOLEKSI PAKET SOAL (SYNC CLOUD / LOKAL)
// =============================================================================
const FOLDERS_STORAGE_KEY = "ukmppd_folders_v1";

const FOLDER_COLORS = {
  teal:    { label: "Teal",    swatch: "bg-teal-500",    iconBg: "bg-teal-50 dark:bg-teal-950/70 text-teal-600 dark:text-teal-400",    activeBorder: "border-teal-500 ring-2 ring-teal-500/25 bg-teal-50/40 dark:bg-teal-950/30" },
  blue:    { label: "Biru",    swatch: "bg-blue-500",    iconBg: "bg-blue-50 dark:bg-blue-950/70 text-blue-600 dark:text-blue-400",    activeBorder: "border-blue-500 ring-2 ring-blue-500/25 bg-blue-50/40 dark:bg-blue-950/30" },
  indigo:  { label: "Indigo",  swatch: "bg-indigo-500",  iconBg: "bg-indigo-50 dark:bg-indigo-950/70 text-indigo-600 dark:text-indigo-400", activeBorder: "border-indigo-500 ring-2 ring-indigo-500/25 bg-indigo-50/40 dark:bg-indigo-950/30" },
  purple:  { label: "Ungu",    swatch: "bg-purple-500",  iconBg: "bg-purple-50 dark:bg-purple-950/70 text-purple-600 dark:text-purple-400", activeBorder: "border-purple-500 ring-2 ring-purple-500/25 bg-purple-50/40 dark:bg-purple-950/30" },
  rose:    { label: "Rose",    swatch: "bg-rose-500",    iconBg: "bg-rose-50 dark:bg-rose-950/70 text-rose-600 dark:text-rose-400",    activeBorder: "border-rose-500 ring-2 ring-rose-500/25 bg-rose-50/40 dark:bg-rose-950/30" },
  amber:   { label: "Amber",   swatch: "bg-amber-500",   iconBg: "bg-amber-50 dark:bg-amber-950/70 text-amber-600 dark:text-amber-400",  activeBorder: "border-amber-500 ring-2 ring-amber-500/25 bg-amber-50/40 dark:bg-amber-950/30" },
  emerald: { label: "Hijau",   swatch: "bg-emerald-500", iconBg: "bg-emerald-50 dark:bg-emerald-950/70 text-emerald-600 dark:text-emerald-400", activeBorder: "border-emerald-500 ring-2 ring-emerald-500/25 bg-emerald-50/40 dark:bg-emerald-950/30" },
  slate:   { label: "Slate",   swatch: "bg-slate-500",   iconBg: "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300",     activeBorder: "border-slate-500 ring-2 ring-slate-500/25 bg-slate-100/60 dark:bg-slate-800/60" }
};

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getFolderColorMeta(colorKey) {
  return FOLDER_COLORS[colorKey] || FOLDER_COLORS.teal;
}

function loadFoldersFromLocal() {
  try {
    const raw = safeStorage.getItem(FOLDERS_STORAGE_KEY);
    if (!raw) {
      appState.folders = [];
      return;
    }
    const parsed = JSON.parse(raw);
    appState.folders = Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    appState.folders = [];
  }
}

async function syncFoldersFromServer() {
  if (!IS_HTTP_SERVER) {
    appState.foldersSyncState = "offline";
    updateFoldersSyncBadge();
    return;
  }
  try {
    const res = await fetch(`/api/folders?t=${Date.now()}`, { cache: "no-store" });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      appState.foldersSyncState = errData?.error === "BLOB_NOT_CONFIGURED" ? "local" : "error";
      console.warn("[Folders Sync] Gagal memuat /api/folders:", res.status, errData?.error || errData?.message || "");
      updateFoldersSyncBadge();
      return;
    }
    const remote = await res.json();
    if (Array.isArray(remote)) {
      appState.foldersSyncState = res.headers.get("X-Storage-Backend") === "vercel-blob" ? "cloud" : "server";
      if (remote.length === 0 && appState.folders.length > 0 && !appState._foldersSyncedOnce) {
        // Jangan timpa group lokal yang belum sempat tersinkronisasi saat server masih kosong
        appState._foldersSyncedOnce = true;
        await saveFoldersToStorageAndServer();
        renderDashboard();
      } else {
        appState._foldersSyncedOnce = true;
        appState.folders = remote;
        try { safeStorage.setItem(FOLDERS_STORAGE_KEY, JSON.stringify(remote)); } catch (e) {}
        renderDashboard();
      }
    }
  } catch (e) {
    appState.foldersSyncState = "local";
    console.warn("[Folders Sync] Tidak dapat menghubungi /api/folders:", e?.message || e);
    updateFoldersSyncBadge();
  }
}

function updateFoldersSyncBadge() {
  const el = document.getElementById("folders-sync-badge");
  if (!el) return;
  const st = appState.foldersSyncState;
  if (st === "cloud") {
    el.className = "inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-800/60";
    el.textContent = "Cloud • Semua User";
    el.title = "Folder tersinkronisasi untuk semua pengguna web";
  } else if (st === "server") {
    el.className = "inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border border-teal-200/70 dark:border-teal-800/60";
    el.textContent = "Server Lokal";
    el.title = "Folder tersimpan di data/folders.json";
  } else {
    el.className = "inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border border-amber-200/70 dark:border-amber-800/60";
    el.textContent = "Lokal";
    el.title = "Folder tersimpan di perangkat ini saja. Hubungkan Vercel Blob agar tersinkronisasi ke semua user.";
  }
}

async function saveFoldersToStorageAndServer() {
  try {
    safeStorage.setItem(FOLDERS_STORAGE_KEY, JSON.stringify(appState.folders));
  } catch (e) {}
  if (!IS_HTTP_SERVER) {
    appState.foldersSyncState = "offline";
    updateFoldersSyncBadge();
    return { savedToServer: false, error: "OFFLINE_MODE" };
  }
  try {
    const res = await fetch("/api/folders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ folders: appState.folders })
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.success) {
      appState.foldersSyncState = data.storage === "vercel-blob" ? "cloud" : "server";
      updateFoldersSyncBadge();
      return { savedToServer: true, storage: data.storage || "local-server" };
    }
    appState.foldersSyncState = "local";
    updateFoldersSyncBadge();
    console.warn("[Folders Sync] Gagal menyimpan /api/folders:", res.status, data?.error || data?.message || "");
    return { savedToServer: false, error: data.error || `HTTP_${res.status}`, message: data.message || "" };
  } catch (e) {
    appState.foldersSyncState = "local";
    updateFoldersSyncBadge();
    return { savedToServer: false, error: "NETWORK_ERROR", message: e?.message || "" };
  }
}

function showFolderSyncToast(baseMessage, syncRes) {
  if (syncRes?.savedToServer) {
    const suffix = syncRes.storage === "vercel-blob" ? " (tersimpan untuk semua user)" : " (tersimpan di server)";
    showToast(`${baseMessage}${suffix}`, "success");
  } else if (syncRes?.error === "BLOB_NOT_CONFIGURED") {
    showToast(`${baseMessage} — masih lokal. Hubungkan Vercel Blob & Redeploy agar tampil di semua user.`, "error");
  } else if (syncRes?.error && syncRes.error !== "OFFLINE_MODE") {
    showToast(`${baseMessage} — gagal sync cloud (${syncRes.message || syncRes.error}).`, "error");
  } else {
    showToast(baseMessage, "success");
  }
}

function getFolderStats(folder) {
  const idSet = new Set(folder?.packIds || []);
  let packCount = 0;
  let questionCount = 0;
  appState.packs.forEach((p, idx) => {
    const pid = p.pack_info?.id || `pack-${idx}`;
    if (idSet.has(pid)) {
      packCount++;
      questionCount += Array.isArray(p.soal) ? p.soal.length : 0;
    }
  });
  return { packCount, questionCount };
}

const BUILTIN_GROUPS = [
  { val: "ALL", label: "Semua" },
  { val: "UKMPPD", label: "UKMPPD" },
  { val: "UKNPDPD", label: "UKNPDPD" },
  { val: "AKTAPRO", label: "AKTAPRO" },
  { val: "UKDI", label: "UKDI" },
  { val: "CBT", label: "Try Out CBT" },
  { val: "Stase", label: "Stase" },
  { val: "Batch", label: "Batch" },
  { val: "Custom", label: "Impor / Custom" }
];

function renderGroupPills() {
  const container = document.getElementById("filter-pills-container");
  if (!container) return;

  container.innerHTML = "";
  const activeFolderId = appState.activeFolderId;
  const activeTipe = appState.filterTipe || "ALL";

  // Label "Group:" di awal baris filter gabungan
  const label = document.createElement("span");
  label.className = "shrink-0 inline-flex items-center gap-1 text-[11px] font-bold text-slate-400 dark:text-slate-500 pr-0.5";
  label.textContent = "Group:";
  container.appendChild(label);

  // Built-in exam type pills (sekarang disebut Group)
  BUILTIN_GROUPS.forEach((g) => {
    const isAct = !activeFolderId && activeTipe === g.val;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = isAct
      ? "shrink-0 px-3 py-1 rounded-full text-xs font-bold bg-slate-900 dark:bg-teal-600 text-white cursor-pointer transition"
      : "shrink-0 px-3 py-1 rounded-full text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer transition";
    btn.textContent = g.label;
    btn.addEventListener("click", () => {
      appState.activeFolderId = null;
      appState.filterTipe = g.val;
      renderDashboard();
    });
    container.appendChild(btn);
  });

  // Custom user-created Group pills digabung langsung di baris yang sama
  if (Array.isArray(appState.folders) && appState.folders.length > 0) {
    const divider = document.createElement("span");
    divider.className = "shrink-0 w-px h-4 bg-slate-200 dark:bg-slate-700 mx-0.5";
    container.appendChild(divider);

    appState.folders.forEach((folder) => {
      const meta = getFolderColorMeta(folder.color);
      const { packCount } = getFolderStats(folder);
      const isAct = activeFolderId === folder.id;

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = isAct
        ? `shrink-0 inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold ${meta.swatch} text-white shadow-xs cursor-pointer transition`
        : "shrink-0 inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-700/70 cursor-pointer transition";

      const dotColor = isAct ? "bg-white/90" : meta.swatch;
      btn.innerHTML = `<span class="w-2 h-2 rounded-full ${dotColor} shrink-0"></span><span class="max-w-[160px] truncate">${escapeHtml(folder.name)}</span><span class="${isAct ? "text-white/85" : "text-slate-400"} tabular-nums">(${packCount})</span>`;

      btn.addEventListener("click", () => {
        if (isAct) {
          appState.activeFolderId = null;
        } else {
          appState.activeFolderId = folder.id;
          appState.filterTipe = "ALL";
        }
        renderDashboard();
      });
      container.appendChild(btn);
    });
  }
}

function renderFoldersSection() {
  const grid = document.getElementById("folders-grid-container");
  const badge = document.getElementById("folders-count-badge");
  const showAllBtn = document.getElementById("btn-folder-show-all");
  if (!grid) return;

  if (badge) badge.textContent = String(appState.folders.length);
  const menuCount = document.getElementById("menu-folders-count");
  if (menuCount) menuCount.textContent = String(appState.folders.length);
  if (showAllBtn) showAllBtn.classList.toggle("hidden", !appState.activeFolderId);
  updateFoldersSyncBadge();

  grid.innerHTML = "";

  if (appState.folders.length === 0) {
    grid.innerHTML = `
      <div class="col-span-full rounded-xl border border-dashed border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-800/30 px-4 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div class="text-xs text-slate-500 dark:text-slate-400">
          Belum ada group kustom. Buat group untuk mengelompokkan paket soal favoritmu (misal: <strong>Try Out Mei</strong>, <strong>Bedah &amp; Kardio</strong>, <strong>Wajib Diulang</strong>).
        </div>
        <button type="button" id="btn-empty-create-folder" class="shrink-0 self-start sm:self-auto rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold px-3 py-1.5 transition cursor-pointer">
          + Buat Group Pertama
        </button>
      </div>
    `;
    document.getElementById("btn-empty-create-folder")?.addEventListener("click", () => openFolderFormModal(null));
    return;
  }

  appState.folders.forEach((folder) => {
    const meta = getFolderColorMeta(folder.color);
    const { packCount, questionCount } = getFolderStats(folder);
    const isActive = appState.activeFolderId === folder.id;

    const card = document.createElement("div");
    card.className = `group relative rounded-xl border p-3 transition cursor-pointer flex items-center gap-3 ${
      isActive
        ? meta.activeBorder
        : "border-slate-200/90 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 hover:bg-white dark:hover:bg-slate-800 hover:border-slate-300 dark:hover:border-slate-700 hover:shadow-xs"
    }`;

    card.innerHTML = `
      <div class="w-10 h-10 rounded-xl ${meta.iconBg} flex items-center justify-center shrink-0">
        <svg class="w-5 h-5" fill="currentColor" viewBox="0 0 24 24"><path d="M10 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2h-8l-2-2z"/></svg>
      </div>
      <div class="min-w-0 flex-1">
        <div class="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">${escapeHtml(folder.name)}</div>
        <div class="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">${packCount} paket &bull; ${questionCount} soal</div>
      </div>
      <div class="flex items-center gap-0.5 opacity-90 sm:opacity-0 sm:group-hover:opacity-100 transition shrink-0">
        <button type="button" data-f-add="${folder.id}" class="p-1.5 rounded-lg hover:bg-teal-100 dark:hover:bg-teal-900/50 text-slate-500 hover:text-teal-700 dark:text-slate-400 dark:hover:text-teal-300 cursor-pointer" title="Tambah paket soal">
          <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M12 4v16m8-8H4"/></svg>
        </button>
        <button type="button" data-f-rename="${folder.id}" class="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white cursor-pointer" title="Ganti nama folder">
          <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15.232 5.232l3.536 3.536M9 11l6-6 3 3-6 6H9v-3z"/></svg>
        </button>
        <button type="button" data-f-delete="${folder.id}" class="p-1.5 rounded-lg hover:bg-rose-100 dark:hover:bg-rose-900/50 text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 cursor-pointer" title="Hapus folder">
          <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6M9 7h6m-7 0V5a1 1 0 011-1h4a1 1 0 011 1v2"/></svg>
        </button>
      </div>
    `;

    card.addEventListener("click", (e) => {
      if (e.target.closest("button")) return;
      appState.activeFolderId = isActive ? null : folder.id;
      closeModal("modal-folders-manager");
      renderDashboard();
    });
    card.querySelector(`[data-f-add="${folder.id}"]`)?.addEventListener("click", (e) => {
      e.stopPropagation();
      openFolderPickerModal(folder.id);
    });
    card.querySelector(`[data-f-rename="${folder.id}"]`)?.addEventListener("click", (e) => {
      e.stopPropagation();
      openFolderFormModal(folder.id);
    });
    card.querySelector(`[data-f-delete="${folder.id}"]`)?.addEventListener("click", (e) => {
      e.stopPropagation();
      deleteFolder(folder.id);
    });

    grid.appendChild(card);
  });
}

function renderActiveFolderBanner() {
  const banner = document.getElementById("active-folder-banner");
  if (!banner) return;

  const folder = appState.activeFolderId
    ? appState.folders.find((f) => f.id === appState.activeFolderId)
    : null;

  if (!folder) {
    banner.classList.add("hidden");
    return;
  }

  const meta = getFolderColorMeta(folder.color);
  const { packCount, questionCount } = getFolderStats(folder);

  const iconBox = document.getElementById("active-folder-icon-box");
  if (iconBox) {
    iconBox.className = `w-10 h-10 rounded-xl ${meta.iconBg} flex items-center justify-center shrink-0`;
    iconBox.innerHTML = `<svg class="w-5 h-5" fill="currentColor" viewBox="0 0 24 24"><path d="M10 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2h-8l-2-2z"/></svg>`;
  }
  const titleEl = document.getElementById("active-folder-title");
  if (titleEl) titleEl.textContent = folder.name;
  const metaEl = document.getElementById("active-folder-meta");
  if (metaEl) metaEl.textContent = `${packCount} paket • ${questionCount} soal`;

  banner.classList.remove("hidden");
}

function renderFolderColorPicker() {
  const wrap = document.getElementById("folder-color-picker");
  if (!wrap) return;
  wrap.innerHTML = "";
  Object.entries(FOLDER_COLORS).forEach(([key, meta]) => {
    const selected = appState.folderFormColor === key;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.title = meta.label;
    btn.className = `w-7 h-7 rounded-full ${meta.swatch} cursor-pointer transition flex items-center justify-center ${
      selected ? "ring-2 ring-offset-2 ring-slate-900 dark:ring-white dark:ring-offset-slate-900 scale-110" : "opacity-80 hover:opacity-100 hover:scale-105"
    }`;
    btn.innerHTML = selected ? `<svg class="w-3.5 h-3.5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7"/></svg>` : "";
    btn.addEventListener("click", () => {
      appState.folderFormColor = key;
      renderFolderColorPicker();
    });
    wrap.appendChild(btn);
  });
}

function openFolderFormModal(folderId = null) {
  appState.editingFolderId = folderId;
  const folder = folderId ? appState.folders.find((f) => f.id === folderId) : null;

  document.getElementById("folder-form-title").textContent = folder ? "Ganti Nama & Warna Folder" : "Buat Folder Baru";
  document.getElementById("btn-save-folder-form").textContent = folder ? "Simpan Perubahan" : "Buat Folder";
  document.getElementById("folder-name-input").value = folder ? folder.name : "";
  document.getElementById("folder-open-picker-wrap").classList.toggle("hidden", Boolean(folder));
  appState.folderFormColor = folder?.color || "teal";

  renderFolderColorPicker();
  openModal("modal-folder-form");
  setTimeout(() => document.getElementById("folder-name-input")?.focus(), 60);
}

async function saveFolderForm() {
  const nameInput = document.getElementById("folder-name-input");
  const name = (nameInput?.value || "").trim();
  if (!name) {
    showToast("Nama folder tidak boleh kosong.", "error");
    nameInput?.focus();
    return;
  }

  if (appState.editingFolderId) {
    const folder = appState.folders.find((f) => f.id === appState.editingFolderId);
    if (folder) {
      folder.name = name;
      folder.color = appState.folderFormColor || "teal";
      folder.updatedAt = Date.now();
    }
    const syncRes = await saveFoldersToStorageAndServer();
    closeModal("modal-folder-form");
    renderDashboard();
    showFolderSyncToast(`Folder diubah menjadi "${name}"`, syncRes);
    return;
  }

  const newFolder = {
    id: `folder-${Date.now()}`,
    name,
    color: appState.folderFormColor || "teal",
    packIds: [],
    createdAt: Date.now(),
    updatedAt: Date.now()
  };
  appState.folders.unshift(newFolder);
  appState.activeFolderId = newFolder.id;
  const syncRes = await saveFoldersToStorageAndServer();
  closeModal("modal-folder-form");
  renderDashboard();
  showFolderSyncToast(`Folder "${name}" berhasil dibuat`, syncRes);

  const openPickerAfter = document.getElementById("folder-open-picker-after-create")?.checked;
  if (openPickerAfter) {
    closeModal("modal-folders-manager");
    openFolderPickerModal(newFolder.id);
  }
}

async function deleteFolder(folderId) {
  const folder = appState.folders.find((f) => f.id === folderId);
  if (!folder) return;
  const { packCount } = getFolderStats(folder);
  const ok = window.confirm(
    `Hapus folder "${folder.name}"?\n\n${packCount} paket soal di dalamnya TIDAK akan ikut terhapus, hanya foldernya saja.`
  );
  if (!ok) return;

  appState.folders = appState.folders.filter((f) => f.id !== folderId);
  if (appState.activeFolderId === folderId) appState.activeFolderId = null;
  const syncRes = await saveFoldersToStorageAndServer();
  renderDashboard();
  showFolderSyncToast(`Folder "${folder.name}" dihapus`, syncRes);
}

async function removePackFromFolder(folderId, packId) {
  const folder = appState.folders.find((f) => f.id === folderId);
  if (!folder) return;
  folder.packIds = (folder.packIds || []).filter((id) => id !== packId);
  folder.updatedAt = Date.now();
  const syncRes = await saveFoldersToStorageAndServer();
  renderDashboard();
  showFolderSyncToast(`Paket dikeluarkan dari "${folder.name}"`, syncRes);
}

function getPackIdByRef(pack) {
  if (pack?.pack_info?.id) return pack.pack_info.id;
  const idx = appState.packs.indexOf(pack);
  return `pack-${idx >= 0 ? idx : 0}`;
}

function getFilteredPickerPacks() {
  const kw = (document.getElementById("folder-picker-search")?.value || "").toLowerCase().trim();
  const srcFilter = document.getElementById("folder-picker-source")?.value || "ALL";
  const tab = appState.folderPickerFilter || "all";

  return appState.packs.filter((p) => {
    const info = p.pack_info || {};
    const pid = getPackIdByRef(p);
    const sumber = getPackSumber(p);
    const isSelected = appState.folderPickerSelectedIds.has(pid);

    if (tab === "selected" && !isSelected) return false;
    if (tab === "unselected" && isSelected) return false;
    if (srcFilter !== "ALL" && sumber !== srcFilter) return false;

    if (!kw) return true;
    const judul = (info.judul || "").toLowerCase();
    const desc = (info.deskripsi || "").toLowerCase();
    const hasTopic = Array.isArray(p.soal) && p.soal.some((q) => (q.bidang || "").toLowerCase().includes(kw));
    return judul.includes(kw) || desc.includes(kw) || sumber.toLowerCase().includes(kw) || hasTopic;
  });
}

function updateFolderPickerCount() {
  const countEl = document.getElementById("folder-picker-count");
  if (countEl) countEl.textContent = `${appState.folderPickerSelectedIds.size} paket dipilih`;
}

function renderFolderPickerList() {
  const listEl = document.getElementById("folder-picker-list");
  if (!listEl) return;

  document.querySelectorAll(".fp-filter-btn").forEach((btn) => {
    const isAct = btn.getAttribute("data-fp-filter") === appState.folderPickerFilter;
    btn.className = isAct
      ? "fp-filter-btn px-2.5 py-1 rounded-full font-semibold bg-slate-900 dark:bg-teal-600 text-white cursor-pointer"
      : "fp-filter-btn px-2.5 py-1 rounded-full font-semibold bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 cursor-pointer";
  });

  const packs = getFilteredPickerPacks();
  listEl.innerHTML = "";

  if (packs.length === 0) {
    listEl.innerHTML = `<div class="text-center py-8 text-xs text-slate-500 dark:text-slate-400">Tidak ada paket soal yang cocok dengan filter ini.</div>`;
    updateFolderPickerCount();
    return;
  }

  packs.forEach((p) => {
    const info = p.pack_info || {};
    const pid = getPackIdByRef(p);
    const sumber = getPackSumber(p);
    const jml = Array.isArray(p.soal) ? p.soal.length : 0;
    const checked = appState.folderPickerSelectedIds.has(pid);

    const row = document.createElement("label");
    row.className = `flex items-center gap-3 p-3 rounded-xl border cursor-pointer transition select-none ${
      checked
        ? "border-teal-500 bg-teal-50/70 dark:bg-teal-950/40"
        : "border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/60"
    }`;
    row.innerHTML = `
      <input type="checkbox" ${checked ? "checked" : ""} class="rounded text-teal-600 focus:ring-teal-500 cursor-pointer shrink-0 w-4 h-4" />
      <div class="min-w-0 flex-1">
        <div class="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">${escapeHtml(info.judul || "Paket Tanpa Judul")}</div>
        <div class="flex items-center gap-1.5 mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
          <span class="font-semibold text-slate-600 dark:text-slate-300">${escapeHtml(sumber)}</span>
          <span>&bull;</span>
          <span>${escapeHtml(info.tipe || "CBT")}</span>
          <span>&bull;</span>
          <span class="tabular-nums">${jml} soal</span>
        </div>
      </div>
      ${checked ? `<span class="text-[10px] font-bold text-teal-700 dark:text-teal-300 bg-teal-100 dark:bg-teal-900/60 px-2 py-0.5 rounded-full shrink-0">Dipilih</span>` : ""}
    `;
    const cb = row.querySelector("input[type='checkbox']");
    cb?.addEventListener("change", () => {
      if (cb.checked) appState.folderPickerSelectedIds.add(pid);
      else appState.folderPickerSelectedIds.delete(pid);
      renderFolderPickerList();
    });
    listEl.appendChild(row);
  });

  updateFolderPickerCount();
}

function openFolderPickerModal(folderId) {
  const folder = appState.folders.find((f) => f.id === folderId);
  if (!folder) return;

  appState.folderPickerFolderId = folderId;
  appState.folderPickerSelectedIds = new Set(folder.packIds || []);
  appState.folderPickerFilter = "all";

  document.getElementById("folder-picker-subtitle").textContent = `Folder: ${folder.name}`;
  document.getElementById("folder-picker-search").value = "";

  const srcSelect = document.getElementById("folder-picker-source");
  if (srcSelect) {
    const sources = [...new Set(appState.packs.map((p) => getPackSumber(p)))].sort();
    srcSelect.innerHTML = `<option value="ALL">Semua Sumber</option>` + sources.map((s) => `<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`).join("");
    srcSelect.value = "ALL";
  }

  renderFolderPickerList();
  openModal("modal-folder-add-packs");
}

async function saveFolderPicker() {
  const folder = appState.folders.find((f) => f.id === appState.folderPickerFolderId);
  if (!folder) return;

  folder.packIds = Array.from(appState.folderPickerSelectedIds);
  folder.updatedAt = Date.now();
  const syncRes = await saveFoldersToStorageAndServer();
  closeModal("modal-folder-add-packs");
  renderDashboard();
  showFolderSyncToast(`Isi folder "${folder.name}" diperbarui (${folder.packIds.length} paket)`, syncRes);
}

function openPackToFolderModal(packId) {
  const pack = appState.packs.find((p, idx) => (p.pack_info?.id || `pack-${idx}`) === packId);
  if (!pack) return;
  appState.ptfPackId = packId;
  document.getElementById("ptf-pack-title").textContent = pack.pack_info?.judul || "Paket Soal";
  document.getElementById("ptf-new-folder-name").value = "";
  renderPackToFolderList();
  openModal("modal-pack-to-folder");
}

function renderPackToFolderList() {
  const listEl = document.getElementById("ptf-folder-list");
  if (!listEl) return;
  const packId = appState.ptfPackId;
  listEl.innerHTML = "";

  if (appState.folders.length === 0) {
    listEl.innerHTML = `<div class="text-center py-6 text-xs text-slate-500 dark:text-slate-400">Belum ada folder. Ketik nama folder baru di bawah untuk langsung membuatnya.</div>`;
    return;
  }

  appState.folders.forEach((folder) => {
    const meta = getFolderColorMeta(folder.color);
    const inFolder = Array.isArray(folder.packIds) && folder.packIds.includes(packId);
    const { packCount } = getFolderStats(folder);

    const row = document.createElement("label");
    row.className = `flex items-center gap-3 p-2.5 rounded-xl border cursor-pointer transition select-none ${
      inFolder
        ? "border-teal-500 bg-teal-50/70 dark:bg-teal-950/40"
        : "border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60"
    }`;
    row.innerHTML = `
      <input type="checkbox" ${inFolder ? "checked" : ""} class="rounded text-teal-600 focus:ring-teal-500 cursor-pointer w-4 h-4 shrink-0" />
      <div class="w-8 h-8 rounded-lg ${meta.iconBg} flex items-center justify-center shrink-0">
        <svg class="w-4 h-4" fill="currentColor" viewBox="0 0 24 24"><path d="M10 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2h-8l-2-2z"/></svg>
      </div>
      <div class="min-w-0 flex-1">
        <div class="text-xs font-bold text-slate-900 dark:text-white truncate">${escapeHtml(folder.name)}</div>
        <div class="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">${packCount} paket</div>
      </div>
    `;
    const cb = row.querySelector("input[type='checkbox']");
    cb?.addEventListener("change", async () => {
      if (!Array.isArray(folder.packIds)) folder.packIds = [];
      if (cb.checked) {
        if (!folder.packIds.includes(packId)) folder.packIds.push(packId);
      } else {
        folder.packIds = folder.packIds.filter((id) => id !== packId);
      }
      folder.updatedAt = Date.now();
      await saveFoldersToStorageAndServer();
      renderPackToFolderList();
      renderDashboard();
    });
    listEl.appendChild(row);
  });
}

// Event bindings untuk Foldering
document.getElementById("btn-open-folders-modal")?.addEventListener("click", () => {
  document.getElementById("header-dropdown-menu")?.classList.add("hidden");
  renderFoldersSection();
  openModal("modal-folders-manager");
});
document.getElementById("btn-create-folder")?.addEventListener("click", () => openFolderFormModal(null));
document.getElementById("btn-folder-show-all")?.addEventListener("click", () => {
  appState.activeFolderId = null;
  closeModal("modal-folders-manager");
  renderDashboard();
});
document.getElementById("btn-exit-folder")?.addEventListener("click", () => {
  appState.activeFolderId = null;
  renderDashboard();
});
document.getElementById("btn-active-folder-add-packs")?.addEventListener("click", () => {
  if (appState.activeFolderId) openFolderPickerModal(appState.activeFolderId);
});
document.getElementById("btn-active-folder-rename")?.addEventListener("click", () => {
  if (appState.activeFolderId) openFolderFormModal(appState.activeFolderId);
});
document.getElementById("btn-active-folder-delete")?.addEventListener("click", () => {
  if (appState.activeFolderId) deleteFolder(appState.activeFolderId);
});
document.getElementById("btn-save-folder-form")?.addEventListener("click", saveFolderForm);
document.getElementById("folder-name-input")?.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    saveFolderForm();
  }
});

document.getElementById("folder-picker-search")?.addEventListener("input", renderFolderPickerList);
document.getElementById("folder-picker-source")?.addEventListener("change", renderFolderPickerList);
document.querySelectorAll(".fp-filter-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    appState.folderPickerFilter = btn.getAttribute("data-fp-filter") || "all";
    renderFolderPickerList();
  });
});
document.getElementById("btn-fp-select-visible")?.addEventListener("click", () => {
  getFilteredPickerPacks().forEach((p) => {
    appState.folderPickerSelectedIds.add(getPackIdByRef(p));
  });
  renderFolderPickerList();
});
document.getElementById("btn-fp-clear-visible")?.addEventListener("click", () => {
  getFilteredPickerPacks().forEach((p) => {
    appState.folderPickerSelectedIds.delete(getPackIdByRef(p));
  });
  renderFolderPickerList();
});
document.getElementById("btn-save-folder-packs")?.addEventListener("click", saveFolderPicker);

document.getElementById("btn-ptf-create-and-add")?.addEventListener("click", async () => {
  const input = document.getElementById("ptf-new-folder-name");
  const name = (input?.value || "").trim();
  if (!name) {
    showToast("Ketik nama folder baru terlebih dahulu.", "error");
    input?.focus();
    return;
  }
  const newFolder = {
    id: `folder-${Date.now()}`,
    name,
    color: "teal",
    packIds: appState.ptfPackId ? [appState.ptfPackId] : [],
    createdAt: Date.now(),
    updatedAt: Date.now()
  };
  appState.folders.unshift(newFolder);
  if (input) input.value = "";
  const syncRes = await saveFoldersToStorageAndServer();
  renderPackToFolderList();
  renderDashboard();
  showFolderSyncToast(`Folder "${name}" dibuat & paket dimasukkan`, syncRes);
});

// Auto-refresh folders saat pengguna kembali ke tab web
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && IS_HTTP_SERVER && !document.getElementById("view-dashboard")?.classList.contains("hidden")) {
    syncFoldersFromServer();
  }
});

// Filter pills (kini dirender dinamis oleh renderGroupPills())

// Exam Mode toggle (Ujian CBT vs Mode Belajar)
document.querySelectorAll("[data-exam-mode]").forEach((btn) => {
  btn.addEventListener("click", () => {
    appState.examMode = btn.getAttribute("data-exam-mode") || "cbt";
    const cbtBtn = document.getElementById("mode-btn-cbt");
    const studyBtn = document.getElementById("mode-btn-study");
    const activeCls = "flex-1 sm:flex-none px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-2xs transition cursor-pointer";
    const idleCls = "flex-1 sm:flex-none px-2.5 py-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white transition cursor-pointer";

    if (cbtBtn) cbtBtn.className = appState.examMode === "cbt" ? activeCls : idleCls;
    if (studyBtn) studyBtn.className = appState.examMode === "study" ? activeCls : idleCls;
    renderDashboard();
  });
});

document.getElementById("dashboard-search-input")?.addEventListener("input", renderDashboard);
document.getElementById("setting-duration-mode")?.addEventListener("change", (e) => {
  appState.durationMode = Number(e.target.value);
  renderDashboard();
});
document.getElementById("btn-refresh-packs")?.addEventListener("click", () => {
  loadQuestionPacks();
  showToast("Daftar paket soal disinkronkan.", "success");
});

// =============================================================================
// 8. EDITOR PAKET & BUTIR SOAL (FULL MODAL & SINGLE QUESTION MODAL)
// =============================================================================
const DEFAULT_BIDANG_CATEGORIES = [
  "Dermatovenerologi",
  "Endokrinologi & Metabolik",
  "Forensik, Medikolegal & IKM",
  "Gastroenterohepatologi",
  "Hematologi & Onkologi",
  "Ilmu Bedah & Ortopedi",
  "Ilmu Penyakit Dalam",
  "Infeksi Tropis",
  "Kardiologi & Vaskular",
  "Kesehatan Anak (Pediatri)",
  "Nefrologi & Urologi",
  "Neurologi",
  "Obstetri & Ginekologi",
  "Oftalmologi (Mata)",
  "Psikiatri",
  "Pulmonologi & Respirasi",
  "THT-KL",
  "Umum"
];

function getAllAvailableBidangCategories() {
  const map = new Map();
  const addCat = (raw) => {
    const clean = String(raw || "").trim();
    if (!clean) return;
    const key = clean.toLowerCase();
    if (!map.has(key)) map.set(key, clean);
  };

  DEFAULT_BIDANG_CATEGORIES.forEach(addCat);
  (appState.packs || []).forEach((p) => {
    (p.soal || []).forEach((q) => addCat(q.bidang));
  });
  if (appState.editingPack?.soal) {
    appState.editingPack.soal.forEach((q) => addCat(q.bidang));
  }
  return Array.from(map.values()).sort((a, b) => a.localeCompare(b, "id"));
}

function populateBidangSelect(selectId, customInputId, currentValue) {
  const sel = document.getElementById(selectId);
  const customInput = document.getElementById(customInputId);
  if (!sel) return;

  const targetVal = String(currentValue || "Umum").trim() || "Umum";
  const categories = getAllAvailableBidangCategories();
  if (!categories.some((c) => c.toLowerCase() === targetVal.toLowerCase())) {
    categories.push(targetVal);
    categories.sort((a, b) => a.localeCompare(b, "id"));
  }

  sel.innerHTML = "";
  let matchedValue = targetVal;
  categories.forEach((cat) => {
    const opt = document.createElement("option");
    opt.value = cat;
    opt.textContent = cat;
    if (cat.toLowerCase() === targetVal.toLowerCase()) matchedValue = cat;
    sel.appendChild(opt);
  });

  const customOpt = document.createElement("option");
  customOpt.value = "__CUSTOM__";
  customOpt.textContent = "+ Tambah Kategori Baru...";
  sel.appendChild(customOpt);

  sel.value = matchedValue;
  if (customInput) {
    customInput.value = "";
    customInput.classList.add("hidden");
  }
}

function readBidangSelectValue(selectId, customInputId) {
  const sel = document.getElementById(selectId);
  const customInput = document.getElementById(customInputId);
  if (!sel) return "Umum";
  if (sel.value === "__CUSTOM__") {
    return customInput?.value.trim() || "Umum";
  }
  return sel.value.trim() || "Umum";
}

[["edit-q-bidang", "edit-q-bidang-custom"], ["sq-edit-bidang", "sq-edit-bidang-custom"]].forEach(([selId, inpId]) => {
  document.getElementById(selId)?.addEventListener("change", (e) => {
    const inp = document.getElementById(inpId);
    if (!inp) return;
    if (e.target.value === "__CUSTOM__") {
      inp.classList.remove("hidden");
      inp.focus();
    } else {
      inp.classList.add("hidden");
      inp.value = "";
    }
  });
});

function populateEditPackGroupSelect(pack) {
  const select = document.getElementById("edit-pack-tipe");
  if (!select) return;
  const info = pack?.pack_info || {};
  const packId = info.id;

  const builtIn = [
    { val: "UKMPPD", label: "UKMPPD" },
    { val: "UKNPDPD", label: "UKNPDPD" },
    { val: "AKTAPRO", label: "AKTAPRO" },
    { val: "UKDI", label: "UKDI" },
    { val: "CBT", label: "Try Out CBT" },
    { val: "Stase", label: "Latihan Stase" },
    { val: "Batch", label: "Batch Ujian" },
    { val: "Custom", label: "Custom / Impor" }
  ];

  let html = `<optgroup label="Group Bawaan">`;
  builtIn.forEach((g) => {
    html += `<option value="${g.val}">${g.label}</option>`;
  });
  html += `</optgroup>`;

  if (Array.isArray(appState.folders) && appState.folders.length > 0) {
    html += `<optgroup label="Group Kustom">`;
    appState.folders.forEach((f) => {
      html += `<option value="folder:${escapeHtml(f.id)}">${escapeHtml(f.name)}</option>`;
    });
    html += `</optgroup>`;
  }

  select.innerHTML = html;

  // Jika paket saat ini berada di dalam salah satu group kustom, langsung pilih group tersebut
  const matchedFolder = packId && Array.isArray(appState.folders)
    ? appState.folders.find((f) => Array.isArray(f.packIds) && f.packIds.includes(packId))
    : null;

  if (matchedFolder) {
    select.value = `folder:${matchedFolder.id}`;
  } else {
    const tipeVal = info.tipe || "CBT";
    select.value = builtIn.some((g) => g.val === tipeVal) ? tipeVal : "CBT";
  }
}

function openEditPackModal(pack) {
  appState.editingPack = JSON.parse(JSON.stringify(pack));
  appState.editingQuestionIdx = 0;

  const info = appState.editingPack.pack_info || {};
  document.getElementById("edit-modal-main-title").textContent = `Kelola: ${info.judul || "Paket Soal"}`;
  document.getElementById("edit-pack-judul").value = info.judul || "";
  document.getElementById("edit-pack-sumber").value = getPackSumber(appState.editingPack);
  populateEditPackGroupSelect(appState.editingPack);
  document.getElementById("edit-pack-durasi").value = info.durasi_per_soal_detik || 60;
  document.getElementById("edit-pack-deskripsi").value = info.deskripsi || "";
  document.getElementById("edit-q-total-count").textContent = String(appState.editingPack.soal?.length || 0);

  switchEditModalTab("info");
  populateQuestionSelector();
  loadQuestionInEditor(0);
  openModal("modal-edit-pack");
}

function switchEditModalTab(tabName) {
  const tabInfoBtn = document.getElementById("tab-btn-edit-info");
  const tabQBtn = document.getElementById("tab-btn-edit-questions");
  const contentInfo = document.getElementById("tab-content-edit-info");
  const contentQ = document.getElementById("tab-content-edit-questions");

  const active = "py-3 border-b-2 border-teal-600 text-teal-700 dark:text-teal-400 cursor-pointer";
  const idle = "py-3 border-b-2 border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white cursor-pointer";

  tabInfoBtn.className = tabName === "info" ? active : idle;
  tabQBtn.className = tabName === "questions" ? active : idle;
  contentInfo.classList.toggle("hidden", tabName !== "info");
  contentQ.classList.toggle("hidden", tabName !== "questions");
}

document.getElementById("tab-btn-edit-info")?.addEventListener("click", () => switchEditModalTab("info"));
document.getElementById("tab-btn-edit-questions")?.addEventListener("click", () => switchEditModalTab("questions"));

function populateQuestionSelector() {
  const sel = document.getElementById("edit-q-selector");
  if (!sel) return;
  sel.innerHTML = "";
  (appState.editingPack?.soal || []).forEach((q, idx) => {
    const opt = document.createElement("option");
    opt.value = idx;
    opt.textContent = `No. ${q.nomor || idx + 1} (${q.bidang || "Umum"})${q.gambar_soal ? " [Img]" : ""}`;
    sel.appendChild(opt);
  });
}

function saveCurrentQuestionFormToState() {
  const pack = appState.editingPack;
  if (!pack || !pack.soal || !pack.soal[appState.editingQuestionIdx]) return;
  const q = pack.soal[appState.editingQuestionIdx];
  q.bidang = readBidangSelectValue("edit-q-bidang", "edit-q-bidang-custom");
  q.kunci_jawaban = (document.getElementById("edit-q-kunci")?.value || "A").toUpperCase();
  q.pertanyaan = document.getElementById("edit-q-pertanyaan")?.value || "";
  q.gambar_soal = document.getElementById("edit-q-image-path")?.value.trim() || null;
  if (!q.opsi) q.opsi = {};
  ["A", "B", "C", "D", "E"].forEach((k) => {
    q.opsi[k] = document.getElementById(`edit-q-opsi-${k}`)?.value || "";
  });
  q.pembahasan_umum = document.getElementById("edit-q-pembahasan")?.value || "";
}

function loadQuestionInEditor(idx) {
  const pack = appState.editingPack;
  if (!pack || !pack.soal || !pack.soal[idx]) return;
  appState.editingQuestionIdx = idx;
  const q = pack.soal[idx];

  const sel = document.getElementById("edit-q-selector");
  if (sel) sel.value = idx;
  populateBidangSelect("edit-q-bidang", "edit-q-bidang-custom", q.bidang || "Umum");
  document.getElementById("edit-q-kunci").value = (q.kunci_jawaban || "A").toUpperCase();
  document.getElementById("edit-q-pertanyaan").value = q.pertanyaan || "";
  ["A", "B", "C", "D", "E"].forEach((k) => {
    document.getElementById(`edit-q-opsi-${k}`).value = q.opsi?.[k] || "";
  });
  document.getElementById("edit-q-pembahasan").value = q.pembahasan_umum || "";

  const imgInput = document.getElementById("edit-q-image-path");
  const imgWrap = document.getElementById("edit-q-image-preview-wrapper");
  const imgPrev = document.getElementById("edit-q-image-preview");
  const btnRem = document.getElementById("btn-remove-q-image");

  imgInput.value = q.gambar_soal || "";
  if (q.gambar_soal) {
    imgPrev.src = q.gambar_soal;
    imgWrap.classList.remove("hidden");
    btnRem.classList.remove("hidden");
  } else {
    imgPrev.src = "";
    imgWrap.classList.add("hidden");
    btnRem.classList.add("hidden");
  }
}

document.getElementById("edit-q-selector")?.addEventListener("change", (e) => {
  saveCurrentQuestionFormToState();
  loadQuestionInEditor(Number(e.target.value));
});
document.getElementById("btn-edit-q-prev")?.addEventListener("click", () => {
  if (appState.editingQuestionIdx > 0) {
    saveCurrentQuestionFormToState();
    loadQuestionInEditor(appState.editingQuestionIdx - 1);
  }
});
document.getElementById("btn-edit-q-next")?.addEventListener("click", () => {
  if (appState.editingQuestionIdx < (appState.editingPack?.soal?.length || 0) - 1) {
    saveCurrentQuestionFormToState();
    loadQuestionInEditor(appState.editingQuestionIdx + 1);
  }
});

document.getElementById("edit-q-image-upload")?.addEventListener("change", (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async (ev) => {
    const safeId = (appState.editingPack?.pack_info?.id || "pack").replace(/[^a-zA-Z0-9_-]/g, "_");
    const comp = await compressImageDataUrl(ev.target?.result);
    const finalPath = await uploadImageToServer(`${safeId}_soal_${appState.editingQuestionIdx + 1}_${Date.now()}.${comp.ext}`, comp.dataUrl);
    document.getElementById("edit-q-image-path").value = finalPath;
    document.getElementById("edit-q-image-preview").src = finalPath;
    document.getElementById("edit-q-image-preview-wrapper").classList.remove("hidden");
    document.getElementById("btn-remove-q-image").classList.remove("hidden");
    saveCurrentQuestionFormToState();
    populateQuestionSelector();
    showToast(`Gambar dikompresi (${comp.sizeKB} KB ${comp.ext.toUpperCase()}) & dipasang.`, "success");
  };
  reader.readAsDataURL(file);
  e.target.value = "";
});

document.getElementById("btn-remove-q-image")?.addEventListener("click", () => {
  document.getElementById("edit-q-image-path").value = "";
  document.getElementById("edit-q-image-preview").src = "";
  document.getElementById("edit-q-image-preview-wrapper").classList.add("hidden");
  document.getElementById("btn-remove-q-image").classList.add("hidden");
  saveCurrentQuestionFormToState();
  populateQuestionSelector();
});

document.getElementById("edit-q-image-path")?.addEventListener("input", (e) => {
  const val = e.target.value.trim();
  document.getElementById("edit-q-image-preview").src = val;
  document.getElementById("edit-q-image-preview-wrapper").classList.toggle("hidden", !val);
  document.getElementById("btn-remove-q-image").classList.toggle("hidden", !val);
  saveCurrentQuestionFormToState();
});

document.getElementById("btn-save-pack-edits")?.addEventListener("click", async () => {
  saveCurrentQuestionFormToState();
  const pack = appState.editingPack;
  if (!pack) return;
  if (!pack.pack_info) pack.pack_info = {};
  pack.pack_info.judul = document.getElementById("edit-pack-judul")?.value.trim() || pack.pack_info.judul;
  pack.pack_info.sumber = document.getElementById("edit-pack-sumber")?.value.trim() || "Umum";
  const selectedGroup = document.getElementById("edit-pack-tipe")?.value || "CBT";
  const isCustomGroup = selectedGroup.startsWith("folder:");
  if (!isCustomGroup) {
    pack.pack_info.tipe = selectedGroup;
  } else if (!pack.pack_info.tipe) {
    pack.pack_info.tipe = "CBT";
  }

  pack.pack_info.durasi_per_soal_detik = Number(document.getElementById("edit-pack-durasi")?.value) || 60;
  pack.pack_info.deskripsi = document.getElementById("edit-pack-deskripsi")?.value.trim() || "";

  // Jika memilih group kustom dari dropdown, masukkan paket ke group tersebut
  if (isCustomGroup && pack.pack_info.id && Array.isArray(appState.folders)) {
    const targetFolderId = selectedGroup.slice("folder:".length);
    let foldersChanged = false;
    appState.folders.forEach((f) => {
      if (!Array.isArray(f.packIds)) f.packIds = [];
      if (f.id === targetFolderId) {
        if (!f.packIds.includes(pack.pack_info.id)) {
          f.packIds.push(pack.pack_info.id);
          f.updatedAt = Date.now();
          foldersChanged = true;
        }
      } else if (f.packIds.includes(pack.pack_info.id)) {
        f.packIds = f.packIds.filter((pid) => pid !== pack.pack_info.id);
        f.updatedAt = Date.now();
        foldersChanged = true;
      }
    });
    if (foldersChanged) await saveFoldersToStorageAndServer();
  }

  const saveResult = await savePackToServerAndStorage(pack);
  renderDashboard();
  closeModal("modal-edit-pack");
  if (saveResult?.savedToServer) {
    showToast(`Paket "${pack.pack_info.judul}" tersimpan ke WEB (bisa diakses semua perangkat).`, "success");
  } else if (saveResult?.error === "BLOB_NOT_CONFIGURED") {
    showToast(saveResult?.message || `Paket tersimpan lokal saja. Hubungkan Vercel Blob di Dashboard Vercel & Redeploy.`, "error");
  } else {
    const reason = saveResult?.message || saveResult?.error || "tidak diketahui";
    showToast(`Gagal simpan ke WEB (${reason}). Paket tersimpan lokal saja.`, "error");
  }
});

document.getElementById("btn-export-edited-json")?.addEventListener("click", () => {
  saveCurrentQuestionFormToState();
  const pack = appState.editingPack;
  if (!pack) return;
  const filename = (pack.pack_info?.judul || "pack_ukmppd").toLowerCase().replace(/[^a-z0-9_-]/g, "_") + ".json";
  downloadJsonFile(filename, pack);
  showToast(`Berkas "${filename}" diunduh.`, "success");
});

document.getElementById("btn-delete-pack")?.addEventListener("click", async () => {
  const pack = appState.editingPack;
  if (!pack || !pack.pack_info) return;

  const judul = pack.pack_info.judul || "Paket Tanpa Judul";
  const isCloud = Boolean(pack.pack_info._cloud);
  const confirmMsg = isCloud
    ? `Hapus paket "${judul}"?\n\nPaket ini akan dihapus dari WEB (cloud) sehingga tidak muncul lagi di semua perangkat.`
    : `Hapus paket "${judul}"?\n\nTindakan ini akan menghapus paket dari daftar.`;

  if (!window.confirm(confirmMsg)) return;

  const btn = document.getElementById("btn-delete-pack");
  if (btn) {
    btn.disabled = true;
    btn.textContent = "Menghapus...";
  }

  try {
    const delResult = await deletePackFromServerAndStorage(pack);
    appState.editingPack = null;
    renderDashboard();
    closeModal("modal-edit-pack");

    if (delResult.deletedFromServer) {
      const msg = delResult.storage === "vercel-blob"
        ? `Paket "${judul}" berhasil dihapus dari WEB (cloud).`
        : `Paket "${judul}" berhasil dihapus dari server.`;
      showToast(msg, "success");
    } else if (delResult.hiddenLocally) {
      showToast(`Paket bawaan "${judul}" disembunyikan dari perangkat ini.`, "info");
    } else {
      showToast(`Paket "${judul}" dihapus dari perangkat ini.`, "success");
    }
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = "Hapus Paket";
    }
  }
});

// Single Question Editor (during Exam / Review)
let currentSqEditingPack = null;
let currentSqEditingIdx = 0;
let currentSqOnSaved = null;

function openSingleQuestionEditModal(pack, questionIdx, onSavedCallback) {
  if (!pack || !pack.soal || !pack.soal[questionIdx]) return;
  currentSqEditingPack = pack;
  currentSqEditingIdx = questionIdx;
  currentSqOnSaved = onSavedCallback;

  const q = pack.soal[questionIdx];
  document.getElementById("sq-edit-title").textContent = `Edit Soal No. ${q.nomor || questionIdx + 1}`;
  document.getElementById("sq-edit-subtitle").textContent = pack.pack_info?.judul || "Paket Latihan";
  populateBidangSelect("sq-edit-bidang", "sq-edit-bidang-custom", q.bidang || "Umum");
  document.getElementById("sq-edit-kunci").value = (q.kunci_jawaban || "A").toUpperCase();
  document.getElementById("sq-edit-pertanyaan").value = q.pertanyaan || "";
  ["A", "B", "C", "D", "E"].forEach((k) => {
    document.getElementById(`sq-edit-opsi-${k}`).value = q.opsi?.[k] || "";
  });
  document.getElementById("sq-edit-pembahasan").value = q.pembahasan_umum || "";

  const imgInput = document.getElementById("sq-input-image-path");
  const imgWrap = document.getElementById("sq-image-preview-wrapper");
  const imgPrev = document.getElementById("sq-image-preview");
  const btnRem = document.getElementById("sq-btn-remove-image");

  imgInput.value = q.gambar_soal || "";
  if (q.gambar_soal) {
    imgPrev.src = q.gambar_soal;
    imgWrap.classList.remove("hidden");
    btnRem.classList.remove("hidden");
  } else {
    imgPrev.src = "";
    imgWrap.classList.add("hidden");
    btnRem.classList.add("hidden");
  }

  openModal("modal-single-question-edit");
}

document.getElementById("sq-file-image-upload")?.addEventListener("change", (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async (ev) => {
    const safeId = (currentSqEditingPack?.pack_info?.id || "pack").replace(/[^a-zA-Z0-9_-]/g, "_");
    const comp = await compressImageDataUrl(ev.target?.result);
    const finalPath = await uploadImageToServer(`${safeId}_soal_${currentSqEditingIdx + 1}_${Date.now()}.${comp.ext}`, comp.dataUrl);
    document.getElementById("sq-input-image-path").value = finalPath;
    document.getElementById("sq-image-preview").src = finalPath;
    document.getElementById("sq-image-preview-wrapper").classList.remove("hidden");
    document.getElementById("sq-btn-remove-image").classList.remove("hidden");
    showToast(`Gambar dikompresi (${comp.sizeKB} KB ${comp.ext.toUpperCase()}) & siap dipasang.`, "success");
  };
  reader.readAsDataURL(file);
  e.target.value = "";
});

document.getElementById("sq-btn-remove-image")?.addEventListener("click", () => {
  document.getElementById("sq-input-image-path").value = "";
  document.getElementById("sq-image-preview").src = "";
  document.getElementById("sq-image-preview-wrapper").classList.add("hidden");
  document.getElementById("sq-btn-remove-image").classList.add("hidden");
});

document.getElementById("sq-input-image-path")?.addEventListener("input", (e) => {
  const val = e.target.value.trim();
  document.getElementById("sq-image-preview").src = val;
  document.getElementById("sq-image-preview-wrapper").classList.toggle("hidden", !val);
  document.getElementById("sq-btn-remove-image").classList.toggle("hidden", !val);
});

document.getElementById("sq-btn-save")?.addEventListener("click", async () => {
  const pack = currentSqEditingPack;
  if (!pack || !pack.soal || !pack.soal[currentSqEditingIdx]) return;
  const q = pack.soal[currentSqEditingIdx];

  q.bidang = readBidangSelectValue("sq-edit-bidang", "sq-edit-bidang-custom");
  q.kunci_jawaban = (document.getElementById("sq-edit-kunci")?.value || "A").toUpperCase();
  q.pertanyaan = document.getElementById("sq-edit-pertanyaan")?.value || "";
  q.gambar_soal = document.getElementById("sq-input-image-path")?.value.trim() || null;
  if (!q.opsi) q.opsi = {};
  ["A", "B", "C", "D", "E"].forEach((k) => {
    q.opsi[k] = document.getElementById(`sq-edit-opsi-${k}`)?.value || "";
  });
  q.pembahasan_umum = document.getElementById("sq-edit-pembahasan")?.value || "";

  let packToPersist = pack;
  if (pack === appState.activePack && appState.sourcePack && Number.isInteger(q._origIdx) && appState.sourcePack.soal?.[q._origIdx]) {
    const origQ = appState.sourcePack.soal[q._origIdx];
    origQ.bidang = q.bidang;
    origQ.pertanyaan = q.pertanyaan;
    origQ.gambar_soal = q.gambar_soal;
    origQ.pembahasan_umum = q.pembahasan_umum;
    const optOrder = Array.isArray(q._optOrder) && q._optOrder.length === 5 ? q._optOrder : ["A", "B", "C", "D", "E"];
    const LETTERS = ["A", "B", "C", "D", "E"];
    if (!origQ.opsi) origQ.opsi = {};
    LETTERS.forEach((newL, i) => {
      const oldL = optOrder[i];
      origQ.opsi[oldL] = q.opsi[newL] || "";
      if (q.kunci_jawaban === newL) origQ.kunci_jawaban = oldL;
    });
    packToPersist = appState.sourcePack;
  }

  const saveResult = await savePackToServerAndStorage(packToPersist);
  if (typeof currentSqOnSaved === "function") currentSqOnSaved(q);
  renderDashboard();
  closeModal("modal-single-question-edit");
  if (saveResult?.savedToServer) {
    showToast(`Soal No. ${q.nomor} diperbarui & tersimpan ke WEB.`, "success");
  } else {
    showToast(`Soal No. ${q.nomor} diperbarui & tersimpan lokal.`, "success");
  }
});

// =============================================================================
// 9. KOMPRESI GAMBAR (< 200 KB), PASTE CLIPBOARD, DRAG-DROP & CARI FOTO MEDIS
// =============================================================================
function compressImageDataUrl(dataUrl, maxBytes = 195 * 1024, maxDim = 900) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d");
      if (!ctx) return resolve({ dataUrl, ext: "png", sizeKB: Math.round((dataUrl.length * 0.75) / 1024) });

      let w = img.width;
      let h = img.height;
      const attempt = (dimLimit) => {
        let rw = w;
        let rh = h;
        if (Math.max(rw, rh) > dimLimit) {
          const ratio = dimLimit / Math.max(rw, rh);
          rw = Math.max(1, Math.round(rw * ratio));
          rh = Math.max(1, Math.round(rh * ratio));
        }
        canvas.width = rw;
        canvas.height = rh;
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, rw, rh);
        ctx.drawImage(img, 0, 0, rw, rh);

        const mime = canvas.toDataURL("image/webp", 0.75).startsWith("data:image/webp") ? "image/webp" : "image/jpeg";
        const ext = mime === "image/webp" ? "webp" : "jpg";
        for (const q of [0.80, 0.75, 0.70, 0.62, 0.55]) {
          const out = canvas.toDataURL(mime, q);
          const estBytes = Math.round((out.length - out.indexOf(",") - 1) * 0.75);
          if (estBytes <= maxBytes) {
            return { dataUrl: out, ext, sizeKB: Math.max(1, Math.round(estBytes / 1024)) };
          }
        }
        return null;
      };

      for (const dim of [maxDim, 720, 560]) {
        const res = attempt(dim);
        if (res) return resolve(res);
      }
      const fallback = canvas.toDataURL("image/jpeg", 0.50);
      const estBytes = Math.round((fallback.length - fallback.indexOf(",") - 1) * 0.75);
      resolve({ dataUrl: fallback, ext: "jpg", sizeKB: Math.max(1, Math.round(estBytes / 1024)) });
    };
    img.onerror = () => resolve({ dataUrl, ext: "png", sizeKB: Math.round((dataUrl.length * 0.75) / 1024) });
    img.src = dataUrl;
  });
}

async function searchMedicalImages(query, resultsContainer, onPickUrl) {
  const q = String(query || "").trim();
  if (!q) {
    showToast("Masukkan kata kunci medis terlebih dahulu.", "error");
    return;
  }
  resultsContainer.innerHTML = `<div class="col-span-3 text-center text-xs text-slate-500 py-3">Mencari foto medis di Wikimedia Commons...</div>`;
  try {
    const apiUrl = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrsearch=${encodeURIComponent(q)}&gsrlimit=6&prop=imageinfo&iiprop=url|mime&iiurlwidth=640&format=json&origin=*`;
    const res = await fetch(apiUrl);
    const data = await res.json();
    const pages = Object.values(data?.query?.pages || {});
    const imgs = pages.filter((p) => p.imageinfo?.[0]?.thumburl || p.imageinfo?.[0]?.url);
    if (!imgs.length) {
      resultsContainer.innerHTML = `<div class="col-span-3 text-center text-xs text-slate-500 py-3">Tidak ditemukan foto untuk "${escapeHtml(q)}". Coba kata kunci bahasa Inggris lain.</div>`;
      return;
    }
    resultsContainer.innerHTML = "";
    imgs.slice(0, 6).forEach((p) => {
      const info = p.imageinfo[0];
      const thumb = info.thumburl || info.url;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "group relative rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 hover:ring-2 hover:ring-teal-500 cursor-pointer";
      btn.innerHTML = `<img src="${thumb}" alt="" class="w-full h-20 object-cover" /><div class="text-[10px] truncate px-1 py-0.5 text-slate-600 dark:text-slate-300 bg-white/90 dark:bg-slate-900/90">${escapeHtml((p.title || "").replace(/^File:/i, ""))}</div>`;
      btn.addEventListener("click", () => onPickUrl(thumb));
      resultsContainer.appendChild(btn);
    });
  } catch (err) {
    resultsContainer.innerHTML = `<div class="col-span-3 text-center text-xs text-rose-500 py-3">Gagal terhubung ke Wikimedia Commons (butuh koneksi internet).</div>`;
  }
}

function wireMedicalImageSearch(btnToggleId, boxId, inputId, btnGoId, resultsId, getDefaultQuery, onPickUrl) {
  document.getElementById(btnToggleId)?.addEventListener("click", () => {
    const box = document.getElementById(boxId);
    const inp = document.getElementById(inputId);
    if (!box) return;
    box.classList.toggle("hidden");
    if (!box.classList.contains("hidden") && inp) {
      if (!inp.value.trim()) inp.value = getDefaultQuery();
      inp.focus();
    }
  });
  document.getElementById(btnGoId)?.addEventListener("click", () => {
    const inp = document.getElementById(inputId);
    const resEl = document.getElementById(resultsId);
    if (inp && resEl) searchMedicalImages(inp.value, resEl, onPickUrl);
  });
}

wireMedicalImageSearch(
  "btn-edit-q-search-img", "edit-q-img-search-box", "edit-q-img-search-input", "btn-edit-q-img-search-go", "edit-q-img-search-results",
  () => (document.getElementById("edit-q-bidang")?.value || "") + " " + (document.getElementById("edit-q-pertanyaan")?.value || "").slice(0, 60),
  async (url) => {
    document.getElementById("edit-q-image-path").value = url;
    document.getElementById("edit-q-image-preview").src = url;
    document.getElementById("edit-q-image-preview-wrapper").classList.remove("hidden");
    document.getElementById("btn-remove-q-image").classList.remove("hidden");
    saveCurrentQuestionFormToState();
    populateQuestionSelector();
    showToast("Foto medis dipasang ke soal.", "success");
  }
);

wireMedicalImageSearch(
  "btn-sq-search-img", "sq-img-search-box", "sq-img-search-input", "btn-sq-img-search-go", "sq-img-search-results",
  () => (document.getElementById("sq-edit-bidang")?.value || "") + " " + (document.getElementById("sq-edit-pertanyaan")?.value || "").slice(0, 60),
  async (url) => {
    document.getElementById("sq-input-image-path").value = url;
    document.getElementById("sq-image-preview").src = url;
    document.getElementById("sq-image-preview-wrapper").classList.remove("hidden");
    document.getElementById("sq-btn-remove-image").classList.remove("hidden");
    showToast("Foto medis siap dipasang.", "success");
  }
);

async function handleClipboardImage(clipboardData, packId, questionNum, onImageReady) {
  if (!clipboardData) return false;
  const items = clipboardData.items || [];
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (item.type && item.type.startsWith("image/")) {
      const blob = item.getAsFile();
      if (blob) {
        const reader = new FileReader();
        reader.onload = async (ev) => {
          const safeId = (packId || "pack").replace(/[^a-zA-Z0-9_-]/g, "_");
          const comp = await compressImageDataUrl(ev.target?.result);
          const finalPath = await uploadImageToServer(`${safeId}_soal_${questionNum}_clip_${Date.now()}.${comp.ext}`, comp.dataUrl);
          onImageReady(finalPath);
          showToast(`Gambar clipboard dikompresi (${comp.sizeKB} KB ${comp.ext.toUpperCase()}) & dipasang.`, "success");
        };
        reader.readAsDataURL(blob);
        return true;
      }
    }
  }
  const text = clipboardData.getData("text/plain")?.trim();
  if (text && (text.startsWith("data:image/") || /^https?:\/\/.*\.(png|jpg|jpeg|gif|webp|svg)(\?.*)?$/i.test(text))) {
    onImageReady(text);
    showToast("Tautan gambar web dipasang.", "success");
    return true;
  }
  return false;
}

function setupPasteZoneDragDrop(zoneId, packIdGetter, qNumGetter, onImageReady) {
  const zone = document.getElementById(zoneId);
  if (!zone) return;
  zone.addEventListener("dragover", (e) => {
    e.preventDefault();
    zone.classList.add("border-teal-500", "bg-teal-100/60");
  });
  zone.addEventListener("dragleave", () => {
    zone.classList.remove("border-teal-500", "bg-teal-100/60");
  });
  zone.addEventListener("drop", (e) => {
    e.preventDefault();
    zone.classList.remove("border-teal-500", "bg-teal-100/60");
    const file = e.dataTransfer?.files?.[0];
    if (file && file.type && file.type.startsWith("image/")) {
      const reader = new FileReader();
      reader.onload = async (ev) => {
        const safeId = (packIdGetter() || "pack").replace(/[^a-zA-Z0-9_-]/g, "_");
        const ext = file.name.split(".").pop() || "png";
        const finalPath = await uploadImageToServer(`${safeId}_soal_${qNumGetter()}_drag_${Date.now()}.${ext}`, ev.target?.result);
        onImageReady(finalPath);
        showToast("Gambar berhasil dipasang.", "success");
      };
      reader.readAsDataURL(file);
    }
  });
}

setupPasteZoneDragDrop(
  "sq-paste-zone",
  () => currentSqEditingPack?.pack_info?.id || "pack",
  () => currentSqEditingIdx + 1,
  (finalPath) => {
    document.getElementById("sq-input-image-path").value = finalPath;
    document.getElementById("sq-image-preview").src = finalPath;
    document.getElementById("sq-image-preview-wrapper").classList.remove("hidden");
    document.getElementById("sq-btn-remove-image").classList.remove("hidden");
  }
);

setupPasteZoneDragDrop(
  "edit-q-paste-zone",
  () => appState.editingPack?.pack_info?.id || "pack",
  () => appState.editingQuestionIdx + 1,
  (finalPath) => {
    document.getElementById("edit-q-image-path").value = finalPath;
    document.getElementById("edit-q-image-preview").src = finalPath;
    document.getElementById("edit-q-image-preview-wrapper").classList.remove("hidden");
    document.getElementById("btn-remove-q-image").classList.remove("hidden");
    saveCurrentQuestionFormToState();
    populateQuestionSelector();
  }
);

window.addEventListener("paste", async (e) => {
  const sqModal = document.getElementById("modal-single-question-edit");
  const editPackModal = document.getElementById("modal-edit-pack");

  if (sqModal && !sqModal.classList.contains("hidden")) {
    const hasImg = Array.from(e.clipboardData?.items || []).some((it) => it.type && it.type.startsWith("image/"));
    if (hasImg) {
      e.preventDefault();
      await handleClipboardImage(e.clipboardData, currentSqEditingPack?.pack_info?.id, currentSqEditingIdx + 1, (p) => {
        document.getElementById("sq-input-image-path").value = p;
        document.getElementById("sq-image-preview").src = p;
        document.getElementById("sq-image-preview-wrapper").classList.remove("hidden");
        document.getElementById("sq-btn-remove-image").classList.remove("hidden");
      });
      return;
    }
  }

  if (editPackModal && !editPackModal.classList.contains("hidden")) {
    const tabQ = document.getElementById("tab-content-edit-questions");
    if (tabQ && !tabQ.classList.contains("hidden")) {
      const hasImg = Array.from(e.clipboardData?.items || []).some((it) => it.type && it.type.startsWith("image/"));
      if (hasImg) {
        e.preventDefault();
        await handleClipboardImage(e.clipboardData, appState.editingPack?.pack_info?.id, appState.editingQuestionIdx + 1, (p) => {
          document.getElementById("edit-q-image-path").value = p;
          document.getElementById("edit-q-image-preview").src = p;
          document.getElementById("edit-q-image-preview-wrapper").classList.remove("hidden");
          document.getElementById("btn-remove-q-image").classList.remove("hidden");
          saveCurrentQuestionFormToState();
          populateQuestionSelector();
        });
      }
    }
  }
});

// =============================================================================
// 10. MERGE TOOL & IMPORT JSON / EXCEL / CSV
// =============================================================================
document.getElementById("btn-open-merge-modal")?.addEventListener("click", () => {
  appState.mergeFilesData = [];
  document.getElementById("merge-files-input").value = "";
  document.getElementById("merge-pack-title").value = "";
  document.getElementById("merge-preview-list").classList.add("hidden");
  openModal("modal-merge-packs");
});

document.getElementById("merge-files-input")?.addEventListener("change", (e) => {
  const files = Array.from(e.target.files || []);
  if (!files.length) return;
  appState.mergeFilesData = [];
  let count = 0;
  files.forEach((file) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const parsed = JSON.parse(ev.target?.result);
        if (Array.isArray(parsed.soal)) appState.mergeFilesData.push({ filename: file.name, data: parsed });
      } catch (err) {}
      count++;
      if (count === files.length) renderMergePreview();
    };
    reader.readAsText(file);
  });
});

function renderMergePreview() {
  const listEl = document.getElementById("merge-preview-list");
  if (!listEl) return;
  listEl.innerHTML = "";
  if (!appState.mergeFilesData.length) {
    listEl.classList.add("hidden");
    return;
  }
  listEl.classList.remove("hidden");
  let total = 0;
  appState.mergeFilesData.forEach((item, idx) => {
    const qCount = item.data.soal?.length || 0;
    total += qCount;
    const row = document.createElement("div");
    row.className = "flex items-center justify-between text-slate-700 dark:text-slate-200";
    row.innerHTML = `<span class="truncate pr-2">${idx + 1}. ${item.filename}</span><span class="font-bold text-teal-600 dark:text-teal-400 shrink-0">${qCount} soal</span>`;
    listEl.appendChild(row);
  });
  const titleInput = document.getElementById("merge-pack-title");
  if (!titleInput.value) titleInput.value = `Paket Gabungan (${total} Soal)`;
}

document.getElementById("btn-execute-merge")?.addEventListener("click", async () => {
  if (!appState.mergeFilesData.length) {
    showToast("Pilih minimal 1 berkas JSON.", "error");
    return;
  }
  const title = document.getElementById("merge-pack-title")?.value.trim() || "Paket Gabungan UKMPPD";
  let combined = [];
  appState.mergeFilesData.forEach((item) => {
    if (Array.isArray(item.data.soal)) combined = combined.concat(item.data.soal);
  });
  combined = combined.map((q, idx) => ({ ...q, nomor: idx + 1 }));

  const mergedPack = {
    pack_info: {
      id: `merged-${Date.now()}`,
      judul: title,
      tipe: "CBT",
      durasi_per_soal_detik: 60,
      deskripsi: `Gabungan ${appState.mergeFilesData.length} berkas (${combined.length} soal).`
    },
    soal: combined
  };

  const saveResult = await savePackToServerAndStorage(mergedPack);
  renderDashboard();
  closeModal("modal-merge-packs");
  downloadJsonFile(title.toLowerCase().replace(/[^a-z0-9_-]/g, "_") + ".json", mergedPack);
  if (saveResult?.savedToServer) {
    showToast(`Berhasil menggabungkan ${combined.length} soal & menyimpan ke WEB!`, "success");
  } else {
    showToast(`Berhasil menggabungkan ${combined.length} soal (tersimpan lokal)!`, "success");
  }
});

async function processJsonPack(content, fileName = "Pack Impor") {
  const parsed = typeof content === "string" ? JSON.parse(content) : content;
  if (!Array.isArray(parsed.soal) || parsed.soal.length === 0) {
    throw new Error("Berkas harus memiliki array 'soal' minimal 1 item.");
  }
  parsed.soal = parsed.soal.map((item, i) => ({
    nomor: item.nomor || i + 1,
    bidang: item.bidang || "Umum",
    pertanyaan: item.pertanyaan || "",
    gambar_soal: item.gambar_soal || null,
    opsi: item.opsi || { A: "-", B: "-", C: "-", D: "-", E: "-" },
    kunci_jawaban: (item.kunci_jawaban || "A").toUpperCase(),
    pembahasan_umum: item.pembahasan_umum || "Tidak ada pembahasan.",
    gambar_pembahasan: item.gambar_pembahasan || null,
    alasan_opsi: item.alasan_opsi || {}
  }));
  parsed.pack_info = {
    id: parsed.pack_info?.id || `custom-${Date.now()}`,
    judul: parsed.pack_info?.judul || fileName.replace(/\.[^/.]+$/, ""),
    sumber: parsed.pack_info?.sumber || "Umum",
    tipe: parsed.pack_info?.tipe || "Custom",
    durasi_per_soal_detik: parsed.pack_info?.durasi_per_soal_detik || 60,
    deskripsi: parsed.pack_info?.deskripsi || `Diimpor dari ${fileName}.`
  };

  renderDashboard();
  const saveResult = await savePackToServerAndStorage(parsed);
  renderDashboard();
  if (saveResult?.savedToServer) {
    showToast(`Pack "${parsed.pack_info.judul}" (${parsed.soal.length} soal) tersimpan ke WEB & bisa diakses semua perangkat!`, "success");
  } else if (saveResult?.error === "BLOB_NOT_CONFIGURED") {
    showToast(saveResult?.message || `Pack "${parsed.pack_info.judul}" tersimpan lokal saja. Hubungkan Vercel Blob & Redeploy.`, "error");
  } else {
    const reason = saveResult?.message || saveResult?.error || "tidak diketahui";
    showToast(`Gagal simpan ke WEB (${reason}). Pack "${parsed.pack_info.judul}" dimuat lokal saja.`, "error");
  }
}

function processExcelOrCsvFile(file) {
  const reader = new FileReader();
  reader.onload = async (e) => {
    try {
      if (typeof XLSX === "undefined") throw new Error("Library XLSX tidak tersedia.");
      const workbook = XLSX.read(new Uint8Array(e.target.result), { type: "array" });
      const rows = XLSX.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]]);
      if (!rows || !rows.length) throw new Error("Spreadsheet kosong.");

      const soalList = rows.map((row, idx) => ({
        nomor: Number(row.nomor || idx + 1),
        bidang: String(row.bidang || "Umum").trim(),
        pertanyaan: String(row.pertanyaan || "").trim(),
        gambar_soal: row.gambar_soal ? String(row.gambar_soal).trim() : null,
        opsi: {
          A: String(row.opsi_a || "-").trim(),
          B: String(row.opsi_b || "-").trim(),
          C: String(row.opsi_c || "-").trim(),
          D: String(row.opsi_d || "-").trim(),
          E: String(row.opsi_e || "-").trim()
        },
        kunci_jawaban: String(row.kunci_jawaban || "A").trim().toUpperCase(),
        pembahasan_umum: String(row.pembahasan_umum || "Tidak ada pembahasan.").trim(),
        gambar_pembahasan: row.gambar_pembahasan ? String(row.gambar_pembahasan).trim() : null,
        alasan_opsi: {
          A: String(row.alasan_a || "").trim(),
          B: String(row.alasan_b || "").trim(),
          C: String(row.alasan_c || "").trim(),
          D: String(row.alasan_d || "").trim(),
          E: String(row.alasan_e || "").trim()
        }
      }));

      await processJsonPack({
        pack_info: {
          id: `excel-${Date.now()}`,
          judul: file.name.replace(/\.[^/.]+$/, "").replace(/_/g, " "),
          tipe: "Custom",
          durasi_per_soal_detik: 60,
          deskripsi: `Diimpor dari ${file.name}.`
        },
        soal: soalList
      }, file.name);
    } catch (err) {
      showToast(`Gagal membaca spreadsheet: ${err.message}`, "error");
    }
  };
  reader.readAsArrayBuffer(file);
}

document.getElementById("file-upload-input")?.addEventListener("change", (event) => {
  const file = event.target.files?.[0];
  if (!file) return;
  const ext = file.name.split(".").pop().toLowerCase();
  if (ext === "json") {
    const reader = new FileReader();
    reader.onload = async (e) => {
      try { await processJsonPack(e.target.result, file.name); }
      catch (err) { showToast(`JSON tidak valid: ${err.message}`, "error"); }
    };
    reader.readAsText(file);
  } else if (["xlsx", "xls", "csv"].includes(ext)) {
    processExcelOrCsvFile(file);
  } else {
    showToast("Gunakan berkas .json, .xlsx, atau .csv", "error");
  }
  event.target.value = "";
});

// Dashboard drag & drop
window.addEventListener("dragover", (e) => {
  if (!document.getElementById("view-dashboard")?.classList.contains("hidden")) {
    e.preventDefault();
    document.getElementById("drop-zone-overlay")?.classList.remove("hidden");
  }
});
window.addEventListener("dragleave", (e) => {
  if (e.clientX <= 0 || e.clientY <= 0) document.getElementById("drop-zone-overlay")?.classList.add("hidden");
});
window.addEventListener("drop", (e) => {
  if (document.getElementById("view-dashboard")?.classList.contains("hidden")) return;
  e.preventDefault();
  document.getElementById("drop-zone-overlay")?.classList.add("hidden");
  const file = e.dataTransfer?.files?.[0];
  if (!file) return;
  const ext = file.name.split(".").pop().toLowerCase();
  if (ext === "json") {
    const reader = new FileReader();
    reader.onload = async (ev) => {
      try { await processJsonPack(ev.target.result, file.name); }
      catch (err) { showToast(`JSON error: ${err.message}`, "error"); }
    };
    reader.readAsText(file);
  } else if (["xlsx", "xls", "csv"].includes(ext)) {
    processExcelOrCsvFile(file);
  }
});

// AI Guide & CSV download
document.getElementById("btn-open-ai-guide")?.addEventListener("click", () => openModal("modal-ai-guide"));
document.getElementById("btn-copy-prompt")?.addEventListener("click", () => {
  copyText(document.getElementById("ai-prompt-text")?.textContent || "", "Prompt berhasil disalin.");
});
document.getElementById("btn-copy-continue-prompt")?.addEventListener("click", () => {
  copyText(document.getElementById("continue-prompt-text")?.textContent || "", "Prompt lanjutan disalin.");
});
document.getElementById("btn-download-csv-template")?.addEventListener("click", () => {
  const csv = `nomor,bidang,pertanyaan,gambar_soal,opsi_a,opsi_b,opsi_c,opsi_d,opsi_e,kunci_jawaban,pembahasan_umum,gambar_pembahasan,alasan_a,alasan_b,alasan_c,alasan_d,alasan_e
1,Neurologi,"Seorang laki-laki 25 tahun jatuh dan bergantung. Ditemukan claw hand dan ptosis.",,"Saturday night palsy","Klumpke palsy","Bell's palsy","Peroneal palsy","Erb palsy",B,"Cedera pleksus brakialis inferior C8-T1 menimbulkan Klumpke palsy.",,"Salah.","Benar.","Salah.","Salah.","Salah."`;
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "TEMPLATE_SOAL_UKMPPD.csv";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showToast("Template CSV diunduh.", "success");
});

// =============================================================================
// 11. FASE PENGERJAAN (CBT & MODE BELAJAR + ACAK SOAL/OPSI + MOBILE DRAWER)
// =============================================================================
function fisherYatesShuffle(arr) {
  const copy = arr.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

function buildShuffledSessionPack(sourcePack, shouldShuffle, savedShufflePlan = null) {
  const LETTERS = ["A", "B", "C", "D", "E"];
  const rawSoal = Array.isArray(sourcePack?.soal) ? sourcePack.soal : [];
  let plan = null;

  if (Array.isArray(savedShufflePlan) && savedShufflePlan.length === rawSoal.length) {
    plan = savedShufflePlan;
  } else {
    let indices = rawSoal.map((_, i) => i);
    if (shouldShuffle && indices.length > 1) {
      indices = fisherYatesShuffle(indices);
    }
    plan = indices.map((origIdx) => ({
      origIdx,
      optOrder: shouldShuffle ? fisherYatesShuffle(LETTERS) : LETTERS.slice()
    }));
  }

  const sessionPack = {
    pack_info: JSON.parse(JSON.stringify(sourcePack.pack_info || {})),
    soal: plan.map((entry, newIdx) => {
      const origQ = rawSoal[entry.origIdx] || rawSoal[newIdx];
      const q = JSON.parse(JSON.stringify(origQ));
      const optOrder = Array.isArray(entry.optOrder) && entry.optOrder.length === 5 ? entry.optOrder : LETTERS;
      const newOpsi = {};
      const newAlasan = {};
      const origKunci = String(origQ.kunci_jawaban || "A").toUpperCase();
      let newKunci = origKunci;

      LETTERS.forEach((newL, i) => {
        const oldL = optOrder[i];
        newOpsi[newL] = origQ.opsi?.[oldL] ?? "";
        if (origQ.alasan_opsi && origQ.alasan_opsi[oldL] !== undefined) {
          newAlasan[newL] = origQ.alasan_opsi[oldL];
        }
        if (origKunci === oldL) {
          newKunci = newL;
        }
      });

      q.nomor = newIdx + 1;
      q._origIdx = entry.origIdx;
      q._origNomor = origQ.nomor;
      q._optOrder = optOrder;
      q.opsi = newOpsi;
      q.alasan_opsi = newAlasan;
      q.kunci_jawaban = newKunci;
      return q;
    })
  };

  return { sessionPack, shufflePlan: plan, isShuffled: !!shouldShuffle };
}

(function initShuffleSetting() {
  const saved = safeStorage.getItem("ukmppd_shuffle_enabled");
  appState.shuffleEnabled = saved === null ? true : saved === "true";
  const cb = document.getElementById("setting-shuffle-mode");
  if (cb) {
    cb.checked = appState.shuffleEnabled;
    cb.addEventListener("change", (e) => {
      appState.shuffleEnabled = !!e.target.checked;
      safeStorage.setItem("ukmppd_shuffle_enabled", String(appState.shuffleEnabled));
    });
  }
})();

function startExam(pack, savedSnapshot = null) {
  appState.sourcePack = pack;
  const shouldShuffle = savedSnapshot && savedSnapshot.shuffleEnabled !== undefined
    ? !!savedSnapshot.shuffleEnabled
    : appState.shuffleEnabled;
  const built = buildShuffledSessionPack(pack, shouldShuffle, savedSnapshot?.shufflePlan || null);
  appState.activePack = built.sessionPack;
  appState.activeShufflePlan = built.shufflePlan;
  appState.isPaused = false;

  const count = appState.activePack.soal.length;
  if (savedSnapshot) {
    appState.examMode = savedSnapshot.examMode || appState.examMode;
    appState.durationMode = savedSnapshot.durationMode !== undefined ? savedSnapshot.durationMode : appState.durationMode;
    appState.currentQuestionIdx = Math.min(savedSnapshot.currentQuestionIdx || 0, count - 1);
    appState.answers = savedSnapshot.answers || {};
    appState.flags = savedSnapshot.flags || {};
    appState.eliminated = savedSnapshot.eliminated || {};
    appState.totalSeconds = savedSnapshot.totalSeconds || 0;
    appState.remainingSeconds = savedSnapshot.remainingSeconds || 0;
    appState.elapsedSeconds = savedSnapshot.elapsedSeconds || 0;
  } else {
    appState.currentQuestionIdx = 0;
    appState.answers = {};
    appState.flags = {};
    appState.eliminated = {};
    const secPerQ = appState.durationMode > 0 ? appState.durationMode : (pack.pack_info?.durasi_per_soal_detik || 60);
    if (appState.durationMode === 0 || appState.examMode === "study") {
      appState.totalSeconds = 0;
      appState.remainingSeconds = 0;
    } else {
      appState.totalSeconds = count * secPerQ;
      appState.remainingSeconds = appState.totalSeconds;
    }
    appState.elapsedSeconds = 0;
  }

  document.getElementById("exam-header-title").textContent = pack.pack_info?.judul || "Try Out UKMPPD";
  document.getElementById("exam-header-subtitle").textContent = appState.examMode === "study"
    ? `${count} Soal • Mode Belajar (Pembahasan Langsung)`
    : appState.durationMode === 0
      ? `${count} Soal • Tanpa Batas Waktu`
      : `${count} Soal • ${Math.max(1, Math.round(appState.totalSeconds / 60))} Menit`;

  document.getElementById("exam-mode-badge")?.classList.toggle("hidden", appState.examMode !== "study");
  document.getElementById("exam-shuffle-badge")?.classList.toggle("hidden", !built.isShuffled);

  buildExamNavGrids();
  renderExamQuestion(appState.currentQuestionIdx);
  startExamTimer();
  switchView("view-exam");
  persistActiveSession();
}

function buildExamNavGrids() {
  const desktopGrid = document.getElementById("exam-nav-grid");
  const mobileGrid = document.getElementById("mobile-exam-nav-grid");
  if (desktopGrid) desktopGrid.innerHTML = "";
  if (mobileGrid) mobileGrid.innerHTML = "";

  appState.activePack.soal.forEach((q, idx) => {
    const createBtn = (prefix, closeDrawer) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.id = `${prefix}-${idx}`;
      btn.textContent = q.nomor;
      btn.className = "h-9 rounded-xl text-xs font-bold border transition cursor-pointer tabular-nums flex items-center justify-center";
      btn.addEventListener("click", () => {
        renderExamQuestion(idx);
        if (closeDrawer) closeModal("mobile-nav-drawer");
      });
      return btn;
    };
    if (desktopGrid) desktopGrid.appendChild(createBtn("exam-nav-btn", false));
    if (mobileGrid) mobileGrid.appendChild(createBtn("m-exam-nav-btn", true));
  });

  syncExamNavStyles();
}

function syncExamNavStyles() {
  const pack = appState.activePack;
  if (!pack) return;

  let answeredCount = 0;
  let flaggedCount = 0;
  let emptyCount = 0;

  pack.soal.forEach((q, idx) => {
    const isCurrent = idx === appState.currentQuestionIdx;
    const isFlagged = !!appState.flags[q.nomor];
    const isAnswered = !!appState.answers[q.nomor];

    if (isFlagged) flaggedCount++;
    else if (isAnswered) answeredCount++;
    else emptyCount++;

    let base = "h-9 rounded-xl text-xs font-bold border transition cursor-pointer tabular-nums flex items-center justify-center ";
    if (isFlagged) {
      base += "bg-amber-400 text-slate-950 border-amber-500 ";
    } else if (isAnswered) {
      if (appState.examMode === "study") {
        const isCorrect = appState.answers[q.nomor] === q.kunci_jawaban;
        base += isCorrect ? "bg-emerald-600 text-white border-emerald-600 " : "bg-rose-600 text-white border-rose-600 ";
      } else {
        base += "bg-teal-600 text-white border-teal-600 ";
      }
    } else {
      base += "bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 ";
    }
    if (isCurrent) base += "ring-2 ring-blue-600 ring-offset-1 dark:ring-offset-slate-900 ";

    const dBtn = document.getElementById(`exam-nav-btn-${idx}`);
    const mBtn = document.getElementById(`m-exam-nav-btn-${idx}`);
    if (dBtn) dBtn.className = base;
    if (mBtn) mBtn.className = base;
  });

  // Update desktop & mobile counters
  const total = pack.soal.length || 1;
  const pct = Math.round(((answeredCount + flaggedCount) / total) * 100);
  const bar = document.getElementById("exam-progress-bar");
  if (bar) bar.style.width = `${pct}%`;

  ["", "m-"].forEach((prefix) => {
    const a = document.getElementById(`${prefix}count-answered`);
    const f = document.getElementById(`${prefix}count-flagged`);
    const e = document.getElementById(`${prefix}count-empty`);
    if (a) a.textContent = String(answeredCount);
    if (f) f.textContent = String(flaggedCount);
    if (e) e.textContent = String(emptyCount);
  });
}

function renderExamQuestion(idx) {
  appState.currentQuestionIdx = idx;
  const q = appState.activePack.soal[idx];
  const total = appState.activePack.soal.length;

  document.getElementById("exam-q-counter").textContent = `${q.nomor} / ${total}`;
  document.getElementById("mobile-nav-counter").textContent = `${q.nomor}/${total}`;
  document.getElementById("exam-q-category").textContent = q.bidang || "Umum";

  // Show "Learn" (Ask Gemini) button ONLY in Mode Belajar
  const learnGeminiBtn = document.getElementById("btn-exam-learn-gemini");
  if (learnGeminiBtn) {
    if (appState.examMode === "study") {
      learnGeminiBtn.classList.remove("hidden");
      learnGeminiBtn.classList.add("inline-flex");
    } else {
      learnGeminiBtn.classList.add("hidden");
      learnGeminiBtn.classList.remove("inline-flex");
      closeGeminiLearnSidebar();
    }
  }
  // Auto-update Gemini sidebar prompt if already open
  if (typeof refreshGeminiLearnPromptIfOpen === "function") {
    refreshGeminiLearnPromptIfOpen();
  }

  const qTextEl = document.getElementById("exam-q-text");
  qTextEl.textContent = q.pertanyaan;
  qTextEl.style.fontSize = `${appState.fontSizePx}px`;

  // Question Image
  const imgWrap = document.getElementById("exam-q-image-wrapper");
  const imgEl = document.getElementById("exam-q-image");
  if (q.gambar_soal) {
    imgEl.src = q.gambar_soal;
    imgWrap.classList.remove("hidden");
  } else {
    imgEl.src = "";
    imgWrap.classList.add("hidden");
  }

  // Flag Button (Desktop & Mobile)
  const flagged = !!appState.flags[q.nomor];
  const flagBtn = document.getElementById("btn-toggle-flag");
  const mFlagBtn = document.getElementById("btn-mobile-flag");
  if (flagBtn) {
    flagBtn.className = flagged
      ? "hidden lg:inline-flex items-center gap-1 rounded-lg border border-amber-400 bg-amber-100 dark:bg-amber-900/50 text-amber-900 dark:text-amber-200 text-xs font-bold px-2.5 py-1.5 transition cursor-pointer"
      : "hidden lg:inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-amber-50 dark:hover:bg-amber-950/40 text-slate-700 dark:text-slate-200 text-xs font-semibold px-2.5 py-1.5 transition cursor-pointer";
    const fl = document.getElementById("flag-label");
    if (fl) fl.textContent = flagged ? "Ragu ✓" : "Ragu";
  }
  if (mFlagBtn) {
    mFlagBtn.className = flagged
      ? "min-h-[44px] rounded-xl border border-amber-400 bg-amber-100 dark:bg-amber-900/60 text-amber-900 dark:text-amber-200 text-xs font-bold flex items-center justify-center gap-1 cursor-pointer active:scale-95 transition"
      : "min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center justify-center gap-1 cursor-pointer active:scale-95 transition";
  }

  // Options A - E with Strike-through Elimination & Study Mode Feedback
  const optsContainer = document.getElementById("exam-q-options");
  optsContainer.innerHTML = "";
  const selectedKey = appState.answers[q.nomor];
  const isStudyAnswered = appState.examMode === "study" && !!selectedKey;
  const elimMap = appState.eliminated[q.nomor] || {};

  ["A", "B", "C", "D", "E"].forEach((key) => {
    if (!q.opsi || q.opsi[key] === undefined) return;
    const isSelected = selectedKey === key;
    const isEliminated = !!elimMap[key];
    const isKey = key === q.kunci_jawaban;

    let wrapperStyle = "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-teal-500/70";
    let badgeStyle = "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300";

    if (isStudyAnswered) {
      if (isKey) {
        wrapperStyle = "border-2 border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/40";
        badgeStyle = "bg-emerald-600 text-white";
      } else if (isSelected && !isKey) {
        wrapperStyle = "border-2 border-rose-500 bg-rose-50/70 dark:bg-rose-950/40";
        badgeStyle = "bg-rose-600 text-white";
      }
    } else if (isSelected) {
      wrapperStyle = "border-2 border-teal-600 bg-teal-50/70 dark:bg-teal-950/40";
      badgeStyle = "bg-teal-600 text-white";
    }

    const row = document.createElement("div");
    row.className = `exam-option-card rounded-2xl border ${wrapperStyle} flex items-stretch overflow-hidden ${isEliminated ? "option-eliminated" : ""}`;

    row.innerHTML = `
      <button type="button" class="opt-select-btn flex-1 text-left px-3.5 sm:px-4 py-3 sm:py-3.5 flex items-start gap-3 cursor-pointer">
        <span class="w-6 h-6 rounded-full text-xs font-extrabold flex items-center justify-center shrink-0 mt-0.5 ${badgeStyle}">${key}</span>
        <span class="option-text text-slate-800 dark:text-slate-100 leading-snug ${isSelected ? "font-semibold" : ""}" style="font-size:${appState.fontSizePx}px">${q.opsi[key]}</span>
      </button>
      <button type="button" class="opt-elim-btn px-3 text-slate-400 hover:text-rose-500 dark:hover:text-rose-400 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition cursor-pointer text-sm shrink-0 border-l border-slate-100 dark:border-slate-800" title="Coret / eliminasi opsi ini">
        ⊘
      </button>
    `;

    // Select option
    row.querySelector(".opt-select-btn")?.addEventListener("click", () => {
      appState.answers[q.nomor] = key;
      if (appState.eliminated[q.nomor]?.[key]) delete appState.eliminated[q.nomor][key];
      persistActiveSession();
      renderExamQuestion(appState.currentQuestionIdx);

      const autoNextDesktop = document.getElementById("toggle-autonext")?.checked;
      if (appState.examMode === "cbt" && autoNextDesktop && appState.currentQuestionIdx < total - 1) {
        setTimeout(() => renderExamQuestion(appState.currentQuestionIdx + 1), 180);
      }
    });

    // Strike-through toggle (click icon or right-click row)
    const toggleElim = (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      if (!appState.eliminated[q.nomor]) appState.eliminated[q.nomor] = {};
      appState.eliminated[q.nomor][key] = !appState.eliminated[q.nomor][key];
      persistActiveSession();
      renderExamQuestion(appState.currentQuestionIdx);
    };
    row.querySelector(".opt-elim-btn")?.addEventListener("click", toggleElim);
    row.addEventListener("contextmenu", toggleElim);

    optsContainer.appendChild(row);
  });

  // Render Instant Feedback Panel (Mode Belajar)
  const studyBox = document.getElementById("study-instant-feedback");
  if (studyBox) {
    if (isStudyAnswered) {
      const isRight = selectedKey === q.kunci_jawaban;
      const badge = document.getElementById("study-feedback-badge");
      badge.textContent = isRight ? `✓ Benar (${selectedKey})` : `✕ Salah (Kunci: ${q.kunci_jawaban})`;
      badge.className = isRight
        ? "text-xs font-bold px-2.5 py-1 rounded-full bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-200"
        : "text-xs font-bold px-2.5 py-1 rounded-full bg-rose-100 dark:bg-rose-900/60 text-rose-800 dark:text-rose-200";

      document.getElementById("study-feedback-text").textContent = q.pembahasan_umum || "Tidak ada pembahasan.";
      const fImgWrap = document.getElementById("study-feedback-img-wrap");
      const fImg = document.getElementById("study-feedback-img");
      if (q.gambar_pembahasan) {
        fImg.src = q.gambar_pembahasan;
        fImgWrap.classList.remove("hidden");
      } else {
        fImgWrap.classList.add("hidden");
      }

      const reasonsEl = document.getElementById("study-feedback-reasons");
      reasonsEl.innerHTML = ["A", "B", "C", "D", "E"]
        .filter((k) => q.alasan_opsi?.[k])
        .map((k) => `<div class="text-xs text-slate-700 dark:text-slate-300 leading-relaxed"><strong class="${k === q.kunci_jawaban ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-500'}">${k}:</strong> ${q.alasan_opsi[k]}</div>`)
        .join("");

      studyBox.classList.remove("hidden");
    } else {
      studyBox.classList.add("hidden");
    }
  }

  // Prev / Next state (Desktop & Mobile)
  const isFirst = idx === 0;
  const isLast = idx === total - 1;
  const dPrev = document.getElementById("btn-q-prev");
  const dNext = document.getElementById("btn-q-next");
  const mPrev = document.getElementById("btn-mobile-prev");
  const mNext = document.getElementById("btn-mobile-next");

  if (dPrev) dPrev.disabled = isFirst;
  if (mPrev) mPrev.disabled = isFirst;
  if (dNext) dNext.textContent = isLast ? "Selesai & Kumpulkan ✓" : "Selanjutnya →";
  if (mNext) mNext.textContent = isLast ? "Selesai ✓" : "Next →";

  syncExamNavStyles();
  persistActiveSession();
}

function goPrevQuestion() {
  if (appState.currentQuestionIdx > 0) renderExamQuestion(appState.currentQuestionIdx - 1);
}
function goNextQuestion() {
  const total = appState.activePack?.soal?.length || 0;
  if (appState.currentQuestionIdx < total - 1) renderExamQuestion(appState.currentQuestionIdx + 1);
  else openConfirmFinishModal();
}
function toggleCurrentFlag() {
  const q = appState.activePack?.soal?.[appState.currentQuestionIdx];
  if (!q) return;
  appState.flags[q.nomor] = !appState.flags[q.nomor];
  persistActiveSession();
  renderExamQuestion(appState.currentQuestionIdx);
}

document.getElementById("btn-q-prev")?.addEventListener("click", goPrevQuestion);
document.getElementById("btn-q-next")?.addEventListener("click", goNextQuestion);
document.getElementById("btn-mobile-prev")?.addEventListener("click", goPrevQuestion);
document.getElementById("btn-mobile-next")?.addEventListener("click", goNextQuestion);
document.getElementById("btn-toggle-flag")?.addEventListener("click", toggleCurrentFlag);
document.getElementById("btn-mobile-flag")?.addEventListener("click", toggleCurrentFlag);

// Sync desktop & mobile Auto-Next checkboxes
const autoNextDesktopEl = document.getElementById("toggle-autonext");
const autoNextMobileEl = document.getElementById("toggle-autonext-mobile");
autoNextDesktopEl?.addEventListener("change", () => {
  if (autoNextMobileEl) autoNextMobileEl.checked = autoNextDesktopEl.checked;
});
autoNextMobileEl?.addEventListener("change", () => {
  if (autoNextDesktopEl) autoNextDesktopEl.checked = autoNextMobileEl.checked;
});

// Mobile Nav Drawer
document.getElementById("btn-mobile-open-nav")?.addEventListener("click", () => openModal("mobile-nav-drawer"));
document.getElementById("btn-close-mobile-nav")?.addEventListener("click", () => closeModal("mobile-nav-drawer"));
document.getElementById("mobile-nav-drawer")?.addEventListener("click", (e) => {
  if (e.target.id === "mobile-nav-drawer") closeModal("mobile-nav-drawer");
});

// Touch Swipe Left / Right on Question Card (Android UX)
(function initTouchSwipe() {
  const card = document.getElementById("exam-question-card");
  if (!card) return;
  let touchStartX = 0;
  let touchStartY = 0;

  card.addEventListener("touchstart", (e) => {
    touchStartX = e.changedTouches[0].screenX;
    touchStartY = e.changedTouches[0].screenY;
  }, { passive: true });

  card.addEventListener("touchend", (e) => {
    const dx = e.changedTouches[0].screenX - touchStartX;
    const dy = e.changedTouches[0].screenY - touchStartY;
    // Trigger only on intentional horizontal swipe (> 70px and mostly horizontal)
    if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.6) {
      if (dx < 0) goNextQuestion();
      else goPrevQuestion();
    }
  }, { passive: true });
})();

// Exam Back to Dashboard (auto-saved!)
document.getElementById("btn-exam-back-confirm")?.addEventListener("click", () => {
  clearInterval(appState.timerId);
  persistActiveSession();
  renderDashboard();
  checkSavedSessionBanner();
  switchView("view-dashboard");
  showToast("Progres ujian disimpan otomatis. Anda dapat melanjutkannya kapan saja.", "info");
});

// Exam Edit Current Question
document.getElementById("btn-exam-edit-q")?.addEventListener("click", () => {
  if (appState.activePack) {
    openSingleQuestionEditModal(appState.activePack, appState.currentQuestionIdx, () => {
      renderExamQuestion(appState.currentQuestionIdx);
    });
  }
});

// Font size & Lab modal
document.getElementById("btn-font-plus")?.addEventListener("click", () => {
  if (appState.fontSizePx < 22) {
    appState.fontSizePx += 2;
    renderExamQuestion(appState.currentQuestionIdx);
  }
});
document.getElementById("btn-font-minus")?.addEventListener("click", () => {
  if (appState.fontSizePx > 13) {
    appState.fontSizePx -= 2;
    renderExamQuestion(appState.currentQuestionIdx);
  }
});
// =============================================================================
// 11B. NILAI NORMAL LAB (SEARCH + KATEGORI) & KALKULATOR STANDAR / KLINIS
// =============================================================================
let activeLabCat = "ALL";

function openLabModal() {
  const input = document.getElementById("lab-search-input");
  if (input) input.value = "";
  activeLabCat = "ALL";
  updateLabCatPills();
  filterLabRows();
  openModal("modal-lab");
}

function updateLabCatPills() {
  document.querySelectorAll(".lab-cat-pill").forEach((pill) => {
    const isActive = pill.getAttribute("data-lab-cat") === activeLabCat;
    pill.className = isActive
      ? "lab-cat-pill shrink-0 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-teal-600 text-white cursor-pointer"
      : "lab-cat-pill shrink-0 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer";
  });
}

function filterLabRows() {
  const keyword = (document.getElementById("lab-search-input")?.value || "").toLowerCase().trim();
  document.querySelectorAll("#lab-table-body .lab-group").forEach((group) => {
    const groupCat = group.getAttribute("data-group");
    const catMatch = activeLabCat === "ALL" || groupCat === activeLabCat;
    let visibleCount = 0;

    group.querySelectorAll(".lab-row").forEach((row) => {
      const textMatch = !keyword || row.textContent.toLowerCase().includes(keyword);
      const show = catMatch && textMatch;
      row.classList.toggle("hidden", !show);
      if (show) visibleCount++;
    });

    group.classList.toggle("hidden", visibleCount === 0);
  });
}

document.getElementById("btn-open-lab")?.addEventListener("click", openLabModal);
document.getElementById("btn-dash-open-lab")?.addEventListener("click", openLabModal);
document.getElementById("lab-search-input")?.addEventListener("input", filterLabRows);
document.querySelectorAll(".lab-cat-pill").forEach((pill) => {
  pill.addEventListener("click", () => {
    activeLabCat = pill.getAttribute("data-lab-cat") || "ALL";
    updateLabCatPills();
    filterLabRows();
  });
});

// --- Kalkulator Modal Open & Tab Switching ---
function openCalculatorModal() {
  openModal("modal-calculator");
  renderMedCalcInputs();
}

document.getElementById("btn-open-calc")?.addEventListener("click", openCalculatorModal);
document.getElementById("btn-dash-open-calc")?.addEventListener("click", openCalculatorModal);

function switchCalcTab(tab) {
  const stdBtn = document.getElementById("tab-btn-calc-std");
  const medBtn = document.getElementById("tab-btn-calc-med");
  const stdBox = document.getElementById("tab-content-calc-std");
  const medBox = document.getElementById("tab-content-calc-med");
  const active = "py-2.5 border-b-2 border-teal-600 text-teal-700 dark:text-teal-400 cursor-pointer";
  const idle = "py-2.5 border-b-2 border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white cursor-pointer";

  if (stdBtn) stdBtn.className = tab === "std" ? active : idle;
  if (medBtn) medBtn.className = tab === "med" ? active : idle;
  stdBox?.classList.toggle("hidden", tab !== "std");
  medBox?.classList.toggle("hidden", tab !== "med");
}

document.getElementById("tab-btn-calc-std")?.addEventListener("click", () => switchCalcTab("std"));
document.getElementById("tab-btn-calc-med")?.addEventListener("click", () => switchCalcTab("med"));

// --- Kalkulator Standar Engine ---
const calcState = {
  current: "0",
  previous: null,
  operator: null,
  resetNext: false
};

function updateCalcUI() {
  const disp = document.getElementById("calc-display");
  const expr = document.getElementById("calc-expr");
  if (disp) disp.textContent = calcState.current;
  if (expr) {
    const opSymbol = { "/": "÷", "*": "×", "-": "−", "+": "+" }[calcState.operator] || "";
    expr.textContent = calcState.previous !== null && calcState.operator ? `${calcState.previous} ${opSymbol}` : "";
  }
}

function computeCalc(a, b, op) {
  const x = parseFloat(a);
  const y = parseFloat(b);
  if (isNaN(x) || isNaN(y)) return "0";
  let res = 0;
  if (op === "+") res = x + y;
  else if (op === "-") res = x - y;
  else if (op === "*") res = x * y;
  else if (op === "/") res = y === 0 ? NaN : x / y;
  if (!isFinite(res)) return "Error";
  return String(Number(res.toFixed(8)));
}

function handleCalcInput(val) {
  if (val === "C") {
    calcState.current = "0";
    calcState.previous = null;
    calcState.operator = null;
    calcState.resetNext = false;
  } else if (val === "BS") {
    if (calcState.resetNext || calcState.current === "Error") {
      calcState.current = "0";
      calcState.resetNext = false;
    } else {
      calcState.current = calcState.current.length > 1 ? calcState.current.slice(0, -1) : "0";
    }
  } else if (val === "SIGN") {
    if (calcState.current !== "0" && calcState.current !== "Error") {
      calcState.current = calcState.current.startsWith("-") ? calcState.current.slice(1) : "-" + calcState.current;
    }
  } else if (val === "%") {
    const n = parseFloat(calcState.current);
    if (!isNaN(n)) calcState.current = String(Number((n / 100).toFixed(8)));
  } else if (["+", "-", "*", "/"].includes(val)) {
    if (calcState.operator && !calcState.resetNext && calcState.previous !== null) {
      calcState.current = computeCalc(calcState.previous, calcState.current, calcState.operator);
    }
    calcState.previous = calcState.current;
    calcState.operator = val;
    calcState.resetNext = true;
  } else if (val === "=") {
    if (calcState.operator && calcState.previous !== null) {
      calcState.current = computeCalc(calcState.previous, calcState.current, calcState.operator);
      calcState.previous = null;
      calcState.operator = null;
      calcState.resetNext = true;
    }
  } else if (val === ".") {
    if (calcState.resetNext) {
      calcState.current = "0.";
      calcState.resetNext = false;
    } else if (!calcState.current.includes(".")) {
      calcState.current += ".";
    }
  } else if (/^\d$/.test(val)) {
    if (calcState.resetNext || calcState.current === "0" || calcState.current === "Error") {
      calcState.current = val;
      calcState.resetNext = false;
    } else if (calcState.current.length < 14) {
      calcState.current += val;
    }
  }
  updateCalcUI();
}

document.querySelectorAll("[data-calc]").forEach((btn) => {
  btn.addEventListener("click", () => handleCalcInput(btn.getAttribute("data-calc")));
});

window.addEventListener("keydown", (e) => {
  const calcModal = document.getElementById("modal-calculator");
  const stdTab = document.getElementById("tab-content-calc-std");
  if (!calcModal || calcModal.classList.contains("hidden") || stdTab?.classList.contains("hidden")) return;
  if (["INPUT", "SELECT", "TEXTAREA"].includes(e.target.tagName)) return;

  if (/^\d$/.test(e.key) || [".", "+", "-", "*", "/", "%"].includes(e.key)) {
    e.preventDefault();
    handleCalcInput(e.key);
  } else if (e.key === "Enter" || e.key === "=") {
    e.preventDefault();
    handleCalcInput("=");
  } else if (e.key === "Backspace") {
    e.preventDefault();
    handleCalcInput("BS");
  } else if (e.key === "Escape") {
    closeModal("modal-calculator");
  } else if (e.key.toLowerCase() === "c") {
    handleCalcInput("C");
  }
});

// --- Kalkulator Klinis UKMPPD ---
const MED_CALC_SCHEMAS = {
  bmi: {
    fields: [
      { id: "mc-bb", label: "Berat Badan (kg)", placeholder: "Contoh: 65" },
      { id: "mc-tb", label: "Tinggi Badan (cm)", placeholder: "Contoh: 168" }
    ],
    calc: (v) => {
      if (!v["mc-bb"] || !v["mc-tb"]) return null;
      const m = v["mc-tb"] / 100;
      const bmi = v["mc-bb"] / (m * m);
      let cat = "Normal (18,5 – 22,9)";
      if (bmi < 18.5) cat = "Underweight (< 18,5)";
      else if (bmi < 23) cat = "Normal (18,5 – 22,9)";
      else if (bmi < 25) cat = "Overweight / Berisiko (23 – 24,9)";
      else if (bmi < 30) cat = "Obesitas Derajat I (25 – 29,9)";
      else cat = "Obesitas Derajat II (≥ 30)";
      return { main: `${bmi.toFixed(2)} kg/m²`, detail: `Klasifikasi Asia-Pasifik: ${cat}` };
    }
  },
  map: {
    fields: [
      { id: "mc-tds", label: "Tekanan Darah Sistolik (mmHg)", placeholder: "Contoh: 120" },
      { id: "mc-tdd", label: "Tekanan Darah Diastolik (mmHg)", placeholder: "Contoh: 80" }
    ],
    calc: (v) => {
      if (!v["mc-tds"] || !v["mc-tdd"]) return null;
      const map = (v["mc-tds"] + 2 * v["mc-tdd"]) / 3;
      const note = map < 65 ? "Hipotensi / risiko hipoperfusi organ (< 65 mmHg)" : map <= 100 ? "Normal (65 – 100 mmHg)" : "Meningkat (> 100 mmHg)";
      return { main: `${map.toFixed(1)} mmHg`, detail: `Rumus: (TDS + 2×TDD) / 3 • ${note}` };
    }
  },
  parkland: {
    fields: [
      { id: "mc-bb", label: "Berat Badan (kg)", placeholder: "Contoh: 60" },
      { id: "mc-tbsa", label: "Luas Luka Bakar (% TBSA)", placeholder: "Contoh: 30" }
    ],
    calc: (v) => {
      if (!v["mc-bb"] || !v["mc-tbsa"]) return null;
      const total = 4 * v["mc-bb"] * v["mc-tbsa"];
      const first8 = total / 2;
      const next16 = total / 2;
      return {
        main: `${Math.round(total).toLocaleString("id-ID")} mL / 24 jam`,
        detail: `8 jam I: ${Math.round(first8)} mL (${Math.round(first8 / 8)} mL/jam) • 16 jam II: ${Math.round(next16)} mL (${Math.round(next16 / 16)} mL/jam)`
      };
    }
  },
  infus: {
    fields: [
      { id: "mc-vol", label: "Volume Cairan (mL)", placeholder: "Contoh: 500" },
      { id: "mc-jam", label: "Lama Pemberian (jam)", placeholder: "Contoh: 8" },
      { id: "mc-ft", label: "Faktor Tetes", type: "select", options: [{ v: 20, t: "Makro (20 tts/mL)" }, { v: 60, t: "Mikro / Anak (60 tts/mL)" }, { v: 15, t: "Blood Set (15 tts/mL)" }] }
    ],
    calc: (v) => {
      if (!v["mc-vol"] || !v["mc-jam"]) return null;
      const tpm = (v["mc-vol"] * (v["mc-ft"] || 20)) / (v["mc-jam"] * 60);
      return { main: `${Math.round(tpm)} tpm`, detail: `Tepatnya ${tpm.toFixed(1)} tetes/menit • Kecepatan: ${(v["mc-vol"] / v["mc-jam"]).toFixed(1)} mL/jam` };
    }
  },
  egfr: {
    fields: [
      { id: "mc-usia", label: "Usia (tahun)", placeholder: "Contoh: 55" },
      { id: "mc-bb", label: "Berat Badan (kg)", placeholder: "Contoh: 60" },
      { id: "mc-cr", label: "Kreatinin Serum (mg/dL)", placeholder: "Contoh: 1.8" },
      { id: "mc-sex", label: "Jenis Kelamin", type: "select", options: [{ v: 1, t: "Laki-laki (× 1,0)" }, { v: 0.85, t: "Perempuan (× 0,85)" }] }
    ],
    calc: (v) => {
      if (!v["mc-usia"] || !v["mc-bb"] || !v["mc-cr"]) return null;
      const crcl = ((140 - v["mc-usia"]) * v["mc-bb"] * (v["mc-sex"] || 1)) / (72 * v["mc-cr"]);
      let stg = "G1 (≥ 90)";
      if (crcl < 15) stg = "G5 — Gagal Ginjal Terminal (< 15)";
      else if (crcl < 30) stg = "G4 — Penurunan Berat (15 – 29)";
      else if (crcl < 45) stg = "G3b — Sedang-Berat (30 – 44)";
      else if (crcl < 60) stg = "G3a — Ringan-Sedang (45 – 59)";
      else if (crcl < 90) stg = "G2 — Penurunan Ringan (60 – 89)";
      return { main: `${crcl.toFixed(1)} mL/mnt`, detail: `Cockcroft-Gault • Kategori CKD: ${stg}` };
    }
  },
  na_corr: {
    fields: [
      { id: "mc-na", label: "Natrium Terukur (mEq/L)", placeholder: "Contoh: 128" },
      { id: "mc-gds", label: "Glukosa Darah / GDS (mg/dL)", placeholder: "Contoh: 450" }
    ],
    calc: (v) => {
      if (!v["mc-na"] || !v["mc-gds"]) return null;
      const corr = v["mc-na"] + 0.016 * (v["mc-gds"] - 100);
      return { main: `${corr.toFixed(1)} mEq/L`, detail: `Rumus Katz: Na + 0,016 × (GDS - 100) • Normal: 135–145 mEq/L` };
    }
  },
  ag: {
    fields: [
      { id: "mc-na", label: "Natrium / Na+ (mEq/L)", placeholder: "Contoh: 140" },
      { id: "mc-cl", label: "Klorida / Cl- (mEq/L)", placeholder: "Contoh: 102" },
      { id: "mc-hco3", label: "Bikarbonat / HCO3- (mEq/L)", placeholder: "Contoh: 14" }
    ],
    calc: (v) => {
      if (!v["mc-na"] || !v["mc-cl"] || !v["mc-hco3"]) return null;
      const ag = v["mc-na"] - (v["mc-cl"] + v["mc-hco3"]);
      const note = ag > 12 ? "High Anion Gap (> 12 mEq/L — misal KAD, Laktat, Uremia)" : ag >= 8 ? "Normal Anion Gap (8 – 12 mEq/L)" : "Rendah (< 8 mEq/L)";
      return { main: `${ag.toFixed(1)} mEq/L`, detail: `Rumus: Na - (Cl + HCO3) • ${note}` };
    }
  }
};

function renderMedCalcInputs() {
  const key = document.getElementById("med-calc-select")?.value || "bmi";
  const schema = MED_CALC_SCHEMAS[key];
  const container = document.getElementById("med-calc-inputs");
  if (!schema || !container) return;

  container.innerHTML = "";
  schema.fields.forEach((f) => {
    const wrap = document.createElement("div");
    if (f.type === "select") {
      wrap.innerHTML = `
        <label for="${f.id}" class="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">${f.label}</label>
        <select id="${f.id}" class="med-calc-field w-full px-3.5 py-2 text-sm rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white">
          ${f.options.map((o) => `<option value="${o.v}">${o.t}</option>`).join("")}
        </select>
      `;
    } else {
      wrap.innerHTML = `
        <label for="${f.id}" class="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">${f.label}</label>
        <input type="number" step="any" id="${f.id}" placeholder="${f.placeholder || ""}" class="med-calc-field w-full px-3.5 py-2 text-sm rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40" />
      `;
    }
    container.appendChild(wrap);
  });

  container.querySelectorAll(".med-calc-field").forEach((el) => {
    el.addEventListener("input", computeMedCalc);
    el.addEventListener("change", computeMedCalc);
  });
  computeMedCalc();
}

function computeMedCalc() {
  const key = document.getElementById("med-calc-select")?.value || "bmi";
  const schema = MED_CALC_SCHEMAS[key];
  if (!schema) return;
  const vals = {};
  schema.fields.forEach((f) => {
    const el = document.getElementById(f.id);
    vals[f.id] = el ? parseFloat(el.value) : NaN;
  });
  const res = schema.calc(vals);
  const outEl = document.getElementById("med-calc-output");
  const detEl = document.getElementById("med-calc-detail");
  if (res) {
    outEl.textContent = res.main;
    detEl.textContent = res.detail;
  } else {
    outEl.textContent = "-";
    detEl.textContent = "Masukkan seluruh nilai untuk menghitung otomatis.";
  }
}

document.getElementById("med-calc-select")?.addEventListener("change", renderMedCalcInputs);

// Timer
function startExamTimer() {
  clearInterval(appState.timerId);
  const timerBox = document.getElementById("exam-timer-box");
  const wrapper = document.getElementById("exam-timer-wrapper");

  if (appState.durationMode === 0 || appState.examMode === "study") {
    timerBox.textContent = formatMS(appState.elapsedSeconds);
    wrapper.classList.remove("bg-rose-900", "border-rose-600", "animate-pulse");
    wrapper.classList.add("bg-slate-900", "dark:bg-slate-800", "border-slate-700");

    appState.timerId = setInterval(() => {
      if (appState.isPaused) return;
      appState.elapsedSeconds += 1;
      timerBox.textContent = formatMS(appState.elapsedSeconds);
      if (appState.elapsedSeconds % 5 === 0) persistActiveSession();
    }, 1000);
    return;
  }

  timerBox.textContent = formatHMS(appState.remainingSeconds);

  appState.timerId = setInterval(() => {
    if (appState.isPaused) return;
    appState.remainingSeconds -= 1;
    appState.elapsedSeconds += 1;
    timerBox.textContent = formatHMS(appState.remainingSeconds);

    if (appState.elapsedSeconds % 5 === 0) persistActiveSession();

    if (appState.remainingSeconds <= 300) {
      wrapper.classList.remove("bg-slate-900", "dark:bg-slate-800", "border-slate-700");
      wrapper.classList.add("bg-rose-900", "border-rose-500", "animate-pulse");
    } else {
      wrapper.classList.add("bg-slate-900", "dark:bg-slate-800", "border-slate-700");
      wrapper.classList.remove("bg-rose-900", "border-rose-500", "animate-pulse");
    }

    if (appState.remainingSeconds <= 0) {
      clearInterval(appState.timerId);
      showToast("Waktu habis! Masuk ke halaman pembahasan.", "info");
      finalizeExamToReview();
    }
  }, 1000);
}

document.getElementById("btn-exam-pause")?.addEventListener("click", () => {
  appState.isPaused = true;
  persistActiveSession();
  openModal("modal-pause");
});
document.getElementById("btn-resume-exam")?.addEventListener("click", () => {
  appState.isPaused = false;
  closeModal("modal-pause");
});

function openConfirmFinishModal() {
  const total = appState.activePack.soal.length;
  const answered = Object.keys(appState.answers).length;
  const empty = total - answered;
  const desc = document.getElementById("confirm-finish-desc");
  desc.innerHTML = empty > 0
    ? `Anda telah menjawab <strong>${answered}</strong> dari <strong>${total}</strong> soal (<span class="text-rose-600 dark:text-rose-400 font-bold">${empty} belum dijawab</span>). Kumpulkan sekarang dan lihat pembahasan?`
    : `Seluruh <strong>${total}</strong> soal telah dijawab. Kumpulkan sekarang dan lihat hasil pembahasan?`;
  openModal("modal-confirm-finish");
}

document.getElementById("btn-exam-finish")?.addEventListener("click", openConfirmFinishModal);
document.getElementById("btn-cancel-finish")?.addEventListener("click", () => closeModal("modal-confirm-finish"));
document.getElementById("btn-do-finish")?.addEventListener("click", () => {
  closeModal("modal-confirm-finish");
  finalizeExamToReview();
});

// Keyboard shortcuts
window.addEventListener("keydown", (e) => {
  const examView = document.getElementById("view-exam");
  if (!examView || examView.classList.contains("hidden")) return;
  if (["INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName)) return;
  if (
    !document.getElementById("modal-single-question-edit")?.classList.contains("hidden") ||
    !document.getElementById("modal-calculator")?.classList.contains("hidden") ||
    !document.getElementById("modal-lab")?.classList.contains("hidden")
  ) return;

  const key = e.key.toUpperCase();
  const q = appState.activePack?.soal?.[appState.currentQuestionIdx];
  if (!q) return;

  if (["A", "B", "C", "D", "E"].includes(key) && q.opsi?.[key] !== undefined) {
    e.preventDefault();
    appState.answers[q.nomor] = key;
    persistActiveSession();
    renderExamQuestion(appState.currentQuestionIdx);
    const autoNext = document.getElementById("toggle-autonext")?.checked;
    if (appState.examMode === "cbt" && autoNext && appState.currentQuestionIdx < appState.activePack.soal.length - 1) {
      setTimeout(() => renderExamQuestion(appState.currentQuestionIdx + 1), 180);
    }
  } else if (key === "F") {
    e.preventDefault();
    toggleCurrentFlag();
  } else if (e.key === "ArrowRight" || key === "N") {
    e.preventDefault();
    goNextQuestion();
  } else if (e.key === "ArrowLeft" || key === "P") {
    e.preventDefault();
    goPrevQuestion();
  }
});

// =============================================================================
// 12. FASE PEMBAHASAN & HASIL (+ LATIH ULANG SOAL SALAH)
// =============================================================================
let lastWrongQuestions = [];

function finalizeExamToReview() {
  clearInterval(appState.timerId);
  clearSavedSession();

  const pack = appState.activePack;
  let correct = 0;
  let wrong = 0;
  let empty = 0;
  const topicStats = {};
  lastWrongQuestions = [];

  pack.soal.forEach((q) => {
    const bidang = q.bidang || "Umum";
    if (!topicStats[bidang]) topicStats[bidang] = { total: 0, correct: 0 };
    topicStats[bidang].total += 1;

    const userAns = appState.answers[q.nomor];
    if (!userAns) {
      empty += 1;
      lastWrongQuestions.push(q);
    } else if (userAns === q.kunci_jawaban) {
      correct += 1;
      topicStats[bidang].correct += 1;
    } else {
      wrong += 1;
      lastWrongQuestions.push(q);
    }
  });

  const total = pack.soal.length || 1;
  const scoreNum = (correct / total) * 100;
  const scoreFormatted = scoreNum.toFixed(2);

  if (pack.pack_info?.id && !pack.pack_info.id.startsWith("retry-wrong-")) {
    try {
      safeStorage.setItem(
        `ukmppd_result_${pack.pack_info.id}`,
        JSON.stringify({
          score: scoreFormatted,
          date: new Date().toLocaleDateString("id-ID", { day: "2-digit", month: "short" })
        })
      );
    } catch (e) {}
  }

  document.getElementById("review-header-title").textContent = pack.pack_info?.judul || "Pembahasan";
  document.getElementById("review-score-value").textContent = `${scoreFormatted}%`;
  document.getElementById("review-stat-correct").textContent = String(correct);
  document.getElementById("review-stat-wrong").textContent = String(wrong);
  document.getElementById("review-stat-empty").textContent = String(empty);
  document.getElementById("review-stat-time").textContent = formatMS(appState.elapsedSeconds);

  // Show "Latih Soal Salah" button if there are missed/empty questions
  const retryWrongBtn = document.getElementById("btn-retry-wrong");
  if (retryWrongBtn) {
    retryWrongBtn.classList.toggle("hidden", lastWrongQuestions.length === 0);
    retryWrongBtn.textContent = `Latih Salah (${lastWrongQuestions.length})`;
  }

  const passBadge = document.getElementById("review-pass-badge");
  const descEl = document.getElementById("review-score-desc");
  if (scoreNum >= 66) {
    passBadge.textContent = "LULUS (≥ 66%)";
    passBadge.className = "text-xs font-bold px-2.5 py-1 rounded-full bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-200";
    descEl.textContent = "Skor Anda telah melampaui batas kelulusan standar UKMPPD.";
  } else {
    passBadge.textContent = "PERLU LATIHAN (< 66%)";
    passBadge.className = "text-xs font-bold px-2.5 py-1 rounded-full bg-rose-100 dark:bg-rose-900/60 text-rose-800 dark:text-rose-200";
    descEl.textContent = "Fokuskan evaluasi pada bidang dengan persentase di bawah 66%.";
  }

  const topicContainer = document.getElementById("review-topic-bars");
  if (topicContainer) {
    topicContainer.innerHTML = "";
    Object.keys(topicStats).forEach((topic) => {
      const stat = topicStats[topic];
      const pct = Math.round((stat.correct / stat.total) * 100);
      const barColor = pct >= 66 ? "bg-emerald-500" : pct >= 50 ? "bg-amber-500" : "bg-rose-500";
      const row = document.createElement("div");
      row.className = "text-xs";
      row.innerHTML = `
        <div class="flex items-center justify-between mb-1">
          <span class="font-semibold text-slate-700 dark:text-slate-200 truncate pr-2">${topic}</span>
          <span class="font-bold tabular-nums text-slate-800 dark:text-slate-100 shrink-0">${pct}% (${stat.correct}/${stat.total})</span>
        </div>
        <div class="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
          <div class="h-full ${barColor} rounded-full" style="width: ${pct}%"></div>
        </div>
      `;
      topicContainer.appendChild(row);
    });
  }

  const catSelect = document.getElementById("review-filter-category");
  const uniqueCats = [...new Set(pack.soal.map((q) => q.bidang).filter(Boolean))];
  catSelect.innerHTML = `<option value="ALL">Semua Bidang</option>` +
    uniqueCats.map((c) => `<option value="${c}">${c}</option>`).join("");
  document.getElementById("review-filter-status").value = "ALL";
  catSelect.value = "ALL";

  renderReviewCards();
  switchView("view-review");
}

function renderReviewCards() {
  const pack = appState.activePack;
  if (!pack) return;
  const statusFilter = document.getElementById("review-filter-status").value;
  const catFilter = document.getElementById("review-filter-category").value;
  const listEl = document.getElementById("review-cards-list");
  if (!listEl) return;
  listEl.innerHTML = "";

  pack.soal.forEach((q) => {
    const userAns = appState.answers[q.nomor];
    const status = !userAns ? "EMPTY" : userAns === q.kunci_jawaban ? "CORRECT" : "WRONG";
    if (statusFilter !== "ALL" && status !== statusFilter) return;
    if (catFilter !== "ALL" && q.bidang !== catFilter) return;

    let statusBadge = "";
    if (status === "CORRECT") {
      statusBadge = `<span class="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-full bg-emerald-100 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-200">✓ Benar (${userAns})</span>`;
    } else if (status === "WRONG") {
      statusBadge = `<span class="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-full bg-rose-100 dark:bg-rose-900/50 text-rose-800 dark:text-rose-200">✕ Salah (Anda: ${userAns} • Kunci: ${q.kunci_jawaban})</span>`;
    } else {
      statusBadge = `<span class="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-full bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200">Kosong • Kunci: ${q.kunci_jawaban}</span>`;
    }

    const qImgHtml = q.gambar_soal
      ? `<div class="mb-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 p-3 text-center">
           <img src="${q.gambar_soal}" alt="Gambar soal ${q.nomor}" class="max-h-60 mx-auto rounded-xl object-contain cursor-zoom-in review-zoomable" />
         </div>`
      : "";

    const optionsHtml = ["A", "B", "C", "D", "E"]
      .filter((key) => q.opsi && q.opsi[key] !== undefined)
      .map((key) => {
        const isKey = key === q.kunci_jawaban;
        const isUserWrong = userAns === key && !isKey;
        const reason = q.alasan_opsi?.[key] || "Tidak ada catatan khusus untuk opsi ini.";

        let rowBorder = "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900";
        let tagHtml = `<span class="text-[11px] text-slate-400 shrink-0">Alasan ▾</span>`;
        if (isKey) {
          rowBorder = "border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/40";
          tagHtml = `<span class="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 shrink-0">Kunci ✓</span>`;
        } else if (isUserWrong) {
          rowBorder = "border-rose-400 bg-rose-50/70 dark:bg-rose-950/40";
          tagHtml = `<span class="text-[11px] font-bold text-rose-600 dark:text-rose-400 shrink-0">Salah ✕</span>`;
        }

        return `
          <div class="rounded-xl border ${rowBorder} overflow-hidden">
            <button type="button" class="review-opt-toggle w-full text-left px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs sm:text-sm cursor-pointer">
              <span class="text-slate-800 dark:text-slate-100"><strong class="mr-1.5">${key}.</strong>${q.opsi[key]}</span>
              ${tagHtml}
            </button>
            <div class="review-opt-body hidden px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800/70 border-t border-slate-200/70 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              ${reason}
            </div>
          </div>
        `;
      })
      .join("");

    const discImgHtml = q.gambar_pembahasan
      ? `<div class="mt-3 text-center"><img src="${q.gambar_pembahasan}" alt="Gambar pembahasan" class="max-h-56 mx-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-white p-1.5 object-contain cursor-zoom-in review-zoomable" /></div>`
      : "";

    const card = document.createElement("article");
    card.className = "bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6 shadow-2xs";
    card.innerHTML = `
      <div class="flex items-center justify-between gap-2 pb-3 mb-3.5 border-b border-slate-100 dark:border-slate-800">
        <div class="flex items-center gap-2">
          <span class="text-sm font-extrabold text-slate-900 dark:text-white">No. ${q.nomor}</span>
          <button type="button" data-review-edit-q="${q.nomor}" class="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-teal-50 dark:hover:bg-teal-950/50 text-slate-600 dark:text-slate-300 hover:text-teal-700 text-[11px] font-semibold px-2 py-0.5 transition cursor-pointer">
            Edit
          </button>
        </div>
        <span class="text-[11px] font-bold text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/70 px-2.5 py-0.5 rounded-full">${q.bidang}</span>
      </div>

      ${qImgHtml}
      <p class="text-sm sm:text-base text-slate-800 dark:text-slate-100 whitespace-pre-line leading-relaxed mb-3.5">${q.pertanyaan}</p>
      <div class="mb-3.5">${statusBadge}</div>
      <div class="space-y-2 mb-4">${optionsHtml}</div>

      <div class="rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200/80 dark:border-blue-900/60 p-4">
        <h4 class="text-[11px] font-bold text-blue-900 dark:text-blue-300 uppercase tracking-wider mb-1.5">Pembahasan Klinis</h4>
        <p class="text-xs sm:text-sm text-slate-800 dark:text-slate-200 whitespace-pre-line leading-relaxed">${q.pembahasan_umum}</p>
        ${discImgHtml}
      </div>
    `;

    card.querySelectorAll(".review-opt-toggle").forEach((btn) => {
      btn.addEventListener("click", () => btn.nextElementSibling.classList.toggle("hidden"));
    });
    card.querySelectorAll(".review-zoomable").forEach((img) => {
      img.addEventListener("click", () => openImageZoom(img.src));
    });
    card.querySelectorAll("[data-review-edit-q]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const qIdx = pack.soal.findIndex((item) => item.nomor === q.nomor);
        if (qIdx >= 0) openSingleQuestionEditModal(pack, qIdx, () => renderReviewCards());
      });
    });

    listEl.appendChild(card);
  });
}

document.getElementById("review-filter-status")?.addEventListener("change", renderReviewCards);
document.getElementById("review-filter-category")?.addEventListener("change", renderReviewCards);
document.getElementById("btn-back-dashboard")?.addEventListener("click", () => {
  renderDashboard();
  checkSavedSessionBanner();
  switchView("view-dashboard");
});
document.getElementById("btn-retry-exam")?.addEventListener("click", () => {
  const target = appState.sourcePack || appState.activePack;
  if (target) startExam(target);
});
document.getElementById("btn-retry-wrong")?.addEventListener("click", () => {
  if (!lastWrongQuestions.length || !appState.activePack) return;
  const focusedPack = {
    pack_info: {
      id: `retry-wrong-${Date.now()}`,
      judul: `Latih Ulang Salah: ${appState.activePack.pack_info?.judul || "UKMPPD"}`,
      tipe: "Custom",
      durasi_per_soal_detik: 60,
      deskripsi: "Fokus pengulangan soal yang salah atau belum terjawab."
    },
    soal: lastWrongQuestions.map((q, i) => ({ ...q, nomor: i + 1 }))
  };
  startExam(focusedPack);
});
document.getElementById("btn-print-review")?.addEventListener("click", () => window.print());

// =============================================================================
// 12B. LEARN WITH GEMINI SIDEBAR (MODE BELAJAR — ZERO API)
// =============================================================================
let geminiLearnStyle = "socratic";
let geminiPopupRef = null;

function buildGeminiLearnPrompt(style = geminiLearnStyle) {
  const pack = appState.activePack;
  const q = pack?.soal?.[appState.currentQuestionIdx];
  if (!q) return "";

  const selectedKey = appState.answers[q.nomor] || "";
  const optsText = ["A", "B", "C", "D", "E"]
    .map((k) => `${k}. ${q.opsi?.[k] || "-"}`)
    .join("\n");

  const styleInstructions = {
    socratic:
      "Bimbing saya memahami soal ini secara bertahap seperti tutor kedokteran pribadi:\n" +
      "1. Identifikasi kata kunci (red flags / patognomonik) dari skenario kasus.\n" +
      "2. Jelaskan alur penalaran klinis menuju diagnosis atau tatalaksana utama.\n" +
      "3. Jelaskan mengapa opsi jawaban yang benar paling tepat dan mengapa 4 opsi lainnya salah.\n" +
      "4. Berikan 1 poin clinical pearl singkat agar saya tidak terjebak di soal serupa.",
    deep:
      "Kupas tuntas soal ini secara mendalam (level UKMPPD/UKNPDPD):\n" +
      "1. Patofisiologi & mekanisme utama di balik keluhan pasien.\n" +
      "2. Diagnosis banding (DDx) terpenting dan cara membedakannya secara klinis.\n" +
      "3. Eliminasi detail opsi A sampai E satu per satu.\n" +
      "4. Pemeriksaan penunjang baku emas (gold standard) & tatalaksana lini pertama.",
    bridge:
      "Ajarkan soal ini dengan cara yang mudah diingat:\n" +
      "1. Rangkum inti kasus dalam 2 kalimat.\n" +
      "2. Buat jembatan keledai / mnemonik praktis untuk membedakan jawaban benar vs pengecoh.\n" +
      "3. Buat tabel perbandingan singkat antar opsi A–E yang sering tertukar di ujian.",
    clinical:
      "Fokus pada guideline klinis & tatalaksana terbaru (PPK/SKDI/IDAI/PERKI/POGI sesuai bidang):\n" +
      "1. Pastikan diagnosis kerja dan derajat keparahannya.\n" +
      "2. Sebutkan tatalaksana lini 1, lini 2, dosis/indikasi penting, dan kriteria rujukan.\n" +
      "3. Jelaskan jebakan umum peserta ujian pada kasus ini."
  };

  let answerContext = "";
  if (selectedKey) {
    const isRight = selectedKey === q.kunci_jawaban;
    answerContext = `\nJawaban saya saat ini: ${selectedKey} (${q.opsi?.[selectedKey] || ""}) — Status: ${isRight ? "Benar" : `Belum tepat (Kunci paket: ${q.kunci_jawaban})`}.`;
  } else {
    answerContext = "\nSaya belum memilih jawaban — bantu saya memahami alur berpikirnya dulu sebelum menyimpulkan kunci.";
  }

  return (
    `Halo Gemini, tolong ajari saya memahami soal kedokteran (${q.bidang || "UKMPPD/UKNPDPD"}) berikut ini.\n\n` +
    `=== SOAL #${q.nomor} (${pack?.pack_info?.judul || "Latihan CBT"}) ===\n` +
    `${q.pertanyaan}\n\n` +
    `Pilihan Jawaban:\n${optsText}\n` +
    `${answerContext}\n\n` +
    `=== FORMAT PEMBELAJARAN ===\n` +
    `${styleInstructions[style] || styleInstructions.socratic}`
  );
}

async function copyGeminiPromptToClipboard(text) {
  const statusEl = document.getElementById("gemini-copy-status");
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
    } else {
      const ta = document.getElementById("gemini-prompt-preview");
      if (ta) {
        ta.select();
        document.execCommand("copy");
      }
    }
    if (statusEl) {
      statusEl.classList.remove("hidden");
      statusEl.innerHTML =
        `<span class="font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">&#10003;</span>` +
        `<div><div class="font-bold">Prompt pembelajaran tersalin ke clipboard!</div>` +
        `<p class="text-[11px] text-emerald-700/90 dark:text-emerald-300/90 mt-0.5">Di jendela Gemini, cukup tekan <kbd class="px-1 py-0.5 rounded bg-white/80 dark:bg-slate-800 border border-emerald-300 dark:border-emerald-700 font-mono text-[10px]">Ctrl+V</kbd> lalu <kbd class="px-1 py-0.5 rounded bg-white/80 dark:bg-slate-800 border border-emerald-300 dark:border-emerald-700 font-mono text-[10px]">Enter</kbd>.</p></div>`;
    }
    return true;
  } catch (e) {
    return false;
  }
}

function openGeminiSideWindow() {
  // Reuse existing popup if still open (never spawn duplicate windows)
  if (geminiPopupRef && !geminiPopupRef.closed) {
    geminiPopupRef.focus();
    return;
  }
  const w = Math.min(480, Math.max(380, Math.floor(window.screen.availWidth * 0.34)));
  const h = window.screen.availHeight || 820;
  const left = Math.max(0, (window.screen.availWidth || 1280) - w);
  const top = 0;
  const features = `popup=yes,width=${w},height=${h},left=${left},top=${top},resizable=yes,scrollbars=yes`;
  geminiPopupRef = window.open("https://gemini.google.com/app", "UKMPPD_Gemini_Tutor", features);
  if (geminiPopupRef) geminiPopupRef.focus();
}

function syncGeminiExtensionBanner() {
  const card = document.getElementById("gemini-ext-setup-card");
  if (!card) return;
  if (isGeminiExtensionActive()) {
    card.classList.add("hidden");
  } else {
    card.classList.remove("hidden");
  }
}

window.addEventListener("message", (ev) => {
  if (ev.data?.type === "UKMPPD_GEMINI_EXT_READY") {
    syncGeminiExtensionBanner();
  }
});

function refreshGeminiLearnPromptIfOpen() {
  const sb = document.getElementById("gemini-learn-sidebar");
  if (!sb || sb.classList.contains("hidden")) return;
  syncGeminiExtensionBanner();
  const q = appState.activePack?.soal?.[appState.currentQuestionIdx];
  const refEl = document.getElementById("gemini-q-ref");
  if (refEl && q) refEl.textContent = `Soal #${q.nomor} • ${q.bidang || "Umum"}`;
  const ta = document.getElementById("gemini-prompt-preview");
  if (ta) ta.value = buildGeminiLearnPrompt(geminiLearnStyle);
}

async function openGeminiLearnSidebar() {
  const sb = document.getElementById("gemini-learn-sidebar");
  if (!sb) return;
  sb.classList.remove("hidden");
  refreshGeminiLearnPromptIfOpen();
  const ta = document.getElementById("gemini-prompt-preview");
  if (ta && ta.value) {
    await copyGeminiPromptToClipboard(ta.value);
  }
}

function closeGeminiLearnSidebar() {
  const sb = document.getElementById("gemini-learn-sidebar");
  if (sb) sb.classList.add("hidden");
}

function updateGeminiStylePills(activeStyle) {
  geminiLearnStyle = activeStyle;
  document.querySelectorAll(".gemini-style-btn").forEach((btn) => {
    const isAct = btn.dataset.style === activeStyle;
    btn.className = isAct
      ? "gemini-style-btn rounded-xl border border-indigo-500 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-200 text-xs font-bold px-2.5 py-2 text-left transition cursor-pointer"
      : "gemini-style-btn rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-bold px-2.5 py-2 text-left transition cursor-pointer";
  });
  const ta = document.getElementById("gemini-prompt-preview");
  if (ta) {
    ta.value = buildGeminiLearnPrompt(activeStyle);
    copyGeminiPromptToClipboard(ta.value);
  }
}

function isGeminiExtensionActive() {
  return document.documentElement.dataset.ukmppdGeminiExt === "ready";
}

function sendPromptViaExtensionOrPopup(promptText, autoSend = true) {
  if (isGeminiExtensionActive()) {
    window.postMessage({ type: "UKMPPD_LEARN_SEND", prompt: promptText, autoSend }, "*");
    const statusEl = document.getElementById("gemini-copy-status");
    if (statusEl) {
      statusEl.classList.remove("hidden");
      statusEl.innerHTML =
        `<span class="font-bold text-indigo-600 dark:text-indigo-400 mt-0.5">&#10022;</span>` +
        `<div><div class="font-bold">Terkirim otomatis via Ekstensi Gemini!</div>` +
        `<p class="text-[11px] text-emerald-700/90 dark:text-emerald-300/90 mt-0.5">Jendela Gemini dibuka di samping soal &amp; prompt sedang ditempelkan otomatis.</p></div>`;
    }
    return true;
  }
  openGeminiSideWindow();
  return false;
}

document.getElementById("btn-exam-learn-gemini")?.addEventListener("click", () => {
  const sb = document.getElementById("gemini-learn-sidebar");
  if (sb && !sb.classList.contains("hidden")) {
    closeGeminiLearnSidebar();
    return;
  }
  if (sb) sb.classList.remove("hidden");
  refreshGeminiLearnPromptIfOpen();
  const ta = document.getElementById("gemini-prompt-preview");
  const promptText = ta ? ta.value : buildGeminiLearnPrompt(geminiLearnStyle);

  // Send via Chrome Extension if installed, otherwise open side-window synchronously
  const usedExt = sendPromptViaExtensionOrPopup(promptText, true);
  if (promptText && !usedExt) copyGeminiPromptToClipboard(promptText);
});
document.getElementById("btn-close-gemini-sidebar")?.addEventListener("click", closeGeminiLearnSidebar);
document.querySelectorAll(".gemini-style-btn").forEach((btn) => {
  btn.addEventListener("click", () => updateGeminiStylePills(btn.dataset.style || "socratic"));
});
document.getElementById("btn-gemini-open-side")?.addEventListener("click", () => {
  const ta = document.getElementById("gemini-prompt-preview");
  const promptText = ta ? ta.value : buildGeminiLearnPrompt(geminiLearnStyle);
  const usedExt = sendPromptViaExtensionOrPopup(promptText, true);
  if (promptText && !usedExt) copyGeminiPromptToClipboard(promptText);
});
document.getElementById("btn-gemini-copy-only")?.addEventListener("click", () => {
  const ta = document.getElementById("gemini-prompt-preview");
  if (ta && ta.value) copyGeminiPromptToClipboard(ta.value);
});
document.getElementById("btn-gemini-open-tab")?.addEventListener("click", () => {
  const ta = document.getElementById("gemini-prompt-preview");
  window.open("https://gemini.google.com/app", "_blank", "noopener");
  if (ta && ta.value) copyGeminiPromptToClipboard(ta.value);
});

// =============================================================================
// 12C. PANDUAN / TUTORIAL & MANAJEMEN PROGRES BELAJAR
// =============================================================================
function renderProgressModal() {
  const totalPacks = appState.packs.length;
  const completed = [];

  appState.packs.forEach((p, idx) => {
    const id = p.pack_info?.id || `pack-${idx}`;
    const raw = safeStorage.getItem(`ukmppd_result_${id}`);
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (!isNaN(Number(parsed.score))) {
          completed.push({
            id,
            judul: p.pack_info?.judul || id,
            sumber: getPackSumber(p),
            jumlah: p.soal?.length || 0,
            score: Number(parsed.score),
            correct: parsed.correct ?? "-",
            total: parsed.total ?? (p.soal?.length || 0),
            date: parsed.date || ""
          });
        }
      } catch (e) {}
    }
  });

  const passedCount = completed.filter((c) => c.score >= 66).length;
  const avgScore = completed.length > 0
    ? (completed.reduce((s, c) => s + c.score, 0) / completed.length).toFixed(1) + "%"
    : "-";
  const covPct = totalPacks > 0 ? ((completed.length / totalPacks) * 100).toFixed(1) : "0";

  const elComp = document.getElementById("prog-completed-count");
  const elPass = document.getElementById("prog-passed-count");
  const elAvg = document.getElementById("prog-avg-score");
  const elPct = document.getElementById("prog-coverage-pct");
  const elBar = document.getElementById("prog-coverage-bar");
  const listEl = document.getElementById("prog-list-container");

  if (elComp) elComp.textContent = `${completed.length} / ${totalPacks}`;
  if (elPass) elPass.textContent = String(passedCount);
  if (elAvg) elAvg.textContent = avgScore;
  if (elPct) elPct.textContent = `${covPct}%`;
  if (elBar) elBar.style.width = `${Math.min(100, Number(covPct))}%`;

  if (!listEl) return;
  if (completed.length === 0) {
    listEl.innerHTML =
      `<div class="rounded-2xl border border-dashed border-slate-200 dark:border-slate-700 p-6 text-center text-xs text-slate-400">` +
      `Belum ada riwayat paket yang diselesaikan. Mulai kerjakan paket di Dashboard untuk melihat progres Anda di sini.` +
      `</div>`;
    return;
  }

  completed.sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  listEl.innerHTML = completed.map((c) => {
    const passCls = c.score >= 66
      ? "bg-emerald-100 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-300"
      : "bg-rose-100 dark:bg-rose-900/50 text-rose-800 dark:text-rose-300";
    return (
      `<div class="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 flex items-center justify-between gap-3">` +
      `  <div class="min-w-0 flex-1">` +
      `    <div class="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">${c.judul}</div>` +
      `    <div class="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">${c.sumber} &bull; Benar ${c.correct}/${c.total}${c.date ? " &bull; " + c.date : ""}</div>` +
      `  </div>` +
      `  <div class="flex items-center gap-2 shrink-0">` +
      `    <span class="text-xs font-extrabold px-2.5 py-1 rounded-full tabular-nums ${passCls}">${c.score.toFixed(1)}%</span>` +
      `    <button type="button" data-del-prog="${c.id}" class="btn-del-single-prog rounded-lg border border-slate-200 dark:border-slate-700 hover:border-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/50 text-slate-500 hover:text-rose-600 p-1.5 transition cursor-pointer" title="Hapus progres paket ini">` +
      `      <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>` +
      `    </button>` +
      `  </div>` +
      `</div>`
    );
  }).join("");

  listEl.querySelectorAll(".btn-del-single-prog").forEach((btn) => {
    btn.addEventListener("click", () => {
      const pid = btn.getAttribute("data-del-prog");
      if (!pid) return;
      if (!confirm("Hapus skor/progres untuk paket ini?")) return;
      safeStorage.removeItem(`ukmppd_result_${pid}`);
      updateDashboardStats();
      renderDashboard();
      renderProgressModal();
    });
  });
}

document.getElementById("btn-open-tutorial")?.addEventListener("click", () => {
  document.getElementById("modal-tutorial")?.classList.remove("hidden");
});

document.getElementById("btn-open-progress")?.addEventListener("click", () => {
  renderProgressModal();
  document.getElementById("modal-progress")?.classList.remove("hidden");
});

document.getElementById("btn-clear-all-progress")?.addEventListener("click", () => {
  if (!confirm("Hapus SEMUA riwayat skor paket dan sesi ujian yang tersimpan? Tindakan ini tidak dapat dibatalkan.")) return;
  appState.packs.forEach((p, idx) => {
    const id = p.pack_info?.id || `pack-${idx}`;
    safeStorage.removeItem(`ukmppd_result_${id}`);
  });
  // Also clear any leftover ukmppd_result_* keys and active session
  try {
    const keysToRemove = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k && (k.startsWith("ukmppd_result_") || k === SESSION_STORAGE_KEY)) {
        keysToRemove.push(k);
      }
    }
    keysToRemove.forEach((k) => window.localStorage.removeItem(k));
  } catch (e) {}
  safeStorage.removeItem(SESSION_STORAGE_KEY);
  updateDashboardStats();
  renderDashboard();
  checkSavedSessionBanner();
  renderProgressModal();
});

// =============================================================================
// 13. INISIALISASI
// =============================================================================
window.addEventListener("DOMContentLoaded", () => {
  loadQuestionPacks();
});
