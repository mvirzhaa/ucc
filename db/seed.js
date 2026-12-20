// Seed data dasar (konten referensi) + opsional data contoh (--demo).
// SEMUA isi di sini adalah CONTOH — ganti lewat Dashboard Admin sebelum situs dipublikasikan.
require('dotenv').config();
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { pool, query, one } = require('../src/db');
const sitemap = require('../src/sitemap');

const DEMO = process.argv.includes('--demo');

async function ensure(table, keyCol, row) {
  const ex = await one(`SELECT id FROM ${table} WHERE ${keyCol} = $1`, [row[keyCol]]);
  if (ex) return ex.id;
  const cols = Object.keys(row);
  const r = await one(`INSERT INTO ${table} (${cols.join(',')}) VALUES (${cols.map((_, i) => '$' + (i + 1)).join(',')}) RETURNING id`, cols.map((c) => row[c]));
  return r.id;
}
const setting = (key, id, en) => query(`INSERT INTO settings (key, value_id, value_en) VALUES ($1,$2,$3) ON CONFLICT (key) DO NOTHING`, [key, id, en === undefined ? id : en]);
const randomPassword = () => crypto.randomBytes(9).toString('base64').replace(/[^A-Za-z0-9]/g, '').slice(0, 12) + '#7';
const empty = async (table) => (await one(`SELECT count(*)::int AS n FROM ${table}`)).n === 0;

async function baseSeed() {
  await setting('site_short', 'UCC UIKA', 'UCC UIKA');
  await setting('site_tagline', 'Unit Career Center', 'Career Center Unit');
  await setting('hero_title', 'Unit Career Center UIKA', 'UIKA Career Center');
  await setting('hero_subtitle', 'Menghubungkan mahasiswa dan alumni dengan lowongan, magang, mentor, dan pengembangan karier yang terkurasi.', 'Connecting students and alumni with curated jobs, internships, mentors and career development.');
  await setting('address', 'Kampus UIKA, Jl. KH. Sholeh Iskandar Km. 2, Kedung Badak, Tanah Sareal, Kota Bogor 16162', 'UIKA Campus, Jl. KH. Sholeh Iskandar Km. 2, Kedung Badak, Tanah Sareal, Bogor 16162');
  await setting('email', 'ucc@uika-bogor.ac.id');
  await setting('phone', '+62 811-1174-045');
  await setting('whatsapp', '628111174045');
  await setting('hours', 'Senin–Jumat 08.00–16.00 WIB', 'Monday–Friday 08:00–16:00 WIB');
  await setting('footer_about', 'UCC menjembatani sivitas akademika UIKA dengan dunia usaha dan dunia industri (DUDI): lowongan terkurasi, magang, tracer study, dan layanan konseling karier.', 'UCC bridges the UIKA community with industry: curated jobs, internships, tracer study and career counselling.');

  const faculties = [
    ['FAI', 'Fakultas Agama Islam', 'Faculty of Islamic Studies', [['Pendidikan Agama Islam', 'S1'], ['Hukum Ekonomi Syariah', 'S1'], ['Komunikasi dan Penyiaran Islam', 'S1']]],
    ['FKIP', 'Fakultas Keguruan dan Ilmu Pendidikan', 'Faculty of Teacher Training and Education', [['Pendidikan Guru Sekolah Dasar', 'S1'], ['Pendidikan Bahasa Inggris', 'S1'], ['Teknologi Pendidikan', 'S2']]],
    ['FEB', 'Fakultas Ekonomi dan Bisnis', 'Faculty of Economics and Business', [['Manajemen', 'S1'], ['Akuntansi', 'S1'], ['Ekonomi Syariah', 'S1']]],
    ['FH', 'Fakultas Hukum', 'Faculty of Law', [['Ilmu Hukum', 'S1']]],
    ['FISIP', 'Fakultas Ilmu Sosial dan Ilmu Politik', 'Faculty of Social and Political Sciences', [['Ilmu Komunikasi', 'S1'], ['Ilmu Pemerintahan', 'S1']]],
    ['FT', 'Fakultas Teknik', 'Faculty of Engineering', [['Teknik Informatika', 'S1'], ['Teknik Sipil', 'S1'], ['Teknik Industri', 'S1']]],
    ['FIKES', 'Fakultas Ilmu Kesehatan', 'Faculty of Health Sciences', [['Keperawatan', 'S1'], ['Kesehatan Masyarakat', 'S1']]],
  ];
  const year = new Date().getFullYear();
  for (const [code, id, en, prodis] of faculties) {
    const fid = await ensure('faculties', 'code', { code, name_id: id, name_en: en });
    for (const [name, level] of prodis) {
      let p = await one('SELECT id FROM prodi WHERE faculty_id = $1 AND name = $2', [fid, name]);
      if (!p) p = await one('INSERT INTO prodi (faculty_id, name, level) VALUES ($1,$2,$3) RETURNING id', [fid, name, level]);
      // jumlah lulusan contoh (isi angka resmi dari BAAK)
      for (let y = year - 4; y <= year; y++) {
        await query('INSERT INTO graduate_counts (prodi_id, grad_year, graduates) VALUES ($1,$2,$3) ON CONFLICT (prodi_id, grad_year) DO NOTHING', [p.id, y, 20 + ((p.id * 7 + y * 3) % 40)]);
      }
    }
  }

  if (await empty('staff')) {
    for (const s of [
      ['Dr. Contoh Pimpinan, M.Si.', 'pimpinan', 'Kepala UCC', 'Head of UCC', null, 1],
      ['Contoh Staf Layanan, S.Kom.', 'staf', 'Koordinator Mitra DUDI', 'Industry Partnership Coordinator', null, 2],
      ['Contoh Konselor A, M.Psi.', 'konselor', 'Konselor Karier', 'Career Counsellor', 'Konseling karier, tes minat', 3],
      ['Contoh Konselor B, M.Pd.', 'konselor', 'Konselor Karier', 'Career Counsellor', 'Klinik CV, simulasi wawancara', 4],
    ]) await query('INSERT INTO staff (name, kind, position_id, position_en, specialization, sort) VALUES ($1,$2,$3,$4,$5,$6)', [s[0], s[1], s[2], s[3], s[4], s[5]]);
  }
  if (await empty('recruitment_packages')) {
    const P = [
      ['Paket Campus Hiring', 'Campus Hiring Package', 'campus_hiring', 'Sesi rekrutmen di kampus: presentasi perusahaan, seleksi, dan wawancara langsung.', 'On-campus recruitment: company talk, screening and direct interviews.', 'Ruang & fasilitas\nPromosi ke mahasiswa/alumni\nRekap peserta', 'Room & facilities\nPromotion to students/alumni\nAttendee summary', 'Hubungi UCC'],
      ['Paket Job Talk', 'Job Talk Package', 'job_talk', 'Sesi berbagi industri 60–90 menit untuk mengenalkan profil dan kebutuhan talenta.', 'A 60–90 minute industry talk presenting your profile and talent needs.', 'Moderator\nPublikasi event\nSertifikat pembicara', 'Moderator\nEvent publication\nSpeaker certificate', 'Hubungi UCC'],
      ['Booth Career Expo', 'Career Expo Booth', 'booth', 'Booth pada Career Expo tahunan UIKA.', 'A booth at UIKA’s annual Career Expo.', 'Booth standar\nListrik\nLogo pada materi acara', 'Standard booth\nPower\nLogo on event materials', 'Hubungi UCC'],
      ['Branding Mitra', 'Partner Branding', 'branding', 'Penayangan profil perusahaan dan lowongan unggulan di situs UCC.', 'Company profile and featured vacancies on the UCC site.', 'Profil perusahaan\nLowongan unggulan', 'Company profile\nFeatured vacancies', 'Hubungi UCC'],
    ];
    let i = 0;
    for (const p of P) await query('INSERT INTO recruitment_packages (name_id, name_en, kind, description_id, description_en, inclusions_id, inclusions_en, price_text, sort) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)', [...p, ++i]);
  }
  await seedQuiz(); await seedInterview(); await seedModules(); await seedResources(); await seedFaqs(); await seedPages();
}

async function seedQuiz() {
  if (!(await empty('quiz_questions'))) return;
  const minat = {
    R: ['Saya suka memperbaiki atau merakit sesuatu dengan tangan.', 'I enjoy fixing or assembling things by hand.', 'Saya nyaman bekerja dengan alat atau mesin.', 'I am comfortable working with tools or machines.'],
    I: ['Saya suka menganalisis data untuk menemukan pola.', 'I like analysing data to find patterns.', 'Saya senang memecahkan masalah yang rumit.', 'I enjoy solving complex problems.'],
    A: ['Saya suka merancang tampilan atau konten kreatif.', 'I like designing visuals or creative content.', 'Saya senang mengungkapkan ide lewat tulisan/seni.', 'I enjoy expressing ideas through writing or art.'],
    S: ['Saya senang membantu atau mengajar orang lain.', 'I enjoy helping or teaching others.', 'Saya mudah memahami perasaan orang lain.', 'I easily understand how others feel.'],
    E: ['Saya suka memimpin tim atau memengaruhi keputusan.', 'I like leading teams or influencing decisions.', 'Saya tertarik memulai usaha atau proyek baru.', 'I am drawn to starting ventures or new projects.'],
    C: ['Saya suka mengatur dokumen dan data agar rapi.', 'I like keeping documents and data organised.', 'Saya nyaman mengikuti prosedur yang jelas.', 'I am comfortable following clear procedures.'],
  };
  let s = 0;
  for (const [dim, q] of Object.entries(minat)) {
    await query('INSERT INTO quiz_questions (quiz, dimension, text_id, text_en, sort) VALUES ($1,$2,$3,$4,$5)', ['minat', dim, q[0], q[1], ++s]);
    await query('INSERT INTO quiz_questions (quiz, dimension, text_id, text_en, sort) VALUES ($1,$2,$3,$4,$5)', ['minat', dim, q[2], q[3], ++s]);
  }
  const kes = [
    ['self', 'Saya tahu kekuatan dan kelemahan saya.', 'I know my strengths and weaknesses.'], ['self', 'Saya punya gambaran bidang kerja yang ingin dituju.', 'I have a picture of the field I want to work in.'],
    ['komunikasi', 'Saya dapat menjelaskan gagasan dengan jelas secara lisan.', 'I can explain ideas clearly out loud.'], ['komunikasi', 'Saya dapat menulis email profesional dengan baik.', 'I can write a professional email well.'],
    ['teknis', 'Saya menguasai keterampilan teknis utama bidang saya.', 'I have the core technical skills of my field.'], ['teknis', 'Saya terbiasa memakai aplikasi perkantoran dan kolaborasi daring.', 'I am used to office and online collaboration tools.'],
    ['jejaring', 'Saya tahu cara mencari lowongan yang kredibel.', 'I know how to find credible vacancies.'], ['jejaring', 'Saya punya akun profesional (mis. LinkedIn) yang terawat.', 'I maintain a professional profile (e.g. LinkedIn).'],
    ['dokumen', 'CV saya sudah ringkas dan disesuaikan dengan posisi yang dilamar.', 'My CV is concise and tailored to the role.'], ['dokumen', 'Saya punya portofolio atau contoh karya yang siap ditunjukkan.', 'I have a portfolio or work samples ready to show.'],
  ];
  for (const k of kes) await query('INSERT INTO quiz_questions (quiz, dimension, text_id, text_en, sort) VALUES ($1,$2,$3,$4,$5)', ['kesiapan', k[0], k[1], k[2], ++s]);
}
async function seedInterview() {
  if (!(await empty('interview_questions'))) return;
  const Q = [
    ['Umum', 'Ceritakan tentang diri Anda.', 'Tell me about yourself.', 'Susun 3 bagian: latar belakang singkat, pencapaian relevan, alasan melamar. Maksimal 2 menit.', 'Use 3 parts: short background, relevant achievements, why you apply. Max 2 minutes.'],
    ['Umum', 'Mengapa Anda tertarik pada posisi ini?', 'Why are you interested in this position?', 'Kaitkan kebutuhan posisi dengan keahlian Anda; tunjukkan Anda telah mempelajari perusahaan.', 'Link the role’s needs to your skills; show you researched the company.'],
    ['Perilaku', 'Ceritakan pengalaman menyelesaikan konflik dalam tim.', 'Describe a time you resolved a team conflict.', 'Gunakan metode STAR: Situasi, Tugas, Aksi, Hasil.', 'Use the STAR method: Situation, Task, Action, Result.'],
    ['Perilaku', 'Apa kegagalan terbesar Anda dan apa pelajarannya?', 'What was your biggest failure and what did you learn?', 'Jujur, ambil tanggung jawab, tekankan perbaikan yang Anda lakukan.', 'Be honest, own it, stress the improvement you made.'],
    ['Teknis', 'Jelaskan proyek yang paling Anda banggakan.', 'Explain the project you are proudest of.', 'Jelaskan peran pribadi, tantangan, dan dampak terukur.', 'Explain your personal role, the challenges and measurable impact.'],
    ['Penutup', 'Apakah Anda punya pertanyaan untuk kami?', 'Do you have any questions for us?', 'Siapkan 2–3 pertanyaan tentang tim, ekspektasi 90 hari, dan proses seleksi.', 'Prepare 2–3 questions about the team, 90-day expectations and the process.'],
  ];
  let s = 0;
  for (const q of Q) await query('INSERT INTO interview_questions (category, question_id, question_en, tips_id, tips_en, sort) VALUES ($1,$2,$3,$4,$5,$6)', [...q, ++s]);
}
async function seedModules() {
  if (!(await empty('skill_modules'))) return;
  const M = [
    ['komunikasi-efektif', 'soft_skills', 'Komunikasi Efektif di Tempat Kerja', 'Effective Workplace Communication', 'Menyampaikan ide, mendengar aktif, dan menulis pesan profesional.', 'Communicating ideas, active listening and professional messages.', '<p>Komunikasi efektif dimulai dari tujuan yang jelas. Sebelum berbicara atau menulis, tentukan <strong>apa yang ingin dicapai</strong> dan <strong>siapa pembacanya</strong>.</p><ul><li>Gunakan kalimat singkat dan konkret.</li><li>Rangkum kesepakatan di akhir rapat.</li><li>Tanyakan ulang bila ragu.</li></ul>', '<p>Effective communication starts with a clear goal. Before speaking or writing, decide <strong>what you want to achieve</strong> and <strong>who the reader is</strong>.</p><ul><li>Use short, concrete sentences.</li><li>Summarise agreements at the end of meetings.</li><li>Ask again when unsure.</li></ul>', 20],
    ['literasi-data-dasar', 'literasi_digital', 'Literasi Data Dasar', 'Basic Data Literacy', 'Membaca tabel dan grafik serta menyusun ringkasan data.', 'Reading tables and charts and summarising data.', '<p>Mulailah dengan bertanya: <em>keputusan apa yang dibantu data ini?</em> Periksa sumber, periode, dan satuan sebelum menyimpulkan.</p>', '<p>Start by asking: <em>what decision does this data support?</em> Check the source, period and units before concluding.</p>', 30],
    ['etika-profesional', 'etika_kerja', 'Etika Profesional & Budaya Kerja', 'Professional Ethics & Workplace Culture', 'Disiplin, integritas, kerahasiaan, dan kerja sama tim.', 'Discipline, integrity, confidentiality and teamwork.', '<p>Etika kerja mencakup ketepatan waktu, kejujuran, menjaga kerahasiaan, dan menghargai perbedaan.</p>', '<p>Work ethics covers punctuality, honesty, confidentiality and respecting differences.</p>', 25],
  ];
  let s = 0;
  for (const m of M) await query('INSERT INTO skill_modules (slug, category, title_id, title_en, summary_id, summary_en, body_id, body_en, duration_min, sort) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)', [m[0], m[1], m[2], m[3], m[4], m[5], m[6], m[7], m[8], ++s]);
}
async function seedResources() {
  if (!(await empty('resources'))) return;
  const R = [
    ['template', 'CV', 'Template CV Ringkas (1 halaman)', 'One-page CV Template', 'Susunan CV yang rapi dan ramah sistem pelacak pelamar (ATS).', 'A tidy CV layout that is ATS-friendly.'],
    ['template', 'Surat Lamaran', 'Template Surat Lamaran', 'Cover Letter Template', 'Kerangka surat lamaran yang dapat disesuaikan.', 'An adaptable cover letter outline.'],
    ['panduan', 'Etika Rekrutmen', 'Mengenali Lowongan Mencurigakan', 'Spotting Suspicious Vacancies', 'Ciri lowongan fiktif: biaya di muka, permintaan data sensitif, kontak tidak jelas.', 'Signs of fake vacancies: upfront fees, sensitive data requests, unclear contacts.'],
    ['panduan', 'Portofolio', 'Panduan Menyusun Portofolio', 'Portfolio Building Guide', 'Memilih karya, menulis konteks, dan menata tampilan.', 'Choosing work, writing context and structuring the layout.'],
  ];
  let s = 0;
  for (const r of R) await query('INSERT INTO resources (kind, category, title_id, title_en, description_id, description_en, sort) VALUES ($1,$2,$3,$4,$5,$6,$7)', [...r, ++s]);
}
async function seedFaqs() {
  if (!(await empty('faqs'))) return;
  const F = [
    ['mahasiswa', 'Akun', 'Bagaimana cara mendaftar?', 'How do I register?', 'Klik Daftar, isi data diri, lalu lengkapi CV digital di dashboard Anda.', 'Click Register, fill in your details, then complete your digital CV in your dashboard.'],
    ['mahasiswa', 'Melamar', 'Apakah melamar lewat UCC dipungut biaya?', 'Is applying through UCC free of charge?', 'Tidak. Setiap permintaan biaya oleh pemberi kerja patut dilaporkan melalui halaman pengaduan.', 'No. Any fee demanded by an employer should be reported via the complaint page.'],
    ['mahasiswa', 'Tracer Study', 'Siapa yang harus mengisi tracer study?', 'Who should complete the tracer study?', 'Seluruh alumni. Data dipakai untuk akreditasi dan pengembangan kurikulum.', 'All alumni. The data supports accreditation and curriculum development.'],
    ['mitra', 'Verifikasi', 'Berapa lama verifikasi perusahaan?', 'How long does company verification take?', 'Umumnya 2–3 hari kerja setelah data NIB dan kontak lengkap.', 'Usually 2–3 working days once NIB and contact data are complete.'],
    ['mitra', 'Lowongan', 'Mengapa lowongan saya belum tayang?', 'Why is my vacancy not live yet?', 'Lowongan dari mitra yang belum tepercaya dikurasi dulu oleh admin UCC.', 'Vacancies from partners not yet marked trusted are reviewed by UCC admins first.'],
  ];
  let s = 0;
  for (const f of F) await query('INSERT INTO faqs (audience, category, q_id, q_en, a_id, a_en, sort) VALUES ($1,$2,$3,$4,$5,$6,$7)', [...f, ++s]);
}
async function seedPages() {
  const body = {
    'profil/visi-misi-dan-layanan': ['<h3>Visi</h3><p>Menjadi pusat karier perguruan tinggi yang kredibel, terhubung kuat dengan dunia kerja, dan berpihak pada keberhasilan lulusan.</p><h3>Misi</h3><ul><li>Menyediakan lowongan dan magang yang terkurasi.</li><li>Membina kesiapan kerja melalui konseling dan pelatihan.</li><li>Memelihara jejaring alumni dan mitra DUDI.</li><li>Menyajikan data kebekerjaan yang akuntabel.</li></ul>', '<h3>Vision</h3><p>To be a credible university career centre, closely tied to the world of work and committed to graduate success.</p><h3>Mission</h3><ul><li>Provide curated jobs and internships.</li><li>Build job readiness through counselling and training.</li><li>Nurture alumni and industry networks.</li><li>Publish accountable employability data.</li></ul>'],
    'profil/kebijakan-privasi-dan-perlindungan-data': ['<p>UCC mengumpulkan data seperlunya (identitas, CV, riwayat lamaran) untuk layanan karier. Kontak kandidat baru dibuka kepada perusahaan setelah tahap <em>shortlist</em>. Direktori alumni bersifat <em>opt-in</em> dan dapat ditarik kapan saja. Data tracer study ditampilkan hanya secara agregat.</p>', '<p>UCC collects only the data needed for career services (identity, CV, application history). Candidate contacts are shared with companies only from the <em>shortlist</em> stage. The alumni directory is <em>opt-in</em> and revocable. Tracer data is shown only in aggregate.</p>'],
    'profil/tata-kelola-kerja-sama-dudi': ['<p>Setiap mitra melalui verifikasi identitas (NIB, kontak, domain email). Lowongan dikurasi; mitra tepercaya dapat menayangkan langsung. Kami tidak memungut biaya dari pelamar dan menindak lowongan fiktif atau diskriminatif.</p>', '<p>Every partner is identity-verified (NIB, contacts, email domain). Vacancies are curated; trusted partners can publish directly. We never charge applicants and act on fake or discriminatory postings.</p>'],
    'lowongan-dan-magang/panduan-melamar-dan-etika-rekrutmen': ['<ol><li>Lengkapi CV digital.</li><li>Pilih lowongan yang sesuai, baca persyaratan.</li><li>Kirim lamaran dengan catatan singkat.</li><li>Pantau status di dashboard.</li></ol><p><strong>Hak Anda:</strong> tidak membayar apa pun, data pribadi dilindungi, dan Anda dapat menarik lamaran.</p>', '<ol><li>Complete your digital CV.</li><li>Pick a fitting vacancy, read the requirements.</li><li>Apply with a short note.</li><li>Track status in your dashboard.</li></ol><p><strong>Your rights:</strong> you pay nothing, your data is protected, and you may withdraw an application.</p>'],
    'mitra-dudi/registrasi-dan-verifikasi-mitra': ['<p>Daftarkan perusahaan Anda. Tim UCC akan memverifikasi data (NIB, kontak, situs). Setelah terverifikasi, lowongan dapat dikurasi dan ditayangkan.</p>', '<p>Register your company. The UCC team verifies your data (NIB, contacts, website). Once verified, vacancies can be reviewed and published.</p>'],
    'alumni-dan-tracer-study/portal-tracer-study': ['<p>Tracer study memetakan perjalanan karier lulusan. Isian Anda membantu perbaikan kurikulum dan akreditasi program studi.</p>', '<p>The tracer study maps graduate career paths. Your answers help improve curricula and programme accreditation.</p>'],
  };
  const sections = new Map();
  for (const s of sitemap) for (const c of s.children) {
    const slug = c.path.replace(/^\//, '');
    const b = body[slug];
    await query(`INSERT INTO pages (slug, section, title_id, title_en, summary_id, summary_en, body_id, body_en, sort) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,0) ON CONFLICT (slug) DO NOTHING`,
      [slug, s.path.slice(1), c.title[0], c.title[1], c.desc[0], c.desc[1], b ? b[0] : null, b ? b[1] : null]);
    sections.set(s.path, 1);
  }
}

async function main() {
  await baseSeed();
  const email = (process.env.ADMIN_EMAIL || 'admin@uika-bogor.ac.id').toLowerCase();
  if (!(await one('SELECT 1 FROM users WHERE lower(email) = $1', [email]))) {
    const pw = process.env.ADMIN_PASSWORD || randomPassword();
    await query(`INSERT INTO users (name, email, password_hash, role) VALUES ($1,$2,$3,'admin')`, ['Administrator UCC', email, await bcrypt.hash(pw, 11)]);
    console.log(`[seed] akun admin dibuat: ${email}${process.env.ADMIN_PASSWORD ? ' (kata sandi dari .env)' : '  kata sandi: ' + pw + '   <-- catat & ganti segera'}`);
  }
  if (DEMO) await require('./seed-demo')();
  console.log('[seed] selesai' + (DEMO ? ' (+ data contoh)' : '') + '.');
  await pool.end();
}
main().catch((e) => { console.error('[seed] gagal:', e); process.exit(1); });
