// Konfigurasi semua resource yang dikelola lewat Admin CMS UCC.
const settings = require('../settings');

const F = (name, label, type = 'text', o = {}) => ({ name, label, type, ...o });
const C = (key, label, type = 'text', o = {}) => ({ key, label, type, ...o });
const now = (values) => { values.updated_at = new Date(); };
const PUB = F('published', 'Tampilkan di situs', 'checkbox', { default: true });
const SORT = F('sort', 'Urutan', 'number', { default: 0, help: 'Angka kecil tampil lebih dulu.' });

const ROLES = [['admin', 'Admin UCC'], ['pimpinan', 'Pimpinan (baca saja: IKU & ekspor)'], ['fakultas', 'Fakultas / Prodi'], ['mitra', 'Mitra DUDI'], ['mahasiswa', 'Mahasiswa / Alumni']];
const FAC = { type: 'fk', ref: { table: 'faculties', label: 'name_id' } };
const PRODI = { type: 'fk', ref: { from: 'prodi p JOIN faculties f ON f.id = p.faculty_id', value: 'p.id', label: "p.level || ' ' || p.name || ' — ' || f.code", order: 'f.id, p.name' } };
const COMPANY = { type: 'fk', ref: { table: 'companies', label: 'name', order: 'name' } };
const VAC_CAT = [['lowongan', 'Lowongan kerja'], ['magang_semester', 'Magang semester / MBKM'], ['magang_riset', 'Magang riset'], ['proyek_industri', 'Proyek industri']];
const EMP = [['fulltime', 'Full-time'], ['parttime', 'Part-time'], ['contract', 'Kontrak'], ['internship', 'Magang']];
const MODE = [['onsite', 'Di lokasi'], ['hybrid', 'Hybrid'], ['remote', 'Remote']];
const EVENT_TYPES = [['career_expo', 'Career expo'], ['job_fair', 'Job fair'], ['campus_hiring', 'Campus hiring'], ['walk_in', 'Walk-in interview'], ['webinar', 'Webinar industri'], ['alumni_talk', 'Alumni talk'], ['workshop', 'Workshop']];

const R = {};

// ---------------------------------------------------------------- SITUS
R.settings = {
  group: 'Situs', label: 'Pengaturan Situs', singular: 'Pengaturan', table: 'settings', pk: 'key', orderBy: 't.key',
  search: ['t.key', 't.value_id'],
  list: [C('key', 'Kunci'), C('value_id', 'Nilai (ID)', 'trunc'), C('value_en', 'Nilai (EN)', 'trunc')],
  fields: [F('key', 'Kunci', 'text', { required: true, readonlyOnEdit: true, help: 'mis. address, email, phone, whatsapp, hero_title, hero_subtitle, footer_about' }),
    F('value_id', 'Nilai (ID)', 'textarea'), F('value_en', 'Nilai (EN)', 'textarea')],
  after: () => settings.clear(),
};
R.pages = {
  group: 'Situs', label: 'Halaman (Profil, Panduan, dll.)', singular: 'Halaman', table: 'pages', orderBy: 't.slug', search: ['t.slug', 't.title_id', 't.title_en'],
  list: [C('slug', 'Alamat'), C('title_id', 'Judul'), C('updated_at', 'Diubah', 'datetime'), C('published', 'Tampil', 'bool')],
  fields: [F('slug', 'Alamat (slug)', 'slug', { required: true, allowSlash: true, help: 'Harus sama dengan alamat di sitemap tanpa "/" depan, mis. profil/visi-misi-dan-layanan' }),
    F('section', 'Bagian'), F('title_id', 'Judul (ID)', 'text', { required: true }), F('title_en', 'Judul (EN)'),
    F('summary_id', 'Ringkasan (ID)', 'textarea', { rows: 2 }), F('summary_en', 'Ringkasan (EN)', 'textarea', { rows: 2 }),
    F('body_id', 'Isi (ID)', 'html', { help: 'HTML diperbolehkan (h2, h3, p, ul, ol, table, a, img). Skrip dibuang otomatis.' }),
    F('body_en', 'Isi (EN)', 'html'), F('image', 'Gambar sampul', 'image'), SORT, PUB],
  before: (v) => now(v),
};
R.staff = {
  group: 'Situs', label: 'Pimpinan, Staf & Konselor', singular: 'Staf', table: 'staff', orderBy: `CASE t.kind WHEN 'pimpinan' THEN 0 WHEN 'staf' THEN 1 ELSE 2 END, t.sort, t.name`, search: ['t.name', 't.position_id'],
  list: [C('name', 'Nama'), C('kind', 'Kelompok', 'badge'), C('position_id', 'Jabatan'), C('specialization', 'Keahlian'), C('published', 'Tampil', 'bool')],
  filters: [{ name: 'kind', label: 'Kelompok', options: [['pimpinan', 'Pimpinan'], ['staf', 'Staf'], ['konselor', 'Konselor karier']] }],
  fields: [F('name', 'Nama (beserta gelar)', 'text', { required: true }), F('kind', 'Kelompok', 'select', { required: true, default: 'konselor', options: [['pimpinan', 'Pimpinan'], ['staf', 'Staf'], ['konselor', 'Konselor karier']] }),
    F('position_id', 'Jabatan (ID)'), F('position_en', 'Jabatan (EN)'), F('specialization', 'Bidang keahlian'), F('email', 'Email', 'email'), F('photo', 'Foto', 'image'),
    F('bio_id', 'Profil singkat (ID)', 'textarea', { rows: 3 }), F('bio_en', 'Profil singkat (EN)', 'textarea', { rows: 3 }), SORT, PUB],
};
R.faculties = {
  group: 'Situs', label: 'Fakultas', singular: 'Fakultas', table: 'faculties', orderBy: 't.id', search: ['t.name_id', 't.code'],
  list: [C('code', 'Kode'), C('name_id', 'Nama (ID)'), C('name_en', 'Nama (EN)')],
  fields: [F('code', 'Kode'), F('name_id', 'Nama (ID)', 'text', { required: true }), F('name_en', 'Nama (EN)')],
};
R.prodi = {
  group: 'Situs', label: 'Program Studi', singular: 'Program studi', table: 'prodi', from: 'prodi t JOIN faculties f ON f.id = t.faculty_id', select: 't.*, f.code AS faculty_code', orderBy: 'f.id, t.name', search: ['t.name', 'f.code'],
  list: [C('faculty_code', 'Fakultas'), C('name', 'Program studi'), C('level', 'Jenjang')],
  filters: [{ name: 'faculty_id', label: 'Fakultas', ref: { table: 'faculties', label: 'code' } }],
  fields: [F('faculty_id', 'Fakultas', 'fk', { ...FAC, required: true }), F('name', 'Nama program studi', 'text', { required: true }), F('level', 'Jenjang', 'select', { required: true, default: 'S1', options: ['D3', 'D4', 'S1', 'S2', 'S3'] })],
};
R.graduate_counts = {
  group: 'Situs', label: 'Jumlah Lulusan (penyebut tracer/IKU)', singular: 'Data lulusan', table: 'graduate_counts', from: 'graduate_counts t JOIN prodi p ON p.id = t.prodi_id', select: 't.*, p.name AS prodi_name', orderBy: 't.grad_year DESC, p.name', search: ['p.name'],
  list: [C('prodi_name', 'Program studi'), C('grad_year', 'Tahun lulus'), C('graduates', 'Jumlah lulusan')],
  fields: [F('prodi_id', 'Program studi', 'fk', { ...PRODI, required: true }), F('grad_year', 'Tahun lulus', 'number', { required: true }), F('graduates', 'Jumlah lulusan', 'number', { required: true, default: 0 })],
};
R.users = {
  group: 'Situs', label: 'Pengguna & Akun', singular: 'Pengguna', table: 'users', from: 'users t LEFT JOIN faculties f ON f.id = t.faculty_id LEFT JOIN companies c ON c.id = t.company_id', select: 't.*, f.code AS faculty_code, c.name AS company_name',
  orderBy: 't.created_at DESC', search: ['t.name', 't.email', 't.nim', 'c.name'], protectSelf: true,
  list: [C('name', 'Nama'), C('email', 'Email'), C('role', 'Peran', 'badge'), C('faculty_code', 'Fakultas'), C('company_name', 'Perusahaan'), C('active', 'Aktif', 'bool'), C('last_login', 'Login terakhir', 'datetime')],
  filters: [{ name: 'role', label: 'Peran', options: ROLES }],
  fields: [F('name', 'Nama lengkap', 'text', { required: true }), F('email', 'Email', 'email', { required: true }),
    F('password', 'Kata sandi', 'password', { target: 'password_hash', required: true, help: 'Wajib saat membuat akun. Saat mengubah: isi hanya bila ingin mengganti (min. 8 karakter).' }),
    F('role', 'Peran', 'select', { required: true, options: ROLES }), F('nim', 'NIM / No. identitas'), F('phone', 'Telepon'),
    F('faculty_id', 'Fakultas', 'fk', { ...FAC, help: 'Wajib untuk peran Fakultas/Prodi: menentukan data yang dilihat.' }), F('prodi_id', 'Program studi', 'fk', PRODI),
    F('grad_year', 'Tahun lulus', 'number'), F('is_alumni', 'Alumni', 'checkbox'),
    F('company_id', 'Perusahaan (peran Mitra)', 'fk', { ...COMPANY, help: 'Wajib untuk peran Mitra DUDI.' }), F('active', 'Akun aktif', 'checkbox', { default: true })],
  before: (v, c) => {
    if (!c.isCreate && String(c.existing.id) === String(c.req.user.id)) {
      if (v.active === false) c.errors.push('Anda tidak dapat menonaktifkan akun sendiri.');
      if (v.role && v.role !== 'admin') c.errors.push('Anda tidak dapat menurunkan peran akun sendiri.');
    }
    if (v.role === 'mitra' && !v.company_id) c.errors.push('Akun Mitra DUDI harus dikaitkan dengan perusahaan.');
    if (v.role === 'fakultas' && !v.faculty_id) c.errors.push('Akun Fakultas/Prodi harus dikaitkan dengan fakultas.');
  },
};

// ---------------------------------------------------------------- LOWONGAN & MAGANG
R.vacancies = {
  group: 'Lowongan & Magang', label: 'Lowongan & Magang', singular: 'Lowongan', table: 'vacancies', from: 'vacancies t JOIN companies c ON c.id = t.company_id',
  select: `t.*, c.name AS company_name, (SELECT count(*) FROM applications a WHERE a.vacancy_id = t.id)::int AS applicants`,
  orderBy: `CASE t.status WHEN 'pending' THEN 0 WHEN 'published' THEN 1 ELSE 2 END, t.created_at DESC`, search: ['t.title', 'c.name', 't.city'],
  list: [C('title', 'Posisi'), C('company_name', 'Perusahaan'), C('category', 'Kategori', 'badge'), C('employment_type', 'Tipe', 'badge'), C('deadline', 'Tenggat', 'date'), C('applicants', 'Pelamar'), C('status', 'Status', 'badge')],
  filters: [{ name: 'status', label: 'Status', options: [['draft', 'Draf'], ['pending', 'Menunggu kurasi'], ['published', 'Tayang'], ['closed', 'Ditutup'], ['rejected', 'Ditolak']] }, { name: 'category', label: 'Kategori', options: VAC_CAT }],
  fields: [F('company_id', 'Perusahaan', 'fk', { ...COMPANY, required: true }), F('title', 'Posisi', 'text', { required: true }),
    F('category', 'Kategori', 'select', { required: true, default: 'lowongan', options: VAC_CAT }), F('employment_type', 'Tipe', 'select', { required: true, default: 'fulltime', options: EMP }),
    F('work_mode', 'Moda kerja', 'select', { required: true, default: 'onsite', options: MODE }), F('city', 'Kota'), F('faculty_id', 'Fakultas sasaran', 'fk', FAC), F('target_prodi', 'Prodi sasaran (teks)'),
    F('skills', 'Keahlian (pisahkan koma)', 'text', { help: 'mis. Excel, Komunikasi, Python' }),
    F('description_id', 'Deskripsi (ID)', 'html'), F('description_en', 'Deskripsi (EN)', 'html'), F('requirements_id', 'Kualifikasi (ID)', 'textarea'), F('requirements_en', 'Kualifikasi (EN)', 'textarea'),
    F('benefits', 'Benefit', 'textarea', { rows: 2 }), F('salary_min', 'Gaji/uang saku min (Rp)', 'number'), F('salary_max', 'Gaji/uang saku maks (Rp)', 'number'), F('show_salary', 'Tampilkan rentang gaji di publik', 'checkbox'),
    F('slots', 'Jumlah posisi', 'number', { default: 1 }), F('deadline', 'Tenggat', 'date'), F('apply_url', 'Tautan pendaftaran eksternal (opsional)', 'url'),
    F('status', 'Status', 'select', { required: true, default: 'published', options: [['draft', 'Draf'], ['pending', 'Menunggu kurasi'], ['published', 'Tayang'], ['closed', 'Ditutup'], ['rejected', 'Ditolak']] }),
    F('review_note', 'Catatan kurasi (tampil ke mitra)', 'textarea', { rows: 2 })],
  before: (v, c) => {
    now(v);
    if (v.status === 'published' && !(c.existing && c.existing.published_at)) v.published_at = new Date();
    if (v.salary_min && v.salary_max && v.salary_min > v.salary_max) c.errors.push('Gaji minimum tidak boleh melebihi maksimum.');
  },
};
R.applications = {
  group: 'Lowongan & Magang', label: 'Lamaran (pemantauan)', singular: 'Lamaran', table: 'applications', noCreate: true,
  from: 'applications t JOIN vacancies v ON v.id = t.vacancy_id JOIN companies c ON c.id = v.company_id JOIN users u ON u.id = t.user_id',
  select: 't.*, v.title AS vacancy_title, c.name AS company_name, u.name AS applicant_name', orderBy: 't.created_at DESC', search: ['u.name', 'v.title', 'c.name'],
  list: [C('applicant_name', 'Pelamar'), C('vacancy_title', 'Posisi'), C('company_name', 'Perusahaan'), C('status', 'Status', 'badge'), C('created_at', 'Masuk', 'datetime')],
  filters: [{ name: 'status', label: 'Status', options: ['dikirim', 'ditinjau', 'shortlist', 'wawancara', 'diterima', 'ditolak', 'ditarik'] }],
  fields: [F('status', 'Status', 'select', { required: true, options: ['dikirim', 'ditinjau', 'shortlist', 'wawancara', 'diterima', 'ditolak', 'ditarik'] }), F('feedback', 'Umpan balik ke pelamar', 'textarea', { rows: 2 })],
  before: (v) => now(v),
  showReadonly: ['applicant_name', 'vacancy_title', 'company_name', 'cover_note'],
};
R.vacancy_reports = {
  group: 'Lowongan & Magang', label: 'Pengaduan Lowongan Fiktif', singular: 'Pengaduan', table: 'vacancy_reports', noCreate: true,
  orderBy: `CASE t.status WHEN 'baru' THEN 0 WHEN 'ditinjau' THEN 1 ELSE 2 END, t.created_at DESC`, search: ['t.ticket_code', 't.company_name', 't.details'],
  list: [C('ticket_code', 'Kode', 'code'), C('company_name', 'Perusahaan'), C('reason', 'Alasan', 'badge'), C('status', 'Status', 'badge'), C('created_at', 'Masuk', 'datetime')],
  filters: [{ name: 'status', label: 'Status', options: ['baru', 'ditinjau', 'terbukti', 'tidak_terbukti', 'selesai'] }],
  fields: [F('status', 'Status', 'select', { required: true, options: [['baru', 'Baru'], ['ditinjau', 'Ditinjau'], ['terbukti', 'Terbukti — lowongan ditarik'], ['tidak_terbukti', 'Tidak terbukti'], ['selesai', 'Selesai']] }), F('admin_note', 'Tanggapan untuk pelapor (tampil di pelacakan)', 'textarea', { rows: 3 })],
  before: (v) => now(v),
  after: async ({ id, values }) => {
    // lowongan yang terbukti fiktif langsung ditutup
    if (values.status === 'terbukti') {
      const { query } = require('../db');
      await query(`UPDATE vacancies SET status = 'rejected', review_note = 'Ditarik karena pengaduan terbukti.', updated_at = now() WHERE id = (SELECT vacancy_id FROM vacancy_reports WHERE id = $1)`, [id]);
    }
  },
  showReadonly: ['company_name', 'reason', 'details', 'evidence_url', 'reporter_name', 'reporter_email'],
};
R.internships = {
  group: 'Lowongan & Magang', label: 'Data Magang', singular: 'Magang', table: 'internships',
  from: 'internships t JOIN users u ON u.id = t.user_id LEFT JOIN companies c ON c.id = t.company_id', select: 't.*, u.name AS student_name, COALESCE(c.name, t.company_name) AS org', orderBy: 't.created_at DESC', search: ['u.name', 'c.name', 't.company_name'],
  list: [C('student_name', 'Mahasiswa'), C('org', 'Instansi'), C('scheme', 'Skema', 'badge'), C('start_date', 'Mulai', 'date'), C('end_date', 'Selesai', 'date'), C('status', 'Status', 'badge')],
  filters: [{ name: 'status', label: 'Status', options: ['diterima', 'berjalan', 'selesai', 'berhenti'] }, { name: 'scheme', label: 'Skema', options: [['mbkm', 'MBKM'], ['semester', 'Magang semester'], ['riset', 'Riset'], ['proyek', 'Proyek industri']] }],
  fields: [F('user_id', 'Mahasiswa', 'fk', { type: 'fk', required: true, ref: { table: 'users', label: "name || ' (' || email || ')'", order: 'name', where: "role = 'mahasiswa'" } }),
    F('company_id', 'Perusahaan', 'fk', COMPANY), F('company_name', 'Nama instansi (bila bukan mitra terdaftar)'),
    F('scheme', 'Skema', 'select', { required: true, default: 'semester', options: [['mbkm', 'MBKM'], ['semester', 'Magang semester'], ['riset', 'Riset'], ['proyek', 'Proyek industri']] }),
    F('start_date', 'Mulai', 'date'), F('end_date', 'Selesai', 'date'), F('status', 'Status', 'select', { required: true, default: 'berjalan', options: ['diterima', 'berjalan', 'selesai', 'berhenti'] }),
    F('campus_supervisor', 'Dosen pembimbing'), F('company_supervisor', 'Pembimbing lapangan'), F('final_score', 'Nilai akhir'), F('notes', 'Catatan', 'textarea', { rows: 2 })],
  before: (v) => now(v),
};

// ---------------------------------------------------------------- MITRA DUDI
R.companies = {
  group: 'Mitra DUDI', label: 'Perusahaan / DUDI', singular: 'Perusahaan', table: 'companies', orderBy: `CASE t.status WHEN 'pending' THEN 0 ELSE 1 END, t.name`, search: ['t.name', 't.sector', 't.city', 't.contact_email'],
  list: [C('name', 'Perusahaan'), C('sector', 'Sektor'), C('size', 'Skala', 'badge'), C('city', 'Kota'), C('trusted', 'Tepercaya', 'bool'), C('status', 'Verifikasi', 'badge')],
  filters: [{ name: 'status', label: 'Verifikasi', options: [['pending', 'Menunggu'], ['verified', 'Terverifikasi'], ['rejected', 'Ditolak'], ['suspended', 'Ditangguhkan']] }],
  fields: [F('name', 'Nama perusahaan', 'text', { required: true }), F('slug', 'Slug', 'slug', { required: true, from: 'name' }), F('sector', 'Sektor industri'),
    F('size', 'Skala usaha', 'select', { options: [['mikro', 'Mikro'], ['kecil', 'Kecil'], ['menengah', 'Menengah'], ['besar', 'Besar']] }), F('city', 'Kota'), F('website', 'Situs web', 'url'), F('logo', 'Logo', 'image'),
    F('description_id', 'Profil (ID)', 'textarea'), F('description_en', 'Profil (EN)', 'textarea'),
    F('contact_name', 'Narahubung'), F('contact_email', 'Email narahubung', 'email'), F('contact_phone', 'Telepon narahubung'), F('nib', 'NIB / identitas usaha'),
    F('status', 'Status verifikasi', 'select', { required: true, default: 'pending', options: [['pending', 'Menunggu'], ['verified', 'Terverifikasi'], ['rejected', 'Ditolak'], ['suspended', 'Ditangguhkan']] }),
    F('trusted', 'Mitra tepercaya (lowongan langsung tayang)', 'checkbox'), F('verification_note', 'Catatan verifikasi (tampil ke mitra)', 'textarea', { rows: 2 }), F('show_in_directory', 'Tampil di direktori publik', 'checkbox', { default: true })],
  before: (v, c) => {
    now(v);
    const was = c.existing && c.existing.status;
    if (v.status === 'verified' && was !== 'verified') { v.verified_at = new Date(); v.verified_by = c.req.user.id; }
  },
};
R.company_hiring_history = {
  group: 'Mitra DUDI', label: 'Riwayat Rekrutmen Mitra', singular: 'Riwayat', table: 'company_hiring_history', from: 'company_hiring_history t JOIN companies c ON c.id = t.company_id', select: 't.*, c.name AS company_name', orderBy: 't.year DESC, c.name', search: ['c.name'],
  list: [C('company_name', 'Perusahaan'), C('year', 'Tahun'), C('hired', 'Direkrut'), C('interns', 'Pemagang')],
  fields: [F('company_id', 'Perusahaan', 'fk', { ...COMPANY, required: true }), F('year', 'Tahun', 'number', { required: true }), F('hired', 'Lulusan direkrut', 'number', { default: 0 }), F('interns', 'Pemagang', 'number', { default: 0 }), F('note', 'Catatan')],
};
R.recruitment_packages = {
  group: 'Mitra DUDI', label: 'Paket Rekrutmen & Branding', singular: 'Paket', table: 'recruitment_packages', orderBy: 't.sort, t.id', search: ['t.name_id'],
  list: [C('name_id', 'Paket'), C('kind', 'Jenis', 'badge'), C('price_text', 'Biaya'), C('published', 'Tampil', 'bool')],
  fields: [F('name_id', 'Nama (ID)', 'text', { required: true }), F('name_en', 'Nama (EN)'), F('kind', 'Jenis', 'select', { required: true, options: [['campus_hiring', 'Campus hiring'], ['job_talk', 'Job talk'], ['booth', 'Booth career fair'], ['branding', 'Branding'], ['walk_in', 'Walk-in interview']] }),
    F('description_id', 'Deskripsi (ID)', 'textarea'), F('description_en', 'Deskripsi (EN)', 'textarea'), F('inclusions_id', 'Termasuk (ID, satu per baris)', 'textarea'), F('inclusions_en', 'Termasuk (EN, satu per baris)', 'textarea'),
    F('price_text', 'Biaya / skema (teks)', 'text', { help: 'mis. "Gratis untuk mitra tepercaya" atau "Rp 2.500.000"' }), SORT, PUB],
};
R.hiring_requests = {
  group: 'Mitra DUDI', label: 'Permintaan Campus Hiring', singular: 'Permintaan', table: 'hiring_requests', noCreate: true,
  from: 'hiring_requests t JOIN companies c ON c.id = t.company_id', select: 't.*, c.name AS company_name', orderBy: `CASE t.status WHEN 'diajukan' THEN 0 ELSE 1 END, t.created_at DESC`, search: ['c.name', 't.details'],
  list: [C('company_name', 'Perusahaan'), C('kind', 'Jenis', 'badge'), C('preferred_date', 'Tanggal diminta', 'date'), C('expected_participants', 'Perkiraan peserta'), C('status', 'Status', 'badge')],
  filters: [{ name: 'status', label: 'Status', options: ['diajukan', 'disetujui', 'dijadwalkan', 'ditolak', 'selesai'] }],
  fields: [F('status', 'Status', 'select', { required: true, options: ['diajukan', 'disetujui', 'dijadwalkan', 'ditolak', 'selesai'] }), F('event_id', 'Event terkait', 'fk', { type: 'fk', ref: { table: 'events', label: 'title_id', order: 'start_at DESC' } }), F('admin_note', 'Catatan untuk mitra', 'textarea', { rows: 3 })],
  before: (v) => now(v),
  showReadonly: ['company_name', 'kind', 'preferred_date', 'target_prodi', 'expected_participants', 'details'],
};
R.talent_requests = {
  group: 'Mitra DUDI', label: 'Permintaan Kandidat Terkurasi', singular: 'Permintaan', table: 'talent_requests', noCreate: true, orderBy: `CASE t.status WHEN 'baru' THEN 0 WHEN 'dikurasi' THEN 1 ELSE 2 END, t.created_at DESC`, search: ['t.ticket_code', 't.company_name', 't.competencies'],
  list: [C('ticket_code', 'Kode', 'code'), C('company_name', 'Perusahaan'), C('prodi_target', 'Prodi'), C('headcount', 'Jumlah'), C('needed_by', 'Dibutuhkan', 'date'), C('status', 'Status', 'badge')],
  filters: [{ name: 'status', label: 'Status', options: ['baru', 'dikurasi', 'dikirim', 'selesai', 'ditolak'] }],
  fields: [F('status', 'Status', 'select', { required: true, options: ['baru', 'dikurasi', 'dikirim', 'selesai', 'ditolak'] }), F('admin_note', 'Tanggapan untuk mitra (tampil di pelacakan)', 'textarea', { rows: 3 })],
  before: (v) => now(v),
  showReadonly: ['company_name', 'contact_name', 'contact_email', 'contact_phone', 'prodi_target', 'competencies', 'headcount', 'needed_by', 'details'],
};
R.testimonials = {
  group: 'Mitra DUDI', label: 'Testimoni (pengguna lulusan & alumni)', singular: 'Testimoni', table: 'testimonials', orderBy: 't.kind, t.sort, t.id DESC', search: ['t.person_name', 't.company_name', 't.quote_id'],
  list: [C('person_name', 'Nama'), C('kind', 'Jenis', 'badge'), C('company_name', 'Perusahaan'), C('quote_id', 'Kutipan', 'trunc'), C('consent_given', 'Izin', 'bool'), C('published', 'Tampil', 'bool')],
  filters: [{ name: 'kind', label: 'Jenis', options: [['pengguna', 'Pengguna lulusan (mitra)'], ['alumni', 'Cerita alumni']] }],
  fields: [F('kind', 'Jenis', 'select', { required: true, options: [['pengguna', 'Pengguna lulusan (mitra)'], ['alumni', 'Cerita alumni']] }), F('person_name', 'Nama', 'text', { required: true }), F('role_label', 'Jabatan'), F('company_name', 'Perusahaan'),
    F('prodi_id', 'Prodi (alumni)', 'fk', PRODI), F('photo', 'Foto', 'image'), F('quote_id', 'Kutipan (ID)', 'textarea', { required: true, rows: 2 }), F('quote_en', 'Kutipan (EN)', 'textarea', { rows: 2 }),
    F('body_id', 'Cerita lengkap (ID)', 'textarea'), F('body_en', 'Cerita lengkap (EN)', 'textarea'), F('career_path', 'Jejak karier', 'text', { help: 'mis. Staf IT → Supervisor → Manajer' }),
    F('consent_given', 'Narasumber telah memberi izin tampil', 'checkbox'), SORT, PUB],
  before: (v, c) => { if (v.published && !v.consent_given) c.errors.push('Testimoni hanya boleh tampil bila narasumber telah memberi izin.'); },
};

// ---------------------------------------------------------------- ALUMNI
R.alumni_chapters = {
  group: 'Alumni', label: 'Bab Wilayah Ikatan Alumni', singular: 'Bab wilayah', table: 'alumni_chapters', orderBy: 't.sort, t.name', search: ['t.name', 't.region'],
  list: [C('name', 'Nama bab'), C('region', 'Wilayah'), C('contact_name', 'Narahubung'), C('members_estimate', 'Anggota (perkiraan)'), C('published', 'Tampil', 'bool')],
  fields: [F('name', 'Nama bab', 'text', { required: true }), F('region', 'Wilayah'), F('contact_name', 'Narahubung'), F('contact_info', 'Kontak (email/WA/IG)'), F('description_id', 'Deskripsi (ID)', 'textarea'), F('description_en', 'Deskripsi (EN)', 'textarea'),
    F('url', 'Tautan', 'url'), F('members_estimate', 'Perkiraan anggota', 'number'), SORT, PUB],
};
R.alumni_enterprises = {
  group: 'Alumni', label: 'Usaha Alumni (UMKM)', singular: 'Usaha alumni', table: 'alumni_enterprises', orderBy: 't.sort, t.name', search: ['t.name', 't.owner_name', 't.sector'],
  list: [C('name', 'Usaha'), C('owner_name', 'Pemilik'), C('sector', 'Sektor'), C('city', 'Kota'), C('consent_given', 'Izin', 'bool'), C('published', 'Tampil', 'bool')],
  fields: [F('name', 'Nama usaha', 'text', { required: true }), F('owner_name', 'Nama pemilik (alumni)', 'text', { required: true }), F('sector', 'Sektor'), F('city', 'Kota'), F('description_id', 'Deskripsi (ID)', 'textarea'), F('description_en', 'Deskripsi (EN)', 'textarea'),
    F('website', 'Situs web', 'url'), F('instagram', 'Instagram'), F('photo', 'Foto', 'image'), F('consent_given', 'Pemilik telah memberi izin tampil', 'checkbox'), SORT, PUB],
  before: (v, c) => { if (v.published && !v.consent_given) c.errors.push('Usaha hanya boleh tampil bila pemilik telah memberi izin.'); },
};
R.tracer_responses = {
  group: 'Alumni', label: 'Jawaban Tracer Study', singular: 'Jawaban', table: 'tracer_responses', noCreate: true,
  from: 'tracer_responses t JOIN users u ON u.id = t.user_id LEFT JOIN prodi p ON p.id = t.prodi_id', select: 't.*, u.name AS alumni_name, p.name AS prodi_name', orderBy: 't.created_at DESC', search: ['u.name', 'p.name', 't.employer'],
  list: [C('alumni_name', 'Alumni'), C('prodi_name', 'Prodi'), C('survey_year', 'Tahun survei'), C('work_status', 'Status', 'badge'), C('months_to_job', 'Masa tunggu (bln)'), C('field_relevance', 'Kesesuaian (1-5)')],
  filters: [{ name: 'work_status', label: 'Status', options: ['bekerja', 'wirausaha', 'studi_lanjut', 'mencari', 'belum_mencari'] }],
  fields: [F('work_status', 'Status', 'select', { required: true, options: ['bekerja', 'wirausaha', 'studi_lanjut', 'mencari', 'belum_mencari'] })],
  showReadonly: ['alumni_name', 'prodi_name', 'survey_year', 'grad_year', 'employer', 'sector', 'job_title', 'city', 'salary_range', 'months_to_job', 'field_relevance', 'level_match', 'satisfaction', 'skills_gap', 'feedback'],
};

// ---------------------------------------------------------------- PENGEMBANGAN KARIER
R.counseling_slots = {
  group: 'Pengembangan Karier', label: 'Jadwal Konseling & Klinik', singular: 'Slot', table: 'counseling_slots',
  from: 'counseling_slots t LEFT JOIN staff s ON s.id = t.counselor_id', select: `t.*, s.name AS counselor_name, (SELECT count(*) FROM counseling_bookings b WHERE b.slot_id = t.id AND b.status <> 'batal')::int AS booked`,
  orderBy: 't.starts_at DESC', search: ['s.name', 't.location'],
  list: [C('starts_at', 'Waktu', 'datetime'), C('kind', 'Jenis', 'badge'), C('counselor_name', 'Konselor'), C('mode', 'Moda', 'badge'), C('booked', 'Terisi', 'quotaOf', { of: 'quota' }), C('status', 'Status', 'badge')],
  filters: [{ name: 'kind', label: 'Jenis', options: [['konseling', 'Konseling karier'], ['review_cv', 'Review CV'], ['simulasi_wawancara', 'Simulasi wawancara'], ['asesmen', 'Asesmen']] }],
  fields: [F('kind', 'Jenis', 'select', { required: true, options: [['konseling', 'Konseling karier'], ['review_cv', 'Review CV & portofolio'], ['simulasi_wawancara', 'Simulasi wawancara'], ['asesmen', 'Asesmen']] }),
    F('counselor_id', 'Konselor', 'fk', { type: 'fk', ref: { table: 'staff', label: 'name', order: 'name', where: "kind = 'konselor'" } }), F('starts_at', 'Mulai', 'datetime', { required: true }), F('duration_min', 'Durasi (menit)', 'number', { default: 45 }),
    F('mode', 'Moda', 'select', { required: true, default: 'offline', options: [['offline', 'Tatap muka'], ['online', 'Daring']] }), F('location', 'Lokasi / tautan'), F('quota', 'Kuota', 'number', { required: true, default: 1 }),
    F('status', 'Status', 'select', { required: true, default: 'open', options: [['open', 'Dibuka'], ['closed', 'Ditutup'], ['done', 'Selesai']] }), F('notes', 'Catatan', 'textarea', { rows: 2 })],
};
R.counseling_bookings = {
  group: 'Pengembangan Karier', label: 'Pemesanan Konseling', singular: 'Pemesanan', table: 'counseling_bookings', noCreate: true,
  from: 'counseling_bookings t JOIN counseling_slots s ON s.id = t.slot_id JOIN users u ON u.id = t.user_id', select: 't.*, u.name AS student_name, s.starts_at, s.kind', orderBy: 's.starts_at DESC', search: ['u.name', 't.topic'],
  list: [C('student_name', 'Mahasiswa'), C('kind', 'Jenis', 'badge'), C('starts_at', 'Waktu', 'datetime'), C('topic', 'Topik', 'trunc'), C('status', 'Status', 'badge')],
  filters: [{ name: 'status', label: 'Status', options: ['dipesan', 'hadir', 'batal', 'tidak_hadir'] }],
  fields: [F('status', 'Status', 'select', { required: true, options: ['dipesan', 'hadir', 'batal', 'tidak_hadir'] }), F('counselor_note', 'Catatan konselor (tampil ke mahasiswa)', 'textarea', { rows: 3 })],
  showReadonly: ['student_name', 'kind', 'starts_at', 'topic'],
};
R.skill_modules = {
  group: 'Pengembangan Karier', label: 'Modul Keterampilan Industri', singular: 'Modul', table: 'skill_modules', orderBy: 't.category, t.sort, t.id', search: ['t.title_id', 't.title_en'],
  list: [C('title_id', 'Modul'), C('category', 'Kategori', 'badge'), C('duration_min', 'Durasi (mnt)'), C('published', 'Tampil', 'bool')],
  filters: [{ name: 'category', label: 'Kategori', options: [['soft_skills', 'Soft skills'], ['literasi_digital', 'Literasi digital'], ['etika_kerja', 'Etika kerja']] }],
  fields: [F('title_id', 'Judul (ID)', 'text', { required: true }), F('title_en', 'Judul (EN)'), F('slug', 'Slug', 'slug', { required: true, from: 'title_id' }),
    F('category', 'Kategori', 'select', { required: true, options: [['soft_skills', 'Soft skills'], ['literasi_digital', 'Literasi digital'], ['etika_kerja', 'Etika kerja']] }),
    F('summary_id', 'Ringkasan (ID)', 'textarea', { rows: 2 }), F('summary_en', 'Ringkasan (EN)', 'textarea', { rows: 2 }), F('body_id', 'Isi (ID)', 'html'), F('body_en', 'Isi (EN)', 'html'),
    F('duration_min', 'Durasi (menit)', 'number'), F('video_url', 'Tautan video (YouTube)', 'url'), SORT, PUB],
};
R.resources = {
  group: 'Pengembangan Karier', label: 'Bank Template & Panduan', singular: 'Berkas', table: 'resources', orderBy: 't.kind, t.sort, t.id', search: ['t.title_id', 't.category'],
  list: [C('title_id', 'Judul'), C('kind', 'Jenis', 'badge'), C('category', 'Kategori'), C('published', 'Tampil', 'bool')],
  fields: [F('kind', 'Jenis', 'select', { required: true, options: [['template', 'Template'], ['panduan', 'Panduan']] }), F('category', 'Kategori', 'text', { help: 'mis. CV, Surat Lamaran, Wawancara, Portofolio' }),
    F('title_id', 'Judul (ID)', 'text', { required: true }), F('title_en', 'Judul (EN)'), F('description_id', 'Deskripsi (ID)', 'textarea', { rows: 2 }), F('description_en', 'Deskripsi (EN)', 'textarea', { rows: 2 }),
    F('file', 'Berkas unggahan', 'file'), F('url', 'atau tautan', 'url'), SORT, PUB],
};
R.quiz_questions = {
  group: 'Pengembangan Karier', label: 'Soal Tes Minat & Kesiapan', singular: 'Soal', table: 'quiz_questions', orderBy: 't.quiz, t.sort, t.id', search: ['t.text_id', 't.dimension'],
  list: [C('quiz', 'Tes', 'badge'), C('dimension', 'Dimensi'), C('text_id', 'Pernyataan', 'trunc'), C('published', 'Tampil', 'bool')],
  filters: [{ name: 'quiz', label: 'Tes', options: [['minat', 'Minat (RIASEC)'], ['kesiapan', 'Kesiapan kerja']] }],
  fields: [F('quiz', 'Tes', 'select', { required: true, options: [['minat', 'Minat (RIASEC)'], ['kesiapan', 'Kesiapan kerja']] }), F('dimension', 'Dimensi', 'text', { required: true, help: 'Minat: R, I, A, S, E, C. Kesiapan: self, komunikasi, teknis, jejaring, dokumen.' }),
    F('text_id', 'Pernyataan (ID)', 'textarea', { required: true, rows: 2 }), F('text_en', 'Pernyataan (EN)', 'textarea', { rows: 2 }), SORT, PUB],
};
R.interview_questions = {
  group: 'Pengembangan Karier', label: 'Bank Pertanyaan Wawancara', singular: 'Pertanyaan', table: 'interview_questions', orderBy: 't.category, t.sort, t.id', search: ['t.question_id', 't.category'],
  list: [C('category', 'Kategori'), C('question_id', 'Pertanyaan', 'trunc'), C('published', 'Tampil', 'bool')],
  fields: [F('category', 'Kategori', 'text', { required: true, help: 'mis. Perkenalan, Motivasi, Perilaku (STAR), Teknis, Etika' }), F('question_id', 'Pertanyaan (ID)', 'textarea', { required: true, rows: 2 }), F('question_en', 'Pertanyaan (EN)', 'textarea', { rows: 2 }),
    F('tips_id', 'Tips menjawab (ID)', 'textarea', { rows: 2 }), F('tips_en', 'Tips menjawab (EN)', 'textarea', { rows: 2 }), SORT, PUB],
};

// ---------------------------------------------------------------- AGENDA
R.events = {
  group: 'Agenda', label: 'Event & Kegiatan', singular: 'Event', table: 'events', orderBy: 't.start_at DESC', search: ['t.title_id', 't.title_en', 't.location'],
  list: [C('title_id', 'Event'), C('type', 'Jenis', 'badge'), C('start_at', 'Waktu', 'datetime'), C('location', 'Lokasi'), C('published', 'Tampil', 'bool')],
  filters: [{ name: 'type', label: 'Jenis', options: EVENT_TYPES }],
  fields: [F('title_id', 'Judul (ID)', 'text', { required: true }), F('title_en', 'Judul (EN)'), F('slug', 'Slug', 'slug', { required: true, from: 'title_id' }), F('type', 'Jenis', 'select', { required: true, options: EVENT_TYPES }),
    F('start_at', 'Mulai', 'datetime', { required: true }), F('end_at', 'Selesai', 'datetime'), F('mode', 'Moda', 'select', { required: true, default: 'offline', options: [['offline', 'Tatap muka'], ['online', 'Daring'], ['hybrid', 'Hybrid']] }), F('location', 'Lokasi / tautan'),
    F('company_id', 'Perusahaan (campus hiring)', 'fk', COMPANY), F('quota', 'Kuota pendaftaran', 'number', { help: 'Kosongkan bila tanpa batas.' }),
    F('description_id', 'Deskripsi (ID)', 'html'), F('description_en', 'Deskripsi (EN)', 'html'), F('recording_url', 'Tautan rekaman', 'url'), F('gallery_url', 'Tautan galeri', 'url'), F('doc_url', 'Tautan dokumen/materi', 'url'), F('image', 'Poster', 'image'), PUB],
};
R.event_registrations = {
  group: 'Agenda', label: 'Pendaftar Event', singular: 'Pendaftar', table: 'event_registrations', noCreate: true,
  from: 'event_registrations t JOIN events e ON e.id = t.event_id', select: 't.*, e.title_id AS event_title', orderBy: 't.created_at DESC', search: ['t.name', 't.email', 't.reg_code', 'e.title_id'],
  list: [C('reg_code', 'Kode', 'code'), C('name', 'Nama'), C('event_title', 'Event'), C('affiliation', 'Asal'), C('status', 'Status', 'badge')],
  filters: [{ name: 'status', label: 'Status', options: ['terdaftar', 'hadir', 'batal'] }],
  fields: [F('status', 'Status', 'select', { required: true, options: ['terdaftar', 'hadir', 'batal'] })],
  showReadonly: ['name', 'email', 'phone', 'affiliation', 'event_title'],
};

// ---------------------------------------------------------------- PUBLIKASI & IKU
R.placement_records = {
  group: 'Publikasi & IKU', label: 'Data Penyaluran Lulusan', singular: 'Penyaluran', table: 'placement_records',
  from: 'placement_records t LEFT JOIN faculties f ON f.id = t.faculty_id LEFT JOIN prodi p ON p.id = t.prodi_id', select: 't.*, f.code AS faculty_code, p.name AS prodi_name', orderBy: 't.placement_year DESC, t.id DESC', search: ['t.person_name', 't.company_name', 'p.name'],
  list: [C('person_name', 'Nama'), C('faculty_code', 'Fakultas'), C('prodi_name', 'Prodi'), C('kind', 'Jenis', 'badge'), C('company_name', 'Instansi'), C('placement_year', 'Tahun'), C('verified', 'Terverifikasi', 'bool')],
  filters: [{ name: 'kind', label: 'Jenis', options: [['kerja', 'Bekerja'], ['magang', 'Magang'], ['wirausaha', 'Wirausaha'], ['studi_lanjut', 'Studi lanjut']] }, { name: 'placement_year', label: 'Tahun', options: [2023, 2024, 2025, 2026].map(String) }],
  fields: [F('person_name', 'Nama lulusan', 'text', { required: true }), F('user_id', 'Akun (opsional)', 'fk', { type: 'fk', ref: { table: 'users', label: "name || ' (' || email || ')'", order: 'name', where: "role = 'mahasiswa'" } }),
    F('prodi_id', 'Program studi', 'fk', PRODI), F('faculty_id', 'Fakultas', 'fk', FAC), F('grad_year', 'Tahun lulus', 'number'), F('placement_year', 'Tahun penyaluran', 'number', { required: true }),
    F('kind', 'Jenis', 'select', { required: true, options: [['kerja', 'Bekerja'], ['magang', 'Magang'], ['wirausaha', 'Wirausaha'], ['studi_lanjut', 'Studi lanjut']] }),
    F('company_id', 'Perusahaan mitra', 'fk', COMPANY), F('company_name', 'Nama instansi (bila bukan mitra)'), F('position', 'Posisi'),
    F('source', 'Sumber data', 'select', { required: true, default: 'manual', options: [['platform', 'Platform UCC'], ['manual', 'Input manual'], ['tracer', 'Tracer study'], ['event', 'Event rekrutmen']] }),
    F('verified', 'Terverifikasi (dihitung di IKU)', 'checkbox'), F('evidence_id', 'Bukti', 'fk', { type: 'fk', ref: { table: 'evidence_documents', label: 'title', order: 'doc_date DESC' } })],
  before: async (v, c) => {
    if (v.prodi_id && !v.faculty_id) { const { one } = require('../db'); const p = await one('SELECT faculty_id FROM prodi WHERE id = $1', [v.prodi_id]); if (p) v.faculty_id = p.faculty_id; }
  },
};
R.publications = {
  group: 'Publikasi & IKU', label: 'Laporan & Infografis', singular: 'Publikasi', table: 'publications', orderBy: 't.year DESC NULLS LAST, t.id DESC', search: ['t.title_id'],
  list: [C('title_id', 'Judul'), C('kind', 'Jenis', 'badge'), C('year', 'Tahun'), C('published', 'Tampil', 'bool')],
  filters: [{ name: 'kind', label: 'Jenis', options: [['laporan_tracer', 'Laporan tracer/kebekerjaan'], ['profil_pengguna', 'Profil pengguna lulusan'], ['infografis', 'Infografis'], ['laporan_lain', 'Laporan lain']] }],
  fields: [F('kind', 'Jenis', 'select', { required: true, options: [['laporan_tracer', 'Laporan tracer/kebekerjaan'], ['profil_pengguna', 'Profil pengguna lulusan'], ['infografis', 'Infografis'], ['laporan_lain', 'Laporan lain']] }),
    F('title_id', 'Judul (ID)', 'text', { required: true }), F('title_en', 'Judul (EN)'), F('year', 'Tahun', 'number'), F('faculty_id', 'Fakultas (bila per fakultas)', 'fk', FAC),
    F('summary_id', 'Ringkasan (ID)', 'textarea'), F('summary_en', 'Ringkasan (EN)', 'textarea'), F('file', 'Berkas (PDF dsb.)', 'file'), F('image', 'Gambar / infografis', 'image'), PUB],
};
R.evidence_documents = {
  group: 'Publikasi & IKU', label: 'Repositori Bukti Penyaluran', singular: 'Dokumen', table: 'evidence_documents', from: 'evidence_documents t LEFT JOIN companies c ON c.id = t.company_id', select: 't.*, c.name AS company_name', orderBy: 't.doc_date DESC NULLS LAST, t.id DESC', search: ['t.title', 't.doc_number', 'c.name'],
  list: [C('title', 'Dokumen'), C('kind', 'Jenis', 'badge'), C('company_name', 'Mitra'), C('doc_date', 'Tanggal', 'date'), C('is_public', 'Publik', 'bool')],
  filters: [{ name: 'kind', label: 'Jenis', options: [['berita_acara', 'Berita acara'], ['mou_rekrutmen', 'MoU/MoA rekrutmen'], ['rekap_magang', 'Rekap magang'], ['lainnya', 'Lainnya']] }],
  fields: [F('kind', 'Jenis', 'select', { required: true, options: [['berita_acara', 'Berita acara'], ['mou_rekrutmen', 'MoU/MoA rekrutmen'], ['rekap_magang', 'Rekap magang'], ['lainnya', 'Lainnya']] }), F('title', 'Judul', 'text', { required: true }),
    F('company_id', 'Mitra', 'fk', COMPANY), F('doc_number', 'Nomor dokumen'), F('doc_date', 'Tanggal dokumen', 'date'), F('file', 'Berkas', 'file'), F('notes', 'Catatan', 'textarea', { rows: 2 }),
    F('is_public', 'Tampilkan di situs publik (metadata & berkas)', 'checkbox', { help: 'Aktifkan hanya bila dokumen memang boleh dipublikasikan dan tidak memuat data pribadi.' })],
};

// ---------------------------------------------------------------- BANTUAN
R.faqs = {
  group: 'Bantuan', label: 'FAQ', singular: 'FAQ', table: 'faqs', orderBy: 't.audience, t.sort, t.id', search: ['t.q_id', 't.q_en', 't.category'],
  list: [C('q_id', 'Pertanyaan', 'trunc'), C('audience', 'Untuk', 'badge'), C('category', 'Kategori'), C('published', 'Tampil', 'bool')],
  filters: [{ name: 'audience', label: 'Untuk', options: [['mahasiswa', 'Mahasiswa & alumni'], ['mitra', 'Mitra DUDI']] }],
  fields: [F('audience', 'Untuk', 'select', { required: true, default: 'mahasiswa', options: [['mahasiswa', 'Mahasiswa & alumni'], ['mitra', 'Mitra DUDI']] }), F('category', 'Kategori'), F('q_id', 'Pertanyaan (ID)', 'text', { required: true }), F('q_en', 'Pertanyaan (EN)'),
    F('a_id', 'Jawaban (ID)', 'textarea', { required: true }), F('a_en', 'Jawaban (EN)', 'textarea'), SORT, PUB],
};
R.tickets = {
  group: 'Bantuan', label: 'Tiket Konsultasi', singular: 'Tiket', table: 'tickets', noCreate: true, orderBy: `CASE t.status WHEN 'baru' THEN 0 WHEN 'diproses' THEN 1 ELSE 2 END, t.created_at DESC`, search: ['t.ticket_code', 't.name', 't.subject', 't.email'],
  list: [C('ticket_code', 'Kode', 'code'), C('subject', 'Subjek', 'trunc'), C('name', 'Pengirim'), C('audience', 'Dari', 'badge'), C('status', 'Status', 'badge'), C('created_at', 'Masuk', 'datetime')],
  filters: [{ name: 'status', label: 'Status', options: [['baru', 'Baru'], ['diproses', 'Diproses'], ['selesai', 'Selesai']] }],
  fields: [F('status', 'Status', 'select', { required: true, options: [['baru', 'Baru'], ['diproses', 'Diproses'], ['selesai', 'Selesai']] }), F('reply', 'Balasan (tampil ke pengirim lewat kode tiket)', 'textarea', { rows: 4 })],
  before: (v) => now(v),
  showReadonly: ['name', 'email', 'audience', 'category', 'subject', 'message'],
};

const GROUP_ORDER = ['Situs', 'Lowongan & Magang', 'Mitra DUDI', 'Alumni', 'Pengembangan Karier', 'Agenda', 'Publikasi & IKU', 'Bantuan'];
const menu = GROUP_ORDER.map((g) => ({ group: g, items: Object.entries(R).filter(([, r]) => r.group === g).map(([key, r]) => ({ key, label: r.label })) }));

module.exports = { resources: R, menu };
