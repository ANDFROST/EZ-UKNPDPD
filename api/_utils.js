export function setCorsHeaders(res, methods = "GET, POST, OPTIONS") {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", methods);
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
  res.setHeader("X-Storage-Backend", "vercel-blob");
}

export function isBlobConfigured() {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN);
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
