import { put } from "@vercel/blob";

export function setCorsHeaders(res, methods = "GET, POST, OPTIONS") {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", methods);
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
  res.setHeader("X-Storage-Backend", "vercel-blob");
}

export function getBlobToken() {
  if (process.env.BLOB_READ_WRITE_TOKEN) {
    return process.env.BLOB_READ_WRITE_TOKEN;
  }
  // Support custom prefix if Vercel Blob store (e.g. ez-uknpdpd-blob) used a prefixed env var
  for (const [key, val] of Object.entries(process.env)) {
    if (
      val &&
      typeof val === "string" &&
      (key.toUpperCase().endsWith("_READ_WRITE_TOKEN") || val.startsWith("vercel_blob_rw_"))
    ) {
      return val;
    }
  }
  return "";
}

export function isBlobConfigured() {
  return Boolean(getBlobToken());
}

export async function putBlobSmart(pathname, body, extraOptions = {}) {
  const token = getBlobToken();
  if (!token) {
    throw new Error("BLOB_NOT_CONFIGURED: Token Vercel Blob tidak ditemukan di Environment Variables.");
  }

  const baseOptions = {
    addRandomSuffix: false,
    allowOverwrite: true,
    ...extraOptions,
    token
  };

  try {
    const blob = await put(pathname, body, { ...baseOptions, access: "public" });
    return { blob, access: "public" };
  } catch (err) {
    const msg = String(err?.message || err || "");
    if (/private/i.test(msg)) {
      const blob = await put(pathname, body, { ...baseOptions, access: "private" });
      return { blob, access: "private" };
    }
    throw err;
  }
}

export async function readBlobJsonSmart(blob, token) {
  const url = `${blob.url}${blob.url.includes("?") ? "&" : "?"}t=${Date.now()}`;
  let resp = await fetch(url, { cache: "no-store" });

  // Private Vercel Blob stores require Bearer token authentication
  if ((resp.status === 401 || resp.status === 403) && token) {
    resp = await fetch(url, {
      cache: "no-store",
      headers: {
        Authorization: `Bearer ${token}`
      }
    });
  }

  if (!resp.ok) {
    throw new Error(`Gagal fetch ${blob.pathname}: HTTP ${resp.status}`);
  }
  return await resp.json();
}

export function sanitizeFilename(rawName, fallback = "pack_ukmppd.json", requiredExt = ".json") {
  const base = String(rawName || fallback)
    .split(/[/\\]/)
    .pop()
    .trim();

  let ext = requiredExt;
  let stem = base;

  if (requiredExt === ".json") {
    stem = base.replace(/\.json$/i, "");
  } else {
    const dotIdx = base.lastIndexOf(".");
    if (dotIdx > 0) {
      stem = base.slice(0, dotIdx);
      const candidateExt = base.slice(dotIdx).toLowerCase().replace(/[^a-z0-9.]/g, "");
      if ([".png", ".jpg", ".jpeg", ".webp", ".gif"].includes(candidateExt)) {
        ext = candidateExt;
      }
    }
  }

  const safeStem = stem
    .replace(/[^a-zA-Z0-9_-]/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 120);

  return `${safeStem || "item_" + Date.now()}${ext}`;
}

export async function readJsonBody(req) {
  if (req.body && typeof req.body === "object" && !Buffer.isBuffer(req.body)) {
    return req.body;
  }
  if (typeof req.body === "string") {
    return JSON.parse(req.body);
  }
  if (Buffer.isBuffer(req.body)) {
    return JSON.parse(req.body.toString("utf-8"));
  }

  const chunks = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk);
  }
  const raw = Buffer.concat(chunks).toString("utf-8").trim();
  return raw ? JSON.parse(raw) : {};
}
