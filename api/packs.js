import { list } from "@vercel/blob";
import { setCorsHeaders, isBlobConfigured } from "./_utils.js";

export default async function handler(req, res) {
  setCorsHeaders(res, "GET, OPTIONS");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  if (req.method !== "GET") {
    return res.status(405).json({ error: `Method ${req.method} Not Allowed` });
  }

  if (!isBlobConfigured()) {
    return res.status(503).json({
      error: "BLOB_NOT_CONFIGURED",
      message: "Vercel Blob belum dihubungkan (env BLOB_READ_WRITE_TOKEN tidak ditemukan)."
    });
  }

  try {
    const allBlobs = [];
    let cursor = undefined;

    do {
      const page = await list({
        prefix: "packs/",
        limit: 1000,
        cursor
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
        const resp = await fetch(`${blob.url}?t=${Date.now()}`, { cache: "no-store" });
        if (!resp.ok) throw new Error(`Gagal fetch ${blob.pathname}: ${resp.status}`);
        const data = await resp.json();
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
