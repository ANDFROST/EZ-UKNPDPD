import { list } from "@vercel/blob";
import { setCorsHeaders, getBlobToken, putBlobSmart, readBlobJsonSmart, readJsonBody } from "./_utils.js";

const FOLDERS_PATH = "meta/folders.json";

export default async function handler(req, res) {
  setCorsHeaders(res, "GET, POST, OPTIONS");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  const token = getBlobToken();
  if (!token) {
    return res.status(503).json({
      success: false,
      error: "BLOB_NOT_CONFIGURED",
      message: "Token Vercel Blob belum terhubung ke project."
    });
  }

  if (req.method === "GET") {
    try {
      const page = await list({ prefix: FOLDERS_PATH, limit: 10, token });
      const exact = page.blobs.find((b) => b.pathname === FOLDERS_PATH);
      if (!exact) {
        return res.status(200).json([]);
      }
      const data = await readBlobJsonSmart(exact, token);
      return res.status(200).json(Array.isArray(data) ? data : (Array.isArray(data?.folders) ? data.folders : []));
    } catch (err) {
      console.error("[api/folders GET] Error:", err);
      return res.status(500).json({
        success: false,
        error: "FETCH_FOLDERS_FAILED",
        message: err?.message || "Gagal memuat folder dari cloud."
      });
    }
  }

  if (req.method === "POST") {
    try {
      const body = await readJsonBody(req);
      const folders = Array.isArray(body) ? body : body?.folders;
      if (!Array.isArray(folders)) {
        return res.status(400).json({
          success: false,
          error: "INVALID_FOLDERS",
          message: "Payload harus berupa array 'folders'."
        });
      }

      const { access } = await putBlobSmart(FOLDERS_PATH, JSON.stringify(folders, null, 2), {
        contentType: "application/json; charset=utf-8"
      });

      return res.status(200).json({
        success: true,
        storage: "vercel-blob",
        access,
        count: folders.length,
        message: "Folder tersimpan ke cloud."
      });
    } catch (err) {
      console.error("[api/folders POST] Error:", err);
      return res.status(500).json({
        success: false,
        error: "SAVE_FOLDERS_FAILED",
        message: err?.message || "Gagal menyimpan folder ke cloud."
      });
    }
  }

  return res.status(405).json({ success: false, error: `Method ${req.method} Not Allowed` });
}
