# UCC UIKA — Website Unit Career Center

Website Unit Career Center (UCC) Universitas Ibn Khaldun Bogor. Dwibahasa (Indonesia/Inggris), gaya visual sama dengan website INCO UIKA.
Stack: Node.js 22 + Express + EJS + PostgreSQL 16 (render di server, tanpa framework front-end).

## Fitur
- Situs publik sesuai sitemap: Beranda, Profil, Lowongan & Magang, Mitra DUDI, Alumni & Tracer Study, Pengembangan Karier, Agenda & Event, Publikasi & IKU, Bantuan & FAQ (8 bagian, 35 halaman).
- 4 dashboard (jalur `/dashboard/...`, bukan `/mitra-dudi` agar tidak bentrok dengan halaman publik `/mitra-dudi`):
  - `/dashboard/mahasiswa-alumni` — profil & CV digital, lamaran, jadwal konseling, rekomendasi lowongan
  - `/dashboard/mitra-dudi` — pasang lowongan, ATS ringkas, campus hiring, bukti kerja sama
  - `/dashboard/fakultas-dan-prodi` — monitoring magang, status tracer study, pemetaan kurikulum
  - `/dashboard/admin-dan-pimpinan` — kurasi & verifikasi DUDI, penyaluran & IKU, ekspor akreditasi, CMS (`/konten`), audit
- CMS admin dengan CRUD untuk seluruh konten frontpage (33 resource) dan ekspor CSV.
- Verifikasi mitra: mitra baru berstatus `pending`; lowongan baru tayang setelah dikurasi admin (mitra tepercaya tayang langsung).
- Keamanan: CSRF, sesi aman, rate limit, honeypot, sanitasi HTML, CSV anti formula-injection, data alumni hanya tampil dengan persetujuan.

## Menjalankan
```bash
cp .env.example .env          # isi DATABASE_URL, SESSION_SECRET, ADMIN_PASSWORD
npm install
npm run setup                 # migrasi + seed dasar (membuat admin)
npm run setup:demo            # (opsional) tambah data contoh & akun demo
npm start                     # http://localhost:3000
npm run smoke                 # uji otomatis (butuh DB; memakai data demo)
```
Admin awal: `admin@uika-bogor.ac.id` (kata sandi dari `ADMIN_PASSWORD` di `.env`, atau dicetak saat seed).

## Akun demo (hanya setelah `setup:demo`)
Kata sandi semua akun: `Demo#2026ucc` — pimpinan@contoh.test, fakultas@contoh.test, mitra1/2/3@contoh.test, mahasiswa1/2@contoh.test, alumni1/2/3@contoh.test.
**Hapus akun demo sebelum produksi.** Seluruh isi contoh (perusahaan, lowongan, statistik) hanyalah data sampel.

## Catatan
- Angka IKU bersifat indikatif (penyaluran terverifikasi ÷ jumlah lulusan).
- Ganti logo di `public/img/` dan isi halaman lewat CMS.
