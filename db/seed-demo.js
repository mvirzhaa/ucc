// DATA CONTOH untuk percobaan lokal. JANGAN dijalankan di produksi:
// berisi akun dengan kata sandi yang diketahui serta perusahaan/testimoni fiktif.
const bcrypt = require('bcryptjs');
const { query, one } = require('../src/db');

const DEMO_PW = 'Demo#2026ucc';
const day = (n, h = 9) => { const d = new Date(); d.setDate(d.getDate() + n); d.setHours(h, 0, 0, 0); return d.toISOString(); };
const dateOnly = (n) => day(n).slice(0, 10);

module.exports = async function seedDemo() {
  if (await one(`SELECT 1 FROM users WHERE email = 'mahasiswa1@contoh.test'`)) { console.log('[seed-demo] data contoh sudah ada, dilewati.'); return; }
  const hash = await bcrypt.hash(DEMO_PW, 10);
  const fac = async (code) => (await one('SELECT id FROM faculties WHERE code = $1', [code])).id;
  const prodiOf = async (name) => one('SELECT p.id, p.faculty_id FROM prodi p WHERE p.name = $1', [name]);
  const year = new Date().getFullYear();
  const user = async (name, email, role, x = {}) => (await one(`INSERT INTO users (name, email, password_hash, role, nim, phone, faculty_id, prodi_id, grad_year, is_alumni, company_id) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id`,
    [name, email, hash, role, x.nim || null, x.phone || null, x.faculty_id || null, x.prodi_id || null, x.grad_year || null, !!x.alumni, x.company_id || null])).id;

  const ft = await fac('FT'); const feb = await fac('FEB');
  const ti = await prodiOf('Teknik Informatika'); const mnj = await prodiOf('Manajemen'); const akt = await prodiOf('Akuntansi');

  // ---- perusahaan
  const co = async (name, slug, o) => (await one(`INSERT INTO companies (name, slug, sector, size, city, website, description_id, description_en, contact_name, contact_email, contact_phone, nib, status, trusted, verification_note, verified_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16) RETURNING id`,
    [name, slug, o.sector, o.size, o.city, o.website || null, o.d_id, o.d_en, o.contact, o.email, '0812-0000-0000', o.nib || null, o.status, !!o.trusted, o.note || null, o.status === 'verified' ? new Date().toISOString() : null])).id;
  const c1 = await co('PT Contoh Teknologi Nusantara', 'contoh-teknologi-nusantara', { sector: 'Teknologi Informasi', size: 'menengah', city: 'Bogor', website: 'https://contoh-tek.example', d_id: 'Perusahaan fiktif (contoh) pengembang perangkat lunak untuk sektor pendidikan.', d_en: 'Fictional sample software company for the education sector.', contact: 'Rina Contoh', email: 'hrd@contoh-tek.example', nib: '1234567890123', status: 'verified', trusted: true });
  const c2 = await co('CV Contoh Kreasi Bisnis', 'contoh-kreasi-bisnis', { sector: 'Perdagangan & Ritel', size: 'kecil', city: 'Jakarta', d_id: 'Perusahaan fiktif (contoh) bidang ritel.', d_en: 'Fictional sample retail company.', contact: 'Budi Contoh', email: 'hr@contoh-kreasi.example', nib: '9876543210987', status: 'verified' });
  const c3 = await co('PT Contoh Menunggu Verifikasi', 'contoh-menunggu', { sector: 'Jasa Keuangan', size: 'kecil', city: 'Depok', d_id: 'Contoh antrean verifikasi.', d_en: 'Verification queue sample.', contact: 'Sari Contoh', email: 'sari@contoh-menunggu.example', nib: '5555555555555', status: 'pending' });
  await co('PT Contoh Ditolak', 'contoh-ditolak', { sector: 'Lainnya', size: 'mikro', city: 'Bogor', d_id: 'Contoh perusahaan ditolak.', d_en: 'Rejected sample.', contact: 'X', email: 'x@contoh-ditolak.example', status: 'rejected', note: 'Data NIB tidak dapat diverifikasi.' });
  await query('INSERT INTO company_hiring_history (company_id, year, hired, interns, note) VALUES ($1,$2,5,8,$3),($1,$4,3,6,$3)', [c1, year - 1, 'Contoh data riwayat', year - 2]);

  // ---- akun (kata sandi seragam: lihat DEMO_PW)
  const admin = await one(`SELECT id FROM users WHERE role = 'admin' ORDER BY id LIMIT 1`);
  await user('Pimpinan Contoh', 'pimpinan@contoh.test', 'pimpinan');
  await user('Admin Fakultas Teknik', 'fakultas@contoh.test', 'fakultas', { faculty_id: ft });
  const mitra1 = await user('HRD Contoh Teknologi', 'mitra1@contoh.test', 'mitra', { company_id: c1 });
  await user('HRD Contoh Kreasi', 'mitra2@contoh.test', 'mitra', { company_id: c2 });
  await user('HRD Contoh Menunggu', 'mitra3@contoh.test', 'mitra', { company_id: c3 });

  const m1 = await user('Ahmad Contoh Mahasiswa', 'mahasiswa1@contoh.test', 'mahasiswa', { nim: '2210511001', phone: '081200000001', faculty_id: ft, prodi_id: ti.id, grad_year: year + 1 });
  const m2 = await user('Siti Contoh Mahasiswi', 'mahasiswa2@contoh.test', 'mahasiswa', { nim: '2210511002', faculty_id: feb, prodi_id: mnj.id, grad_year: year + 1 });
  const a1 = await user('Dewi Contoh Alumni', 'alumni1@contoh.test', 'mahasiswa', { nim: '1910511003', phone: '081200000003', faculty_id: ft, prodi_id: ti.id, grad_year: year - 1, alumni: true });
  const a2 = await user('Rudi Contoh Alumni', 'alumni2@contoh.test', 'mahasiswa', { nim: '1910511004', faculty_id: feb, prodi_id: akt.id, grad_year: year - 1, alumni: true });
  const a3 = await user('Lina Contoh Alumni', 'alumni3@contoh.test', 'mahasiswa', { nim: '1810511005', faculty_id: feb, prodi_id: mnj.id, grad_year: year - 2, alumni: true });

  await query(`INSERT INTO cv_profiles (user_id, headline, summary, skills, education, experience, preferred_city, preferred_types) VALUES
    ($1,'Mahasiswa Teknik Informatika yang antusias di pengembangan web','Contoh ringkasan profil.','JavaScript, Node.js, SQL, Komunikasi','S1 Teknik Informatika UIKA','Magang proyek kampus (contoh)','Bogor','internship,fulltime'),
    ($2,'Fresh graduate Teknik Informatika','Contoh ringkasan alumni.','JavaScript, SQL, Excel','S1 Teknik Informatika UIKA','Magang 3 bulan (contoh)','Bogor','fulltime'),
    ($3,'Mahasiswa Manajemen','Contoh.','Excel, Komunikasi, Pemasaran','S1 Manajemen UIKA',null,'Jakarta','internship')`, [m1, a1, m2]);
  await query(`INSERT INTO alumni_profiles (user_id, city, industry, employer, job_title, consent_directory, mentor_available, mentor_topics, anonymize) VALUES
    ($1,'Bogor','Teknologi Informasi','PT Contoh Teknologi Nusantara','Web Developer',true,true,'Karier di bidang IT, belajar mandiri',false),
    ($2,'Jakarta','Jasa Keuangan','Contoh Bank','Staf Akuntansi',true,false,null,true),
    ($3,'Bogor','Perdagangan & Ritel','Usaha sendiri','Pemilik Usaha',false,false,null,true)`, [a1, a2, a3]);

  // ---- lowongan
  const vac = async (cid, title, o) => (await one(`INSERT INTO vacancies (company_id, title, category, employment_type, work_mode, city, faculty_id, target_prodi, skills, description_id, description_en, requirements_id, requirements_en, benefits, salary_min, salary_max, show_salary, slots, deadline, status, published_at, created_by) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22) RETURNING id`,
    [cid, title, o.cat || 'lowongan', o.type || 'fulltime', o.mode || 'onsite', o.city || 'Bogor', o.faculty || null, o.prodi || null, o.skills || null, o.d_id, o.d_en || o.d_id, o.r_id || 'Contoh persyaratan.', o.r_en || 'Sample requirements.', o.benefits || null, o.min || null, o.max || null, !!o.min, o.slots || 2, o.deadline || dateOnly(30), o.status || 'published', o.status === 'published' || !o.status ? new Date().toISOString() : null, mitra1])).id;
  const v1 = await vac(c1, 'Junior Web Developer', { faculty: ft, prodi: 'Teknik Informatika', skills: 'JavaScript, Node.js, SQL', d_id: 'Mengembangkan fitur web (data contoh).', d_en: 'Build web features (sample data).', min: 5000000, max: 7000000 });
  const v2 = await vac(c1, 'Magang Software Engineer', { cat: 'magang_semester', type: 'internship', mode: 'hybrid', faculty: ft, prodi: 'Teknik Informatika', skills: 'JavaScript, SQL, Git', d_id: 'Magang semester pada tim produk (contoh).', d_en: 'Semester internship in the product team (sample).' });
  const v3 = await vac(c2, 'Staf Pemasaran Digital', { faculty: feb, prodi: 'Manajemen', skills: 'Pemasaran, Excel, Komunikasi', city: 'Jakarta', d_id: 'Mengelola kampanye digital (contoh).', d_en: 'Run digital campaigns (sample).', min: 4500000, max: 6000000 });
  await vac(c1, 'Data Analyst (menunggu kurasi)', { skills: 'SQL, Excel', status: 'pending', d_id: 'Contoh antrean kurasi.' });
  await vac(c2, 'Admin Gudang (draf)', { status: 'draft', d_id: 'Contoh draf.' });
  const v6 = await vac(c1, 'Magang Riset Pendidikan', { cat: 'magang_riset', type: 'internship', mode: 'remote', skills: 'Riset, Komunikasi', d_id: 'Magang riset jarak jauh (contoh).' });

  // ---- lamaran
  await query(`INSERT INTO applications (vacancy_id, user_id, status, cover_note, interview_at, interview_mode, interview_location, feedback) VALUES
    ($1,$2,'wawancara','Saya tertarik pada posisi ini (contoh).',$6,'online','https://meet.example/contoh','Silakan siapkan portofolio.'),
    ($3,$2,'dikirim','Melamar magang (contoh).',null,null,null,null),
    ($1,$4,'shortlist','Pengalaman 3 bulan magang (contoh).',null,null,null,null),
    ($5,$7,'ditinjau','Melamar (contoh).',null,null,null,null)`, [v1, m1, v2, a1, v3, day(3, 10), m2]);

  // ---- magang & penyaluran
  await query(`INSERT INTO internships (user_id, company_id, scheme, start_date, end_date, status, campus_supervisor, company_supervisor) VALUES
    ($1,$2,'mbkm',$3,$4,'berjalan','Dosen Pembimbing Contoh','Mentor Lapangan Contoh'),
    ($5,$2,'semester',$6,$7,'selesai','Dosen Pembimbing Contoh','Mentor Lapangan Contoh')`, [m1, c1, dateOnly(-40), dateOnly(80), a1, dateOnly(-300), dateOnly(-210)]);
  const gy = year - 1;
  const place = (uid, name, p, kind, cid, pos, verified) => query(`INSERT INTO placement_records (user_id, person_name, prodi_id, faculty_id, grad_year, placement_year, kind, company_id, position, source, verified) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'manual',$10)`, [uid, name, p.id, p.faculty_id, gy, year, kind, cid, pos, verified]);
  await place(a1, 'Dewi Contoh Alumni', ti, 'kerja', c1, 'Web Developer', true);
  await place(a2, 'Rudi Contoh Alumni', akt, 'kerja', null, 'Staf Akuntansi', true);
  await place(null, 'Tono Contoh', ti, 'wirausaha', null, 'Pendiri usaha digital', true);
  await place(null, 'Wati Contoh', mnj, 'kerja', c2, 'Staf Pemasaran', false);

  // ---- tracer
  await query(`INSERT INTO tracer_responses (user_id, survey_year, prodi_id, grad_year, work_status, months_to_job, employer, sector, job_title, city, salary_range, field_relevance, level_match, satisfaction, skills_gap, feedback) VALUES
    ($1,$4,$5,$7,'bekerja',2,'PT Contoh Teknologi Nusantara','Teknologi Informasi','Web Developer','Bogor','5-8',4,'sesuai',4,'Praktik DevOps','Tambah praktik industri'),
    ($2,$4,$6,$7,'bekerja',4,'Contoh Bank','Jasa Keuangan','Staf Akuntansi','Jakarta','3-5',3,'sesuai',4,null,null),
    ($3,$4,$8,$9,'wirausaha',1,'Usaha sendiri','Perdagangan & Ritel','Pemilik','Bogor','5-8',4,'sesuai',5,null,null)`, [a1, a2, a3, year, ti.id, akt.id, year - 1, mnj.id, year - 2]);

  // ---- slot konseling
  const cons = await one(`SELECT id FROM staff WHERE kind = 'konselor' ORDER BY sort LIMIT 1`);
  for (const [kind, n, h] of [['review_cv', 2, 10], ['simulasi_wawancara', 3, 13], ['konseling', 4, 9], ['asesmen', 5, 14], ['review_cv', 6, 10]]) {
    await query(`INSERT INTO counseling_slots (kind, counselor_id, starts_at, duration_min, mode, location, quota) VALUES ($1,$2,$3,45,$4,$5,$6)`, [kind, cons.id, day(n, h), n % 2 ? 'online' : 'offline', n % 2 ? 'Zoom (tautan dikirim)' : 'Ruang UCC', kind === 'asesmen' ? 5 : 1]);
  }

  // ---- event
  const ev = async (slug, type, t, o) => (await one(`INSERT INTO events (slug, type, title_id, title_en, description_id, description_en, start_at, end_at, location, mode, company_id, quota, recording_url, doc_url, published) VALUES ($1,$2,$3,$4,$5,$5,$6,$7,$8,$9,$10,$11,$12,$13,true) RETURNING id`,
    [slug, type, t[0], t[1], o.d || 'Contoh kegiatan.', o.start, o.end, o.loc || 'Aula UIKA', o.mode || 'offline', o.cid || null, o.quota || null, o.rec || null, o.doc || null])).id;
  const e1 = await ev('career-expo-uika-contoh', 'career_expo', ['Career Expo UIKA (contoh)', 'UIKA Career Expo (sample)'], { start: day(14, 9), end: day(14, 16), quota: 200, d: 'Pameran karier tahunan dengan puluhan perusahaan mitra (contoh).' });
  await ev('campus-hiring-contoh-tek', 'campus_hiring', ['Campus Hiring PT Contoh Teknologi', 'Campus Hiring PT Contoh Teknologi'], { start: day(7, 10), end: day(7, 14), quota: 2, cid: c1 });
  await ev('webinar-karier-it', 'webinar', ['Webinar Karier di Dunia IT', 'Webinar: Careers in IT'], { start: day(21, 19), end: day(21, 21), mode: 'online', loc: 'Zoom', quota: 300 });
  await ev('alumni-talk-contoh', 'alumni_talk', ['Alumni Talk: Dari Kampus ke Startup', 'Alumni Talk: From Campus to Startup'], { start: day(-30, 13), end: day(-30, 15), rec: 'https://video.example/rekaman-contoh', doc: 'https://docs.example/materi-contoh' });
  await ev('job-fair-tahun-lalu', 'job_fair', ['Job Fair UIKA tahun lalu (arsip)', 'UIKA Job Fair last year (archive)'], { start: day(-200, 9), end: day(-200, 16) });
  await query(`INSERT INTO event_registrations (event_id, user_id, name, email, status, reg_code) VALUES ($1,$2,'Ahmad Contoh Mahasiswa','mahasiswa1@contoh.test','terdaftar','REG-DEMO01')`, [e1, m1]);
  await query(`INSERT INTO hiring_requests (company_id, kind, preferred_date, target_prodi, expected_participants, details, status, created_by) VALUES ($1,'campus_hiring',$2,'Teknik Informatika',40,'Contoh pengajuan.','diajukan',$3)`, [c1, dateOnly(45), mitra1]);

  // ---- publikasi & konten
  await query(`INSERT INTO testimonials (kind, person_name, role_label, company_name, quote_id, quote_en, career_path, consent_given, sort) VALUES
    ('pengguna','Rina Contoh','HRD Manager','PT Contoh Teknologi Nusantara','Lulusan UIKA cepat beradaptasi (testimoni CONTOH).','UIKA graduates adapt quickly (SAMPLE testimonial).',null,true,1),
    ('alumni','Dewi Contoh Alumni','Web Developer','PT Contoh Teknologi Nusantara','UCC membantu saya menyiapkan CV dan wawancara (testimoni CONTOH).','UCC helped me prepare my CV and interviews (SAMPLE testimonial).','Magang → Staf → Web Developer',true,2)`);
  await query(`INSERT INTO publications (kind, title_id, title_en, year, summary_id, summary_en) VALUES ('laporan_tracer','Laporan Tracer Study (contoh)','Tracer Study Report (sample)',$1,'Ringkasan contoh.','Sample summary.')`, [year - 1]);
  await query(`INSERT INTO alumni_chapters (name, region, contact_name, contact_info, description_id, description_en, members_estimate, sort) VALUES ('IKA UIKA Bogor Raya (contoh)','Bogor','Pengurus Contoh','ika@contoh.example','Bab wilayah contoh.','Sample chapter.',250,1),('IKA UIKA Jabodetabek (contoh)','Jakarta','Pengurus Contoh','ika-jkt@contoh.example','Bab wilayah contoh.','Sample chapter.',180,2)`);
  await query(`INSERT INTO alumni_enterprises (name, owner_name, sector, city, description_id, description_en, consent_given, sort) VALUES ('Kopi Contoh Bogor','Lina Contoh Alumni','Kuliner','Bogor','Usaha contoh milik alumni.','Sample alumni business.',true,1)`);
  await query(`INSERT INTO evidence_documents (kind, title, company_id, doc_date, doc_number, is_public) VALUES ('berita_acara','Berita Acara Campus Hiring (contoh)',$1,$2,'BA/UCC/001/2026',true)`, [c1, dateOnly(-60)]);
  await query(`INSERT INTO curriculum_notes (faculty_id, prodi_id, skill, coverage, note) VALUES ($1,$2,'Node.js','perlu_penguatan','Contoh catatan cakupan kurikulum.')`, [ft, ti.id]);
  await query(`INSERT INTO vacancy_reports (ticket_code, vacancy_id, reason, details, reporter_name, reporter_email) VALUES ('ADU-DEMO01',$1,'biaya','Contoh laporan: diminta biaya administrasi.','Pelapor Contoh','pelapor@contoh.test')`, [v6]);
  void admin;
  console.log(`[seed-demo] akun contoh dibuat. Kata sandi seragam: ${DEMO_PW}`);
  console.log('  admin: (lihat output seed)  pimpinan@contoh.test  fakultas@contoh.test  mitra1@contoh.test  mahasiswa1@contoh.test  alumni1@contoh.test');
};
