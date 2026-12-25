import { del, list } from "@vercel/blob";
import { setCorsHeaders, getBlobToken, sanitizeFilename, readJsonBody } from "./_utils.js";

export default async function handler(req, res) {
  setCorsHeaders(res, "POST, DELETE, OPTIONS");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  if (req.method !== "POST" && req.method !== "DELETE") {
    return res.status(405).json({ success: false, error: `Method ${req.method} Not Allowed` });
  }

  const token = getBlobToken();
  if (!token) {
    return res.status(503).json({
      success: false,
      error: "BLOB_NOT_CONFIGURED",
      message: "Token Vercel Blob (ez-uknpdpd-blob) belum terhubung ke project. Pastikan sudah Connect Project & Redeploy."
    });
  }

  try {
    const body = await readJsonBody(req);
    const id = String(body?.id || "").trim();
    const rawFilename = body?.filename || (id ? `${id}.json` : "");

    if (!rawFilename && !id) {
      return res.status(400).json({
        success: false,
        error: "MISSING_TARGET",
        message: "Wajib menyertakan 'filename' atau 'id' paket yang akan dihapus."
      });
    }

    const safeFilename = rawFilename ? sanitizeFilename(rawFilename, "", ".json") : "";
    const targetPath = safeFilename ? `packs/${safeFilename}` : "";

    const urlsToDelete = [];
    let cursor = undefined;

    do {
      const page = await list({
        prefix: "packs/",
        limit: 1000,
        cursor,
        token
      });
      for (const blob of page.blobs) {
        if (targetPath && blob.pathname === targetPath) {
          urlsToDelete.push(blob.url);
        } else if (id && blob.pathname === `packs/${sanitizeFilename(id, "", ".json")}`) {
          urlsToDelete.push(blob.url);
        }
      }
      cursor = page.hasMore ? page.cursor : undefined;
    } while (cursor);

    if (urlsToDelete.length === 0) {
      return res.status(200).json({
        success: true,
        deleted: false,
        storage: "vercel-blob",
        message: "Paket tidak ditemukan di cloud (kemungkinan paket bawaan atau lokal)."
      });
    }

    await del(Array.from(new Set(urlsToDelete)), { token });

    return res.status(200).json({
      success: true,
      deleted: true,
      storage: "vercel-blob",
      count: urlsToDelete.length,
      message: `Paket berhasil dihapus dari cloud (${safeFilename || id}).`
    });
  } catch (err) {
    console.error("[api/delete-pack] Error:", err);
    return res.status(500).json({
      success: false,
      error: "DELETE_PACK_FAILED",
      message: err?.message || "Gagal menghapus paket soal dari Vercel Blob."
    });
  }
}
