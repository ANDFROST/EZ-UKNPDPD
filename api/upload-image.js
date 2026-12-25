import { setCorsHeaders, getBlobToken, putBlobSmart, sanitizeFilename, readJsonBody } from "./_utils.js";

export default async function handler(req, res) {
  setCorsHeaders(res, "POST, OPTIONS");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  if (req.method !== "POST") {
    return res.status(405).json({ success: false, error: `Method ${req.method} Not Allowed` });
  }

  if (!getBlobToken()) {
    return res.status(503).json({
      success: false,
      error: "BLOB_NOT_CONFIGURED",
      message: "Token Vercel Blob (ez-uknpdpd-blob) belum terhubung ke project."
    });
  }

  try {
    const body = await readJsonBody(req);
    const dataUrl = String(body?.data_url || "");
    const rawFilename = body?.filename || `img_${Date.now()}.webp`;

    if (!dataUrl) {
      return res.status(400).json({ success: false, error: "data_url kosong." });
    }

    let mimeType = "image/webp";
    let b64Data = dataUrl;

    const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/s);
    if (match) {
      mimeType = match[1];
      b64Data = match[2];
    } else if (dataUrl.includes(",")) {
      b64Data = dataUrl.split(",", 2)[1];
    }

    const imgBuffer = Buffer.from(b64Data, "base64");
    const defaultExt = mimeType.includes("png")
      ? ".png"
      : mimeType.includes("jpeg") || mimeType.includes("jpg")
        ? ".jpg"
        : mimeType.includes("gif")
          ? ".gif"
          : ".webp";

    const safeFilename = sanitizeFilename(rawFilename, `img_${Date.now()}${defaultExt}`, defaultExt);

    const { blob, access } = await putBlobSmart(`images/${safeFilename}`, imgBuffer, {
      contentType: mimeType
    });

    // If store is private, return data_url so <img> renders cleanly without auth header
    return res.status(200).json({
      success: true,
      storage: "vercel-blob",
      access,
      path: access === "public" ? blob.url : dataUrl
    });
  } catch (err) {
    console.error("[api/upload-image] Error:", err);
    return res.status(500).json({
      success: false,
      error: "UPLOAD_IMAGE_FAILED",
      message: err?.message || "Gagal mengunggah gambar ke Vercel Blob."
    });
  }
}
