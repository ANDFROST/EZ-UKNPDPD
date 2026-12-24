import { del, list } from "@vercel/blob";
import { setCorsHeaders, isBlobConfigured, sanitizeFilename, readJsonBody } from "./_utils.js";

export default async function handler(req, res) {
  setCorsHeaders(res, "POST, DELETE, OPTIONS");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  if (req.method !== "POST" && req.method !== "DELETE") {
    return res.status(405).json({ success: false, error: `Method ${req.method} Not Allowed` });
  }

  if (!isBlobConfigured()) {
    return res.status(503).json({
      success: false,
      error: "BLOB_NOT_CONFIGURED",
      message: "Vercel Blob belum dihubungkan (env BLOB_READ_WRITE_TOKEN tidak ditemukan)."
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
        cursor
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

    await del(Array.from(new Set(urlsToDelete)));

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
