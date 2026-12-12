# AGENTS.md — Panduan Konteks & Handoff Proyek UKMPPD / UKNPDPD CBT App

File ini disiapkan agar akun / sesi Antigravity lain yang membuka repositori ini dapat langsung memahami arsitektur proyek, aturan kerja, status ekstraksi soal, dan langkah lanjutan tanpa perlu menebak dari awal.

---

## 1. Ringkasan Proyek
Aplikasi simulasi ujian **UKMPPD / UKNPDPD / AKTAPRO / UKDI CBT** berbasis web (HTML + Tailwind + Vanilla JS) yang dapat berjalan via server lokal PC (`start_app.py`) maupun 100% offline mandiri di Android (`UKMPPD_Offline_Android.html`, dibuat manual via `build_android.bat` / `tools/build_android_offline.py` dan **tidak** di-upload ke GitHub sesuai `.gitignore`).

### File Utama
- `index.html`, `app.js`, `style.css` — Antarmuka & logika CBT (Dashboard, Filter Sumber & Tipe Ujian, Mode Ujian CBT vs Mode Belajar, Acak Soal & Opsi A–E otomatis, Nilai Normal Lab, Kalkulator Klinis, Editor Paket & Editor Soal dengan Dropdown Kategori Dinamis, Paste Gambar Ctrl+V + Kompresi Otomatis `< 200 KB` WebP/JPEG di browser, serta Pencari Foto Medis Wikimedia Commons).
- `start_app.py` / `start_app.bat` — Server lokal Python untuk menyimpan edit paket (`/api/save-pack`) dan unggah gambar (`/api/upload-image`).
- `tools/update_packs.py` — Memindai `data/packs/*.json`, mengecek peringatan duplikat internal, lalu menghasilkan `data/index.json` dan `data/packs_bundle.js`.
- `tools/build_android_offline.py` / `build_android.bat` — Membangun `UKMPPD_Offline_Android.html` (1 file HTML mandiri untuk Android; **diabaikan di `.gitignore`**).
- `tools/fetch_medical_images.py` — Skrip batch opsional untuk mencari & mengompresi foto medis dari Wikimedia Commons ke `data/images/` (`< 200 KB` WebP).
- `tools/d_repo_inventory.json` — Inventarisasi master **5.035 PDF kandidat soal** dari repositori `D:\KEDOKTERAN\Materi Belajar\1 - UKMPPD` (dikelompokkan per `tipe_ujian` dan `bimbel`).

---

## 2. Lingkungan & Aturan Eksekusi
- **Workspace**: `C:\Users\FA506IC\Documents\Project ANTIGRAVITY\UKMPPD App`
- **Python 3.9** (memiliki `pypdf` & `Pillow`): `C:\Users\FA506IC\AppData\Local\Programs\Python\Python39\python.exe`
- **Repositori Sumber PDF Utama**: `D:\KEDOKTERAN\Materi Belajar\1 - UKMPPD`
- **GitHub Remote**: `https://github.com/asuszefone776-tech/UKNPDPD-App.git` (branch `main`).
- **Catatan**: `UKMPPD_Offline_Android.html` sengaja masuk `.gitignore` — jangan paksa upload ke GitHub.

---

## 3. Standar Kualitas Paket Soal (WAJIB DIPATUHI)
Setiap file JSON di `data/packs/` wajib memenuhi:
1. **Struktur**: `pack_info` (`id`, `judul`, `sumber`, `tipe`, `durasi_per_soal_detik`, `deskripsi`) dan `soal` (`nomor`, `bidang`, `pertanyaan`, `gambar_soal`, `opsi` A–E, `kunci_jawaban`, `pembahasan_umum`, `gambar_pembahasan`, `alasan_opsi` A–E).
2. **Bebas Duplikat & Opsi Rusak**: Tidak ada soal duplikat dalam 1 paket, tidak ada opsi ganda dalam 1 soal, dan tidak ada opsi rusak/placeholder.
3. **Anti-Bias AI**:
   - Distribusi `kunci_jawaban` A–E seimbang (tidak dominan A/B).
   - Panjang teks 5 opsi A–E homogen/setara (jawaban benar tidak boleh selalu paling panjang).
4. **Konsistensi Pembahasan**:
   - `pembahasan_umum` lengkap (2–4 kalimat klinis padat).
   - `alasan_opsi` A–E lengkap: opsi kunci wajib diawali `"BENAR. "`, 4 opsi lain wajib diawali `"SALAH. "` (**0 mismatch** dengan `kunci_jawaban`).
5. **Gambar Klinis**: Bila soal memiliki gambar dari PDF/web, simpan di `data/images/` dalam format `.webp` / `.jpg` dengan ukuran `< 200 KB` (maks 900px).

---

## 4. Status Pekerjaan Saat Ini & Tugas Lanjutan
- **Sudah Selesai**:
  - Seluruh fitur aplikasi CBT, Acak Soal/Opsi, Dropdown Kategori, Kompresor Gambar `< 200 KB`, Pencari Foto Medis, Prompt AI Anti-Bias, **Tombol `✦ Learn` (Learn with Gemini Sidebar + Mini Chrome Extension MV3 single-tab auto-paste di `chrome_extension_gemini/` & `data/UKMPPD_Learn_Gemini_Extension.zip`)**, **Modal Panduan & Tutorial Lengkap**, serta **Modal Progres & Riwayat Belajar (lihat skor + hapus progres satuan/semua)**.
  - **Total Bank Soal Aktif Terverifikasi**: **306 paket JSON** (**26.582 soal**, **0 JSON error**, **0 duplicate ID**, **0 internal duplicate**, **0 broken option**, **0 mismatch alasan_opsi**, **0 missing image**, **0 gambar > 200 KB**), termasuk:
    - **100 Paket Khusus SKDI** (Seri 1–5: **50 paket SKDI Tatalaksana** + **50 paket SKDI Diagnosis**, 60 soal/paket, distribusi kunci sempurna `12/12/12/12/12`).
    - Ekstraksi lengkap lintas bimbel: FDI (2020–Nov 2026 + AKTAPRO & UKNPDPD), Medsense (termasuk TO UKNPDPD 1–2 Mei 2026), UKDI Corner, Sejawat, Mediko (termasuk 7 Post Test Mei 2025), Ingenio (Complete Class + 5 paket Prediksi UKNPDPD Agu 2026), Atria, BoostMED, VOSMED, Optima, AKTAPRO.
  - **Sudah Tersinkronisasi Penuh**: `tools/update_packs.py` dan `tools/build_android_offline.py` sudah dijalankan bersih (`data/index.json`, `data/packs_bundle.js`, dan `UKMPPD_Offline_Android.html` ~63,2 MB lokal dengan 210 gambar klinis offline).
- **Catatan Lanjutan (Opsional)**:
  - Commit dan `git push origin main` ke GitHub (tanpa `UKMPPD_Offline_Android.html` yang sudah di-ignore `.gitignore`).
