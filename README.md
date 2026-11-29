# InstaTrack v2.0 — Pendeteksi Unfollowers & Analisis Akun Instagram (100% Client-Side)

Website pendeteksi *unfollowers* dan analisis relasi akun Instagram **tanpa perlu login** (100% diproses secara lokal di browser menggunakan file resmi *Download Your Information* dari Instagram).

## ✨ Fitur Utama & Pembaruan v2.0
1. **Multi-Metode Input Fleksibel (Tanpa Login)**:
   - **File `.ZIP` Langsung**: Tarik & lepas file `.zip` dari Instagram tanpa perlu diekstrak.
   - **Pilih Folder Ekstrak (`📁`)**: Pilih langsung folder hasil ekstrak (atau drag & drop satu folder ke halaman web) sehingga semua file (`followers_1`, `followers_2`, `following`, dll.) otomatis terbaca sekaligus.
   - **Tambah / Gabung File (`➕`)**: Jika Anda awalnya baru memilih `followers_1.json`, Anda bisa menekan tombol **Tambah / Gabung File** di dashboard untuk menambahkan `following.json` atau `followers_2.json` tanpa mereset data sebelumnya.
   - **Dukungan Format Penuh**: Mendukung format `.JSON` maupun `.HTML` (Bahasa Indonesia & Inggris, struktur lama maupun struktur terbaru 2024–2026, serta nama file yang berubah seperti `following (1).json`).
2. **Panel Diagnostik Kelengkapan Data Otomatis**:
   - Menampilkan rincian setiap file yang berhasil terbaca beserta jumlah akunnya.
   - Memberikan peringatan otomatis jika salah satu file (`followers` atau `following`) belum diunggah, jika ada indikasi file `followers_2.json` yang terlewat, atau jika rentang tanggal unduhan dari Instagram bukan *"Sepanjang Waktu (All Time)"*.
3. **Analisis Relasi Lengkap**:
   - **Tidak Follback**, **Baru Unfollow (Perbandingan Riwayat Snapshot)**, **Fans (Belum Anda Follback)**, **Mutual Friends**, dan **Pending Follow Requests**.
4. **Statistik & Insight Mendalam (`📊`)**:
   - **Grafik Pertumbuhan Followers per Bulan**, **12 Followers Pertama & Terlama**, **Close Friends**, **Akun Diblokir/Dibatasi**, **Baru Saja Anda Unfollow**, dan **Disembunyikan dari Story**.
5. **Fitur Manajemen & Ekspor**:
   - **Whitelist (`★`)**, **Checklist Sudah Di-unfollow (`✓`)**, **Salin Daftar Username (`📋`)**, dan **Export CSV (`📥`)**.

## 🚀 Cara Menjalankan
Buka file [`index.html`](./index.html) langsung di browser Anda (Chrome, Edge, Firefox, atau Safari).
