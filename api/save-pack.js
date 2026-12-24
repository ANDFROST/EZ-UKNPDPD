import { put } from "@vercel/blob";
import { setCorsHeaders, isBlobConfigured, sanitizeFilename, readJsonBody } from "./_utils.js";

export default async function handler(req, res) {
  setCorsHeaders(res, "POST, OPTIONS");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  if (req.method !== "POST") {
    return res.status(405).json({ success: false, error: `Method ${req.method} Not Allowed` });
  }

  if (!isBlobConfigured()) {
    return res.status(503).json({
      success: false,
      error: "BLOB_NOT_CONFIGURED",
      message: "Vercel Blob belum dihubungkan. Tambahkan Blob Store di Dashboard Vercel → Storage."
    });
  }

  try {
    const body = await readJsonBody(req);
    const pack = body?.pack;

    if (!pack || !Array.isArray(pack.soal) || pack.soal.length === 0) {
      return res.status(400).json({
        success: false,
        error: "INVALID_PACK",
        message: "Payload harus memiliki objek 'pack' dengan array 'soal' minimal 1 item."
      });
    }

    const rawId = pack.pack_info?.id || "";
    const rawTitle = pack.pack_info?.judul || "pack_ukmppd";
    const requestedFilename = body?.filename || pack.pack_info?._filename || (rawId ? `${rawId}.json` : `${rawTitle}.json`);
    const filename = sanitizeFilename(requestedFilename, `${rawId || rawTitle}.json`, ".json");

    // Pastikan metadata pack_info tersimpan rapi (tanpa field sementara cloudUrl lama)
    const packToSave = {
      ...pack,
      pack_info: {
        ...(pack.pack_info || {}),
        _filename: filename,
        _cloud: true
      }
    };
    delete packToSave.pack_info._cloudUrl;
    delete packToSave.pack_info._uploadedAt;

    const jsonString = JSON.stringify(packToSave, null, 2);

    const blob = await put(`packs/${filename}`, jsonString, {
      access: "public",
      contentType: "application/json; charset=utf-8",
      addRandomSuffix: false,
      allowOverwrite: true
    });

    return res.status(200).json({
      success: true,
      storage: "vercel-blob",
      filename,
      url: blob.url,
      message: `Paket berhasil disimpan ke cloud (${filename}) dan bisa diakses semua perangkat.`
    });
  } catch (err) {
    console.error("[api/save-pack] Error:", err);
    return res.status(500).json({
      success: false,
      error: "SAVE_PACK_FAILED",
      message: err?.message || "Gagal menyimpan paket soal ke Vercel Blob."
    });
  }
}
