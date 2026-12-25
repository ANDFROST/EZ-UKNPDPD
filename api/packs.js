import { list } from "@vercel/blob";
import { setCorsHeaders, getBlobToken, readBlobJsonSmart } from "./_utils.js";

export default async function handler(req, res) {
  setCorsHeaders(res, "GET, OPTIONS");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  if (req.method !== "GET") {
    return res.status(405).json({ error: `Method ${req.method} Not Allowed` });
  }

  const token = getBlobToken();
  if (!token) {
    return res.status(503).json({
      error: "BLOB_NOT_CONFIGURED",
      message: "Token Vercel Blob (ez-uknpdpd-blob) belum terhubung ke project. Pastikan sudah Connect Project & Redeploy."
    });
  }

  try {
    const allBlobs = [];
    let cursor = undefined;

    do {
      const page = await list({
        prefix: "packs/",
        limit: 1000,
        cursor,
        token
      });
      allBlobs.push(...page.blobs);
      cursor = page.hasMore ? page.cursor : undefined;
    } while (cursor);

    const jsonBlobs = allBlobs.filter((b) => b.pathname.endsWith(".json"));

    // Sort newest first so updated packs appear prominently
    jsonBlobs.sort((a, b) => new Date(b.uploadedAt).getTime() - new Date(a.uploadedAt).getTime());

    const packs = [];
    const fetchResults = await Promise.allSettled(
      jsonBlobs.map(async (blob) => {
        const data = await readBlobJsonSmart(blob, token);
        if (data && typeof data === "object" && Array.isArray(data.soal)) {
          const filename = blob.pathname.replace(/^packs\//, "");
          data.pack_info = {
            ...(data.pack_info || {}),
            _filename: data.pack_info?._filename || filename,
            _cloud: true,
            _cloudUrl: blob.url,
            _uploadedAt: blob.uploadedAt
          };
          return data;
        }
        return null;
      })
    );

    for (const r of fetchResults) {
      if (r.status === "fulfilled" && r.value) {
        packs.push(r.value);
      } else if (r.status === "rejected") {
        console.warn("[api/packs] Skip blob:", r.reason?.message || r.reason);
      }
    }

    return res.status(200).json(packs);
  } catch (err) {
    console.error("[api/packs] Error:", err);
    return res.status(500).json({
      error: "FETCH_PACKS_FAILED",
      message: err?.message || "Gagal memuat paket soal dari Vercel Blob."
    });
  }
}
