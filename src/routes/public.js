const express = require('express');
const { many, one, query, tx } = require('../db');
const util = require('../util');
const sitemap = require('../sitemap');
const { h, view, leaves, str, isEmail, intOr, like, formLimiter, lookupLimiter, pager } = require('./helpers');

const router = express.Router();
const crumbHome = (L) => ({ label: L ? 'Home' : 'Beranda', href: '/' });
const sec = (i) => sitemap[i];
const secLeaf = (si, ci) => sitemap[si].children[ci];
const crumbs = (L, si, ci, last) => {
  const i = L ? 1 : 0; const out = [crumbHome(L), { label: sec(si).title[i], href: sec(si).path }];
  if (ci !== null && ci !== undefined) out.push({ label: secLeaf(si, ci).title[i], href: secLeaf(si, ci).path });
  if (last) out.push({ label: last });
  return out;
};
const isEn = (req) => req.lang === 'en';

// ------------------------------------------------------------------ SQL umum
const VAC_SQL = `SELECT v.*, c.name AS company_name, c.slug AS company_slug, c.logo AS company_logo, c.status AS company_status, c.sector AS company_sector, c.verified_at AS company_verified_at,
                        f.name_id AS faculty_name, f.name_en AS faculty_name_en
                   FROM vacancies v JOIN companies c ON c.id = v.company_id LEFT JOIN faculties f ON f.id = v.faculty_id`;
const VAC_OPEN = `v.status = 'published' AND c.status = 'verified' AND (v.deadline IS NULL OR v.deadline >= CURRENT_DATE)`;

const EVENT_GROUPS = {
  expo: ['career_expo', 'job_fair'],
  hiring: ['campus_hiring', 'walk_in'],
  webinar: ['webinar', 'alumni_talk', 'workshop'],
};

// ------------------------------------------------------------------ bahasa, robots, sitemap.xml
router.get('/bahasa/:code', (req, res) => {
  const code = req.params.code === 'en' ? 'en' : 'id';
  const cookiePath = (process.env.BASE_PATH || '').replace(/\/+$/, '') || '/';
  res.setHeader('Set-Cookie', `ucc_lang=${code}; Path=${cookiePath}; Max-Age=31536000; SameSite=Lax${process.env.NODE_ENV === 'production' ? '; Secure' : ''}`);
  res.redirect(util.safeNext(req.query.next, '/'));
});

router.get('/robots.txt', (req, res) => {
  res.type('text/plain').send(`User-agent: *\nDisallow: /admin\nDisallow: /dashboard/\nDisallow: /masuk\nDisallow: /daftar\nDisallow: /cari\nSitemap: ${res.locals.baseUrl}/sitemap.xml\n`);
});

router.get('/sitemap.xml', h(async (req, res) => {
  const base = res.locals.baseUrl;
  const urls = ['/'];
  sitemap.forEach((s) => { urls.push(s.path); s.children.forEach((c) => urls.push(c.path)); });
  (await many(`SELECT v.id FROM vacancies v JOIN companies c ON c.id = v.company_id WHERE ${VAC_OPEN}`)).forEach((x) => urls.push('/lowongan-dan-magang/detail-posisi/' + x.id));
  (await many(`SELECT slug FROM companies WHERE status = 'verified' AND show_in_directory`)).forEach((x) => urls.push('/mitra-dudi/direktori-perusahaan/' + x.slug));
  (await many('SELECT slug FROM events WHERE published')).forEach((x) => urls.push('/agenda-dan-event/event/' + x.slug));
  (await many('SELECT slug FROM skill_modules WHERE published')).forEach((x) => urls.push('/pengembangan-karier/modul-keterampilan-industri/' + x.slug));
  const esc = (s) => s.replace(/&/g, '&amp;');
  res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${esc(base + u)}</loc></url>`).join('\n')}\n</urlset>`);
}));

// ------------------------------------------------------------------ beranda
router.get('/', h(async (req, res) => {
  const [stats, vacancies, events, cities] = await Promise.all([
    one(`SELECT
      (SELECT count(*) FROM placement_records WHERE verified)::int AS placed,
      (SELECT count(*) FROM companies WHERE status = 'verified')::int AS partners,
      (SELECT count(*) FROM vacancies v JOIN companies c ON c.id = v.company_id WHERE ${VAC_OPEN})::int AS vacancies,
      (SELECT count(*) FROM users WHERE role = 'mahasiswa')::int AS students,
      (SELECT count(*) FROM tracer_responses)::int AS tracer,
      (SELECT count(*) FROM events WHERE published AND start_at >= now())::int AS events`),
    many(`${VAC_SQL} WHERE ${VAC_OPEN} ORDER BY v.published_at DESC NULLS LAST, v.id DESC LIMIT 6`),
    many(`SELECT * FROM events WHERE published AND start_at >= now() ORDER BY start_at LIMIT 4`),
    many(`SELECT DISTINCT v.city FROM vacancies v JOIN companies c ON c.id = v.company_id WHERE ${VAC_OPEN} AND v.city IS NOT NULL ORDER BY v.city`),
  ]);
  res.render('public/home', { stats, vacancies, events, cities, title: '', crumbs: null, lead: '' });
}));

// ------------------------------------------------------------------ pencarian global
router.get('/cari', lookupLimiter, h(async (req, res) => {
  const q = str(req.query.q, 80);
  const r = { vacancies: [], companies: [], events: [], pages: [], faqs: [] };
  if (q.length >= 2) {
    const p = [like(q)];
    await Promise.all([
      many(`${VAC_SQL} WHERE ${VAC_OPEN} AND (v.title ILIKE $1 OR c.name ILIKE $1 OR v.skills ILIKE $1 OR v.city ILIKE $1 OR v.description_id ILIKE $1) ORDER BY v.id DESC LIMIT 10`, p).then((x) => { r.vacancies = x; }),
      many(`SELECT slug, name, sector, city FROM companies WHERE status = 'verified' AND show_in_directory AND (name ILIKE $1 OR sector ILIKE $1 OR city ILIKE $1) ORDER BY name LIMIT 8`, p).then((x) => { r.companies = x; }),
      many(`SELECT slug, type, title_id, title_en, start_at FROM events WHERE published AND (title_id ILIKE $1 OR title_en ILIKE $1 OR description_id ILIKE $1) ORDER BY start_at DESC LIMIT 8`, p).then((x) => { r.events = x; }),
      many(`SELECT slug, title_id, title_en, summary_id, summary_en FROM pages WHERE published AND (title_id ILIKE $1 OR title_en ILIKE $1 OR summary_id ILIKE $1 OR body_id ILIKE $1 OR body_en ILIKE $1) LIMIT 8`, p).then((x) => { r.pages = x; }),
      many(`SELECT id, audience, q_id, q_en FROM faqs WHERE published AND (q_id ILIKE $1 OR q_en ILIKE $1 OR a_id ILIKE $1 OR a_en ILIKE $1) LIMIT 5`, p).then((x) => { r.faqs = x; }),
    ]);
  }
  const total = r.vacancies.length + r.companies.length + r.events.length + r.pages.length + r.faqs.length;
  const L = isEn(req);
  res.render('public/search', { q, r, total, title: L ? 'Search' : 'Pencarian', lead: '', crumbs: [crumbHome(L), { label: L ? 'Search' : 'Pencarian' }] });
}));

// ------------------------------------------------------------------ LOWONGAN & MAGANG
router.get('/lowongan-dan-magang/katalog-lowongan', h(async (req, res) => {
  const q = str(req.query.q, 80); const tipe = str(req.query.tipe, 20); const kota = str(req.query.kota, 60);
  const fakultas = intOr(req.query.fakultas); const kategori = str(req.query.kategori, 30);
  const params = []; const where = [VAC_OPEN];
  if (q) { params.push(like(q)); where.push(`(v.title ILIKE $${params.length} OR c.name ILIKE $${params.length} OR v.skills ILIKE $${params.length} OR v.target_prodi ILIKE $${params.length})`); }
  if (tipe === 'remote') where.push(`v.work_mode = 'remote'`);
  else if (['fulltime', 'parttime', 'contract', 'internship'].includes(tipe)) { params.push(tipe); where.push(`v.employment_type = $${params.length}`); }
  if (kota) { params.push(kota); where.push(`v.city = $${params.length}`); }
  if (fakultas) { params.push(fakultas); where.push(`(v.faculty_id = $${params.length} OR v.faculty_id IS NULL)`); }
  if (['lowongan', 'magang_semester', 'magang_riset', 'proyek_industri'].includes(kategori)) { params.push(kategori); where.push(`v.category = $${params.length}`); }
  const W = 'WHERE ' + where.join(' AND ');
  const total = (await one(`SELECT count(*)::int AS n FROM vacancies v JOIN companies c ON c.id = v.company_id ${W}`, params)).n;
  const pg = pager(total, intOr(req.query.page, 1), 12);
  const rows = await many(`${VAC_SQL} ${W} ORDER BY v.published_at DESC NULLS LAST, v.id DESC LIMIT 12 OFFSET ${(pg.page - 1) * 12}`, params);
  const [cities, faculties] = await Promise.all([
    many(`SELECT DISTINCT v.city FROM vacancies v JOIN companies c ON c.id = v.company_id WHERE ${VAC_OPEN} AND v.city IS NOT NULL ORDER BY v.city`),
    many('SELECT id, name_id, name_en FROM faculties ORDER BY id'),
  ]);
  view(req, res, 'public/vacancies', { rows, pg, total, cities, faculties, flt: { q, tipe, kota, fakultas, kategori }, mode: 'catalog' });
}));

router.get('/lowongan-dan-magang/magang-lokal', h(async (req, res) => {
  const rows = await many(`${VAC_SQL} WHERE ${VAC_OPEN} AND v.category <> 'lowongan' ORDER BY v.published_at DESC NULLS LAST, v.id DESC LIMIT 60`);
  const groups = { magang_semester: [], magang_riset: [], proyek_industri: [] };
  rows.forEach((v) => { if (groups[v.category]) groups[v.category].push(v); });
  const page = await one(`SELECT * FROM pages WHERE slug = 'lowongan-dan-magang/magang-lokal' AND published`);
  view(req, res, 'public/internships', { groups, page });
}));

router.get('/lowongan-dan-magang/detail-posisi', h(async (req, res) => {
  const page = await one(`SELECT * FROM pages WHERE slug = 'lowongan-dan-magang/detail-posisi' AND published`);
  const rows = await many(`${VAC_SQL} WHERE ${VAC_OPEN} ORDER BY v.published_at DESC NULLS LAST, v.id DESC LIMIT 9`);
  view(req, res, 'public/position-index', { page, rows });
}));

async function loadVacancy(id) {
  return one(`${VAC_SQL} WHERE v.id = $1 AND v.status IN ('published','closed') AND c.status = 'verified'`, [id]);
}

router.get('/lowongan-dan-magang/detail-posisi/:id', h(async (req, res, next) => {
  const v = await loadVacancy(intOr(req.params.id, 0));
  if (!v) return next();
  const L = isEn(req);
  const expired = v.status === 'closed' || (v.deadline && v.deadline < new Date().toISOString().slice(0, 10));
  const applied = req.user ? await one('SELECT id, status FROM applications WHERE vacancy_id = $1 AND user_id = $2', [v.id, req.user.id]) : null;
  const similar = await many(`${VAC_SQL} WHERE ${VAC_OPEN} AND v.id <> $1 AND (v.company_id = $2 OR v.category = $3) ORDER BY v.id DESC LIMIT 3`, [v.id, v.company_id, v.category]);
  res.render('public/vacancy-detail', { v, expired, applied, similar, title: v.title, lead: v.company_name, crumbs: crumbs(L, 1, 2, v.title) });
}));

router.post('/lowongan-dan-magang/detail-posisi/:id/lamar', formLimiter, h(async (req, res, next) => {
  const id = intOr(req.params.id, 0);
  const v = await loadVacancy(id);
  if (!v) return next();
  const back = `/lowongan-dan-magang/detail-posisi/${id}`;
  if (!req.user) { req.flash('warn', 'Silakan masuk atau daftar akun mahasiswa/alumni terlebih dahulu.'); return res.redirect('/masuk?next=' + encodeURIComponent(back)); }
  if (req.user.role !== 'mahasiswa') { req.flash('error', 'Hanya akun mahasiswa/alumni yang dapat melamar.'); return res.redirect(back); }
  if (v.status !== 'published' || (v.deadline && v.deadline < new Date().toISOString().slice(0, 10))) { req.flash('error', 'Lowongan ini sudah ditutup.'); return res.redirect(back); }
  const cv = await one('SELECT headline, summary FROM cv_profiles WHERE user_id = $1', [req.user.id]);
  if (!cv || !cv.summary) { req.flash('warn', 'Lengkapi CV digital Anda terlebih dahulu sebelum melamar.'); return res.redirect('/dashboard/mahasiswa-alumni/profil-dan-cv-digital'); }
  const note = str(req.body.cover_note, 2000) || null;
  const ins = await one(`INSERT INTO applications (vacancy_id, user_id, cover_note) VALUES ($1,$2,$3) ON CONFLICT (vacancy_id, user_id) DO NOTHING RETURNING id`, [id, req.user.id, note]);
  req.flash(ins ? 'success' : 'info', ins ? 'Lamaran terkirim. Pantau statusnya di dashboard Anda.' : 'Anda sudah melamar posisi ini.');
  res.redirect(ins ? '/dashboard/mahasiswa-alumni/lamaran-dan-riwayat-magang' : back);
}));

router.get('/lowongan-dan-magang/pengaduan-lowongan-fiktif-atau-pelanggaran', h(async (req, res) => {
  const tiket = str(req.query.tiket, 20).toUpperCase();
  const found = tiket ? await one('SELECT ticket_code, status, admin_note, created_at, updated_at FROM vacancy_reports WHERE ticket_code = $1', [tiket]) : null;
  const vac = intOr(req.query.lowongan) ? await one(`SELECT v.id, v.title, c.name AS company_name FROM vacancies v JOIN companies c ON c.id = v.company_id WHERE v.id = $1`, [intOr(req.query.lowongan)]) : null;
  view(req, res, 'public/report-vacancy', { form: vac ? { vacancy_id: vac.id, company_name: vac.company_name } : {}, vac, errors: [], tiket, found });
}));

router.post('/lowongan-dan-magang/pengaduan-lowongan-fiktif-atau-pelanggaran', formLimiter, h(async (req, res) => {
  const b = req.body;
  if (b.website) return res.redirect('/');
  const reasons = ['fiktif', 'biaya', 'data_pribadi', 'diskriminasi', 'penipuan', 'lainnya'];
  const form = { vacancy_id: intOr(b.vacancy_id), company_name: str(b.company_name, 160), reason: reasons.includes(b.reason) ? b.reason : '', details: str(b.details, 3000), evidence_url: str(b.evidence_url, 500), reporter_name: str(b.reporter_name, 120), reporter_email: str(b.reporter_email, 254).toLowerCase() };
  const errors = [];
  if (!form.reason) errors.push(res.locals.t('Pilih jenis pelanggaran.', 'Choose the violation type.'));
  if (form.details.length < 20) errors.push(res.locals.t('Jelaskan pengaduan Anda (minimal 20 karakter).', 'Describe your report (at least 20 characters).'));
  if (!form.vacancy_id && form.company_name.length < 2) errors.push(res.locals.t('Isi nama perusahaan atau pilih lowongan terkait.', 'Enter the company name or the related vacancy.'));
  if (form.evidence_url && !/^https?:\/\//i.test(form.evidence_url)) errors.push(res.locals.t('Tautan bukti harus diawali http:// atau https://.', 'Evidence link must start with http:// or https://.'));
  if (form.reporter_email && !isEmail(form.reporter_email)) errors.push(res.locals.t('Email tidak valid.', 'Invalid email.'));
  if (errors.length) return view(req, res.status(422), 'public/report-vacancy', { form, vac: null, errors, tiket: '', found: null });
  let code;
  for (let k = 0; k < 5; k++) {
    code = util.randomCode(7, 'ADU');
    try {
      await query(`INSERT INTO vacancy_reports (ticket_code, vacancy_id, company_name, reason, details, evidence_url, reporter_name, reporter_email) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [code, form.vacancy_id && await one('SELECT 1 FROM vacancies WHERE id = $1', [form.vacancy_id]) ? form.vacancy_id : null, form.company_name || null, form.reason, form.details, form.evidence_url || null, form.reporter_name || null, form.reporter_email || null]);
      break;
    } catch (e) { if (e.code !== '23505') throw e; }
  }
  req.flash('success', `Pengaduan diterima. Simpan kode untuk melacak: ${code}`);
  res.redirect(`${req.path}?tiket=${code}`);
}));

// ------------------------------------------------------------------ MITRA DUDI
router.get('/mitra-dudi/direktori-perusahaan', h(async (req, res) => {
  const q = str(req.query.q, 80); const sektor = str(req.query.sektor, 80); const skala = str(req.query.skala, 20);
  const params = []; const where = [`c.status = 'verified'`, 'c.show_in_directory'];
  if (q) { params.push(like(q)); where.push(`(c.name ILIKE $${params.length} OR c.city ILIKE $${params.length} OR c.sector ILIKE $${params.length})`); }
  if (sektor) { params.push(sektor); where.push(`c.sector = $${params.length}`); }
  if (['mikro', 'kecil', 'menengah', 'besar'].includes(skala)) { params.push(skala); where.push(`c.size = $${params.length}`); }
  const W = 'WHERE ' + where.join(' AND ');
  const total = (await one(`SELECT count(*)::int AS n FROM companies c ${W}`, params)).n;
  const pg = pager(total, intOr(req.query.page, 1), 12);
  const rows = await many(`SELECT c.*, (SELECT count(*) FROM vacancies v WHERE v.company_id = c.id AND v.status = 'published' AND (v.deadline IS NULL OR v.deadline >= CURRENT_DATE))::int AS open_vacancies,
                                  (SELECT COALESCE(sum(hired), 0) FROM company_hiring_history h WHERE h.company_id = c.id)::int AS total_hired
                             FROM companies c ${W} ORDER BY c.name LIMIT 12 OFFSET ${(pg.page - 1) * 12}`, params);
  const sectors = await many(`SELECT DISTINCT sector FROM companies WHERE status = 'verified' AND show_in_directory AND sector IS NOT NULL ORDER BY sector`);
  view(req, res, 'public/companies', { rows, pg, total, sectors, flt: { q, sektor, skala } });
}));

router.get('/mitra-dudi/direktori-perusahaan/:slug', h(async (req, res, next) => {
  const c = await one(`SELECT * FROM companies WHERE slug = $1 AND status = 'verified' AND show_in_directory`, [req.params.slug]);
  if (!c) return next();
  const [vacancies, history, testimonials] = await Promise.all([
    many(`${VAC_SQL} WHERE ${VAC_OPEN} AND v.company_id = $1 ORDER BY v.id DESC`, [c.id]),
    many('SELECT * FROM company_hiring_history WHERE company_id = $1 ORDER BY year DESC', [c.id]),
    many(`SELECT * FROM testimonials WHERE kind = 'pengguna' AND published AND consent_given AND company_name = $1 ORDER BY sort LIMIT 3`, [c.name]),
  ]);
  const L = isEn(req);
  res.render('public/company-detail', { c, vacancies, history, testimonials, title: c.name, lead: [c.sector, c.city].filter(Boolean).join(' · '), crumbs: crumbs(L, 2, 0, c.name) });
}));

router.get('/mitra-dudi/registrasi-dan-verifikasi-mitra', h(async (req, res) => {
  const page = await one(`SELECT * FROM pages WHERE slug = 'mitra-dudi/registrasi-dan-verifikasi-mitra' AND published`);
  view(req, res, 'public/partner-register', { page, form: {}, errors: [] });
}));

router.post('/mitra-dudi/registrasi-dan-verifikasi-mitra', formLimiter, h(async (req, res, next) => {
  const bcrypt = require('bcryptjs');
  const { startSession } = require('./auth');
  const b = req.body;
  if (b.website_hp) return res.redirect('/');
  const t = res.locals.t;
  const form = { name: str(b.name, 160), sector: str(b.sector, 80), size: ['mikro', 'kecil', 'menengah', 'besar'].includes(b.size) ? b.size : '', city: str(b.city, 80), website: str(b.website, 300), nib: str(b.nib, 40), description: str(b.description, 2000),
    contact_name: str(b.contact_name, 120), contact_email: str(b.contact_email, 254).toLowerCase(), contact_phone: str(b.contact_phone, 30) };
  const errors = [];
  if (form.name.length < 3) errors.push(t('Nama perusahaan wajib diisi.', 'Company name is required.'));
  if (!form.sector) errors.push(t('Sektor industri wajib diisi.', 'Industry sector is required.'));
  if (!form.size) errors.push(t('Pilih skala usaha.', 'Choose a company size.'));
  if (form.city.length < 2) errors.push(t('Kota wajib diisi.', 'City is required.'));
  if (form.contact_name.length < 3) errors.push(t('Nama narahubung wajib diisi.', 'Contact name is required.'));
  if (!isEmail(form.contact_email)) errors.push(t('Email narahubung tidak valid.', 'Invalid contact email.'));
  if (!/^[0-9+\-\s]{8,20}$/.test(form.contact_phone)) errors.push(t('Nomor telepon narahubung tidak valid.', 'Invalid contact phone number.'));
  if (form.website && !/^https?:\/\//i.test(form.website)) errors.push(t('Situs web harus diawali http:// atau https://.', 'Website must start with http:// or https://.'));
  const pw = String(b.password || '');
  if (pw.length < 8 || pw.length > 100) errors.push(t('Kata sandi minimal 8 karakter.', 'Password must be at least 8 characters.'));
  if (pw !== String(b.password2 || '')) errors.push(t('Konfirmasi kata sandi tidak sama.', 'Passwords do not match.'));
  if (!b.agree) errors.push(t('Anda harus menyetujui tata kelola kerja sama dan kebijakan privasi.', 'You must accept the partnership governance and privacy policy.'));
  if (!errors.length && await one('SELECT 1 FROM users WHERE lower(email) = $1', [form.contact_email])) errors.push(t('Email sudah terdaftar. Silakan masuk.', 'Email already registered. Please sign in.'));
  if (errors.length) {
    const page = await one(`SELECT * FROM pages WHERE slug = 'mitra-dudi/registrasi-dan-verifikasi-mitra' AND published`);
    return view(req, res.status(422), 'public/partner-register', { page, form, errors });
  }
  const hash = await bcrypt.hash(pw, 11);
  const out = await tx(async (c) => {
    let slug = util.slugify(form.name); let n = 1;
    while ((await c.query('SELECT 1 FROM companies WHERE slug = $1', [slug])).rows.length) { n += 1; slug = `${util.slugify(form.name)}-${n}`; }
    const co = (await c.query(`INSERT INTO companies (name, slug, sector, size, city, website, nib, description_id, contact_name, contact_email, contact_phone) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id`,
      [form.name, slug, form.sector, form.size, form.city, form.website || null, form.nib || null, form.description || null, form.contact_name, form.contact_email, form.contact_phone])).rows[0];
    const u = (await c.query(`INSERT INTO users (name, email, password_hash, role, phone, company_id) VALUES ($1,$2,$3,'mitra',$4,$5) RETURNING id, role`, [form.contact_name, form.contact_email, hash, form.contact_phone, co.id])).rows[0];
    return u;
  });
  req.flash('success', 'Pendaftaran diterima. Tim UCC akan memverifikasi perusahaan Anda; lowongan baru dapat dipasang setelah terverifikasi.');
  startSession(req, out, next, () => res.redirect('/dashboard/mitra-dudi'));
}));

router.get('/mitra-dudi/paket-rekrutmen-dan-branding', h(async (req, res) => {
  const packages = await many('SELECT * FROM recruitment_packages WHERE published ORDER BY sort, id');
  const page = await one(`SELECT * FROM pages WHERE slug = 'mitra-dudi/paket-rekrutmen-dan-branding' AND published`);
  view(req, res, 'public/packages', { packages, page });
}));

router.get('/mitra-dudi/permintaan-kandidat-terkurasi', h(async (req, res) => {
  const tiket = str(req.query.tiket, 20).toUpperCase();
  const found = tiket ? await one('SELECT ticket_code, status, admin_note, created_at, updated_at FROM talent_requests WHERE ticket_code = $1', [tiket]) : null;
  const prodi = await many('SELECT p.id, p.name, p.level, f.code FROM prodi p JOIN faculties f ON f.id = p.faculty_id ORDER BY f.id, p.name');
  const page = await one(`SELECT * FROM pages WHERE slug = 'mitra-dudi/permintaan-kandidat-terkurasi' AND published`);
  view(req, res, 'public/talent-request', { page, prodi, form: req.user && req.user.role === 'mitra' ? { company_name: req.user.company_name, contact_name: req.user.name, contact_email: req.user.email } : {}, errors: [], tiket, found });
}));

router.post('/mitra-dudi/permintaan-kandidat-terkurasi', formLimiter, h(async (req, res) => {
  const b = req.body;
  if (b.website) return res.redirect('/');
  const t = res.locals.t;
  const form = { company_name: str(b.company_name, 160), contact_name: str(b.contact_name, 120), contact_email: str(b.contact_email, 254).toLowerCase(), contact_phone: str(b.contact_phone, 30), prodi_target: str(b.prodi_target, 200), competencies: str(b.competencies, 2000), headcount: intOr(b.headcount), needed_by: /^\d{4}-\d{2}-\d{2}$/.test(b.needed_by || '') ? b.needed_by : '', details: str(b.details, 3000) };
  const errors = [];
  if (form.company_name.length < 2) errors.push(t('Nama perusahaan wajib diisi.', 'Company name is required.'));
  if (form.contact_name.length < 3) errors.push(t('Nama narahubung wajib diisi.', 'Contact name is required.'));
  if (!isEmail(form.contact_email)) errors.push(t('Email tidak valid.', 'Invalid email.'));
  if (form.competencies.length < 10) errors.push(t('Jelaskan kompetensi yang dibutuhkan (minimal 10 karakter).', 'Describe the competencies needed (at least 10 characters).'));
  if (form.headcount !== null && (form.headcount < 1 || form.headcount > 1000)) errors.push(t('Jumlah kandidat tidak valid.', 'Invalid headcount.'));
  if (errors.length) {
    const prodi = await many('SELECT p.id, p.name, p.level, f.code FROM prodi p JOIN faculties f ON f.id = p.faculty_id ORDER BY f.id, p.name');
    return view(req, res.status(422), 'public/talent-request', { page: null, prodi, form, errors, tiket: '', found: null });
  }
  let code;
  for (let k = 0; k < 5; k++) {
    code = util.randomCode(7, 'KND');
    try {
      await query(`INSERT INTO talent_requests (ticket_code, company_id, company_name, contact_name, contact_email, contact_phone, prodi_target, competencies, headcount, needed_by, details) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
        [code, req.user && req.user.role === 'mitra' ? req.user.company_id : null, form.company_name, form.contact_name, form.contact_email, form.contact_phone || null, form.prodi_target || null, form.competencies, form.headcount, form.needed_by || null, form.details || null]);
      break;
    } catch (e) { if (e.code !== '23505') throw e; }
  }
  req.flash('success', `Permintaan diterima. Simpan kode untuk melacak: ${code}`);
  res.redirect(`${req.path}?tiket=${code}`);
}));

router.get('/mitra-dudi/testimoni-pengguna-lulusan', h(async (req, res) => {
  const rows = await many(`SELECT * FROM testimonials WHERE kind = 'pengguna' AND published AND consent_given ORDER BY sort, id DESC`);
  view(req, res, 'public/testimonials', { rows, kind: 'pengguna' });
}));

// ------------------------------------------------------------------ ALUMNI & TRACER STUDY
router.get('/alumni-dan-tracer-study/portal-tracer-study', h(async (req, res) => {
  let mine = null; let prodi = [];
  if (req.user && req.user.role === 'mahasiswa') {
    mine = await one('SELECT * FROM tracer_responses WHERE user_id = $1 AND survey_year = $2', [req.user.id, new Date().getFullYear()]);
    prodi = await many('SELECT p.id, p.name, p.level, f.code FROM prodi p JOIN faculties f ON f.id = p.faculty_id ORDER BY f.id, p.name');
  }
  const agg = await one(`SELECT count(*)::int AS n, count(*) FILTER (WHERE work_status IN ('bekerja','wirausaha','studi_lanjut'))::int AS productive FROM tracer_responses`);
  const page = await one(`SELECT * FROM pages WHERE slug = 'alumni-dan-tracer-study/portal-tracer-study' AND published`);
  view(req, res, 'public/tracer', { page, mine, prodi, agg, form: mine || { prodi_id: req.user && req.user.prodi_id, grad_year: req.user && req.user.grad_year }, errors: [], year: new Date().getFullYear() });
}));

router.post('/alumni-dan-tracer-study/portal-tracer-study', formLimiter, h(async (req, res) => {
  const back = '/alumni-dan-tracer-study/portal-tracer-study';
  if (!req.user) { req.flash('warn', 'Masuk atau daftar terlebih dahulu untuk mengisi tracer study.'); return res.redirect('/masuk?next=' + encodeURIComponent(back)); }
  if (req.user.role !== 'mahasiswa') { req.flash('error', 'Tracer study diisi oleh akun mahasiswa/alumni.'); return res.redirect(back); }
  const b = req.body; const t = res.locals.t; const year = new Date().getFullYear();
  const WS = ['bekerja', 'wirausaha', 'studi_lanjut', 'mencari', 'belum_mencari'];
  const form = { prodi_id: intOr(b.prodi_id), grad_year: intOr(b.grad_year), work_status: WS.includes(b.work_status) ? b.work_status : '', months_to_job: intOr(b.months_to_job), employer: str(b.employer, 160), sector: str(b.sector, 100), job_title: str(b.job_title, 120), city: str(b.city, 80),
    salary_range: ['<3', '3-5', '5-8', '8-12', '>12'].includes(b.salary_range) ? b.salary_range : '', field_relevance: intOr(b.field_relevance), level_match: ['lebih_tinggi', 'sesuai', 'lebih_rendah'].includes(b.level_match) ? b.level_match : '',
    satisfaction: intOr(b.satisfaction), skills_gap: str(b.skills_gap, 1000), feedback: str(b.feedback, 1500) };
  const errors = [];
  if (!form.work_status) errors.push(t('Pilih status Anda saat ini.', 'Choose your current status.'));
  if (!form.prodi_id) errors.push(t('Pilih program studi.', 'Choose your study programme.'));
  if (!form.grad_year || form.grad_year < 1980 || form.grad_year > year + 1) errors.push(t('Tahun lulus tidak valid.', 'Invalid graduation year.'));
  if (form.months_to_job !== null && (form.months_to_job < 0 || form.months_to_job > 120)) errors.push(t('Masa tunggu kerja tidak valid (0–120 bulan).', 'Invalid waiting time (0–120 months).'));
  [['field_relevance', 'Kesesuaian bidang', 'Field relevance'], ['satisfaction', 'Kepuasan', 'Satisfaction']].forEach(([k, a, e]) => { if (form[k] !== null && (form[k] < 1 || form[k] > 5)) errors.push(t(`${a} harus 1–5.`, `${e} must be 1–5.`)); });
  const pr = form.prodi_id ? await one('SELECT id FROM prodi WHERE id = $1', [form.prodi_id]) : null;
  if (form.prodi_id && !pr) errors.push(t('Program studi tidak valid.', 'Invalid study programme.'));
  if (errors.length) {
    const prodi = await many('SELECT p.id, p.name, p.level, f.code FROM prodi p JOIN faculties f ON f.id = p.faculty_id ORDER BY f.id, p.name');
    const agg = await one(`SELECT count(*)::int AS n, count(*) FILTER (WHERE work_status IN ('bekerja','wirausaha','studi_lanjut'))::int AS productive FROM tracer_responses`);
    return view(req, res.status(422), 'public/tracer', { page: null, mine: null, prodi, agg, form, errors, year });
  }
  await query(`INSERT INTO tracer_responses (user_id, survey_year, prodi_id, grad_year, work_status, months_to_job, employer, sector, job_title, city, salary_range, field_relevance, level_match, satisfaction, skills_gap, feedback)
               VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)
               ON CONFLICT (user_id, survey_year) DO UPDATE SET prodi_id=$3, grad_year=$4, work_status=$5, months_to_job=$6, employer=$7, sector=$8, job_title=$9, city=$10, salary_range=$11, field_relevance=$12, level_match=$13, satisfaction=$14, skills_gap=$15, feedback=$16`,
    [req.user.id, year, form.prodi_id, form.grad_year, form.work_status, form.months_to_job, form.employer || null, form.sector || null, form.job_title || null, form.city || null, form.salary_range || null, form.field_relevance, form.level_match || null, form.satisfaction, form.skills_gap || null, form.feedback || null]);
  req.flash('success', 'Terima kasih! Jawaban tracer study Anda tersimpan.');
  res.redirect(back);
}));

router.get('/alumni-dan-tracer-study/direktori-alumni-dan-mentor', h(async (req, res) => {
  const q = str(req.query.q, 80); const prodi = intOr(req.query.prodi); const kota = str(req.query.kota, 60); const industri = str(req.query.industri, 80); const mentor = req.query.mentor === '1';
  const params = []; const where = ['a.consent_directory', `u.role = 'mahasiswa'`, 'u.active'];
  if (q) { params.push(like(q)); where.push(`(u.name ILIKE $${params.length} OR a.employer ILIKE $${params.length} OR a.job_title ILIKE $${params.length})`); }
  if (prodi) { params.push(prodi); where.push(`u.prodi_id = $${params.length}`); }
  if (kota) { params.push(kota); where.push(`a.city = $${params.length}`); }
  if (industri) { params.push(industri); where.push(`a.industry = $${params.length}`); }
  if (mentor) where.push('a.mentor_available');
  const W = 'WHERE ' + where.join(' AND ');
  const total = (await one(`SELECT count(*)::int AS n FROM alumni_profiles a JOIN users u ON u.id = a.user_id ${W}`, params)).n;
  const pg = pager(total, intOr(req.query.page, 1), 12);
  const rows = await many(`SELECT u.id, u.name, u.grad_year, p.name AS prodi_name, a.city, a.industry, a.employer, a.job_title, a.mentor_available, a.mentor_topics, a.anonymize, a.linkedin
                             FROM alumni_profiles a JOIN users u ON u.id = a.user_id LEFT JOIN prodi p ON p.id = u.prodi_id ${W} ORDER BY u.grad_year DESC NULLS LAST, u.name LIMIT 12 OFFSET ${(pg.page - 1) * 12}`, params);
  const [prodiList, cities, industries] = await Promise.all([
    many('SELECT p.id, p.name, p.level, f.code FROM prodi p JOIN faculties f ON f.id = p.faculty_id ORDER BY f.id, p.name'),
    many(`SELECT DISTINCT a.city FROM alumni_profiles a WHERE a.consent_directory AND a.city IS NOT NULL ORDER BY a.city`),
    many(`SELECT DISTINCT a.industry FROM alumni_profiles a WHERE a.consent_directory AND a.industry IS NOT NULL ORDER BY a.industry`),
  ]);
  view(req, res, 'public/alumni-directory', { rows, pg, total, prodiList, cities, industries, flt: { q, prodi, kota, industri, mentor } });
}));

router.post('/alumni-dan-tracer-study/direktori-alumni-dan-mentor/mentoring/:id', formLimiter, h(async (req, res, next) => {
  const back = '/alumni-dan-tracer-study/direktori-alumni-dan-mentor';
  if (!req.user) { req.flash('warn', 'Masuk terlebih dahulu untuk mengajukan mentoring.'); return res.redirect('/masuk?next=' + encodeURIComponent(back)); }
  if (req.user.role !== 'mahasiswa') { req.flash('error', 'Hanya akun mahasiswa/alumni yang dapat mengajukan mentoring.'); return res.redirect(back); }
  const id = intOr(req.params.id, 0);
  const mentor = await one(`SELECT u.id FROM alumni_profiles a JOIN users u ON u.id = a.user_id WHERE u.id = $1 AND a.consent_directory AND a.mentor_available AND u.active`, [id]);
  if (!mentor) return next();
  if (mentor.id === req.user.id) { req.flash('error', 'Anda tidak dapat mengajukan mentoring ke diri sendiri.'); return res.redirect(back); }
  const topic = str(req.body.topic, 160); const message = str(req.body.message, 1000);
  if (topic.length < 3) { req.flash('error', 'Topik mentoring wajib diisi.'); return res.redirect(back); }
  const dup = await one(`SELECT 1 FROM mentoring_requests WHERE mentee_id = $1 AND mentor_id = $2 AND status = 'diajukan'`, [req.user.id, id]);
  if (dup) { req.flash('info', 'Pengajuan Anda ke mentor ini masih menunggu jawaban.'); return res.redirect(back); }
  await query('INSERT INTO mentoring_requests (mentee_id, mentor_id, topic, message) VALUES ($1,$2,$3,$4)', [req.user.id, id, topic, message || null]);
  req.flash('success', 'Permintaan mentoring terkirim. Mentor akan menanggapi lewat dashboard.');
  res.redirect(back);
}));

router.get('/alumni-dan-tracer-study/jejaring-ikatan-alumni-dan-bab-wilayah', h(async (req, res) => {
  const rows = await many('SELECT * FROM alumni_chapters WHERE published ORDER BY sort, name');
  const page = await one(`SELECT * FROM pages WHERE slug = 'alumni-dan-tracer-study/jejaring-ikatan-alumni-dan-bab-wilayah' AND published`);
  view(req, res, 'public/chapters', { rows, page });
}));
router.get('/alumni-dan-tracer-study/alumni-entrepreneurship-dan-umkm', h(async (req, res) => {
  const rows = await many('SELECT * FROM alumni_enterprises WHERE published AND consent_given ORDER BY sort, name');
  view(req, res, 'public/enterprises', { rows });
}));
router.get('/alumni-dan-tracer-study/jejak-karier-dan-cerita-sukses', h(async (req, res) => {
  const rows = await many(`SELECT t.*, p.name AS prodi_name FROM testimonials t LEFT JOIN prodi p ON p.id = t.prodi_id WHERE t.kind = 'alumni' AND t.published AND t.consent_given ORDER BY t.sort, t.id DESC`);
  view(req, res, 'public/testimonials', { rows, kind: 'alumni' });
}));

// ------------------------------------------------------------------ PENGEMBANGAN KARIER
const SLOT_SQL = `SELECT s.*, st.name AS counselor_name,
    (SELECT count(*) FROM counseling_bookings b WHERE b.slot_id = s.id AND b.status <> 'batal')::int AS booked
  FROM counseling_slots s LEFT JOIN staff st ON st.id = s.counselor_id`;

function slotsPage(kinds, tpl) {
  return h(async (req, res) => {
    const slots = await many(`${SLOT_SQL} WHERE s.status = 'open' AND s.starts_at > now() AND s.kind = ANY($1) ORDER BY s.starts_at LIMIT 30`, [kinds]);
    const mine = req.user ? await many(`SELECT slot_id FROM counseling_bookings WHERE user_id = $1 AND status <> 'batal'`, [req.user.id]) : [];
    const page = await one('SELECT * FROM pages WHERE slug = $1 AND published', [req.path.replace(/^\//, '')]);
    const extra = tpl ? await tpl(req) : {};
    view(req, res, 'public/slots', { slots, mine: new Set(mine.map((m) => m.slot_id)), page, kinds, ...extra });
  });
}
router.get('/pengembangan-karier/klinik-cv-dan-portofolio', slotsPage(['review_cv'], async () => ({ resources: await many(`SELECT * FROM resources WHERE published AND category ILIKE ANY(ARRAY['%CV%','%Portofolio%','%Surat%']) ORDER BY sort, id LIMIT 6`) })));
router.get('/pengembangan-karier/simulasi-wawancara-dan-asesmen', slotsPage(['simulasi_wawancara', 'asesmen', 'konseling'], async () => ({ questions: await many('SELECT * FROM interview_questions WHERE published ORDER BY category, sort, id') })));

router.post('/pengembangan-karier/pesan-slot/:id', formLimiter, h(async (req, res, next) => {
  const back = util.safeNext(req.body.back, '/pengembangan-karier/klinik-cv-dan-portofolio');
  if (!req.user) { req.flash('warn', 'Masuk terlebih dahulu untuk memesan jadwal.'); return res.redirect('/masuk?next=' + encodeURIComponent(back)); }
  if (req.user.role !== 'mahasiswa') { req.flash('error', 'Hanya akun mahasiswa/alumni yang dapat memesan jadwal.'); return res.redirect(back); }
  const id = intOr(req.params.id, 0); const topic = str(req.body.topic, 200) || null;
  const result = await tx(async (c) => {
    const s = (await c.query('SELECT * FROM counseling_slots WHERE id = $1 FOR UPDATE', [id])).rows[0];
    if (!s) return 'none';
    if (s.status !== 'open' || new Date(s.starts_at) <= new Date()) return 'closed';
    if ((await c.query(`SELECT 1 FROM counseling_bookings WHERE slot_id = $1 AND user_id = $2 AND status <> 'batal'`, [id, req.user.id])).rows.length) return 'dup';
    const n = (await c.query(`SELECT count(*)::int AS n FROM counseling_bookings WHERE slot_id = $1 AND status <> 'batal'`, [id])).rows[0].n;
    if (n >= s.quota) return 'full';
    await c.query(`INSERT INTO counseling_bookings (slot_id, user_id, topic) VALUES ($1,$2,$3) ON CONFLICT (slot_id, user_id) DO UPDATE SET status = 'dipesan', topic = EXCLUDED.topic`, [id, req.user.id, topic]);
    return 'ok';
  });
  if (result === 'none') return next();
  const msg = { ok: ['success', 'Jadwal berhasil dipesan. Lihat di dashboard Anda.'], closed: ['error', 'Jadwal sudah ditutup.'], dup: ['info', 'Anda sudah memesan jadwal ini.'], full: ['error', 'Kuota jadwal ini sudah penuh.'] }[result];
  req.flash(msg[0], msg[1]);
  res.redirect(result === 'ok' ? '/dashboard/mahasiswa-alumni/jadwal-konseling-dan-interview' : back);
}));

// ---- tes minat & kesiapan (indikatif, swa-penilaian)
const RIASEC = { R: ['Realistis', 'Realistic', 'Praktis, teknis, bekerja dengan alat/fisik.', 'Practical, technical, hands-on work.'], I: ['Investigatif', 'Investigative', 'Analitis, riset, pemecahan masalah.', 'Analytical, research, problem solving.'], A: ['Artistik', 'Artistic', 'Kreatif, ekspresif, desain & konten.', 'Creative, expressive, design & content.'], S: ['Sosial', 'Social', 'Membantu, mengajar, melayani orang.', 'Helping, teaching, serving people.'], E: ['Enterprising', 'Enterprising', 'Memimpin, meyakinkan, berbisnis.', 'Leading, persuading, business.'], C: ['Konvensional', 'Conventional', 'Teratur, administratif, detail.', 'Organised, administrative, detail-oriented.'] };
const READY = { self: ['Kesadaran diri', 'Self-awareness'], komunikasi: ['Komunikasi', 'Communication'], teknis: ['Keterampilan teknis', 'Technical skills'], jejaring: ['Jejaring & pencarian kerja', 'Networking & job search'], dokumen: ['Dokumen lamaran', 'Application documents'] };

async function quizData(quiz) { return many('SELECT id, dimension, text_id, text_en FROM quiz_questions WHERE quiz = $1 AND published ORDER BY sort, id', [quiz]); }
function scoreQuiz(quiz, questions, body) {
  const sums = {}; const counts = {};
  for (const q of questions) {
    const v = intOr(body['q' + q.id]);
    if (v === null || v < 1 || v > 5) return null;
    sums[q.dimension] = (sums[q.dimension] || 0) + v; counts[q.dimension] = (counts[q.dimension] || 0) + 1;
  }
  const scores = {};
  Object.keys(sums).forEach((d) => { scores[d] = quiz === 'minat' ? sums[d] : Math.round((sums[d] / (counts[d] * 5)) * 100); });
  return scores;
}
async function quizPage(req, res, quiz, extra = {}) {
  const questions = await quizData(quiz);
  const last = req.user ? await one('SELECT scores, created_at FROM quiz_results WHERE user_id = $1 AND quiz = $2 ORDER BY id DESC LIMIT 1', [req.user.id, quiz]) : null;
  view(req, res, 'public/quiz', { questions, last, RIASEC, READY, result: null, quiz, errors: [], ...extra });
}
router.get('/pengembangan-karier/tes-minat-dan-kesiapan-kerja', h(async (req, res) => quizPage(req, res, req.query.tes === 'kesiapan' ? 'kesiapan' : 'minat')));
router.post('/pengembangan-karier/tes-minat-dan-kesiapan-kerja', formLimiter, h(async (req, res) => {
  const quiz = req.body.quiz === 'kesiapan' ? 'kesiapan' : 'minat';
  const questions = await quizData(quiz);
  const scores = scoreQuiz(quiz, questions, req.body);
  if (!scores) return quizPage(req, res.status(422), quiz, { errors: [res.locals.t('Jawab semua pernyataan (skala 1–5).', 'Answer all statements (1–5 scale).')] });
  let summary;
  if (quiz === 'minat') summary = Object.entries(scores).sort((a, b) => b[1] - a[1]).slice(0, 3).map((x) => x[0]).join('');
  else summary = String(Math.round(Object.values(scores).reduce((a, b) => a + b, 0) / Object.keys(scores).length));
  if (req.user) await query('INSERT INTO quiz_results (user_id, quiz, scores, summary) VALUES ($1,$2,$3,$4)', [req.user.id, quiz, JSON.stringify(scores), summary]);
  return quizPage(req, res, quiz, { result: { scores, summary }, questions });
}));

router.get('/pengembangan-karier/modul-keterampilan-industri', h(async (req, res) => {
  const mods = await many(`SELECT m.*, ${req.user ? '(SELECT 1 FROM module_progress p WHERE p.module_id = m.id AND p.user_id = ' + Number(req.user.id) + ')' : 'NULL'} AS done FROM skill_modules m WHERE m.published ORDER BY m.category, m.sort, m.id`);
  view(req, res, 'public/modules', { mods });
}));
router.get('/pengembangan-karier/modul-keterampilan-industri/:slug', h(async (req, res, next) => {
  const m = await one('SELECT * FROM skill_modules WHERE slug = $1 AND published', [req.params.slug]);
  if (!m) return next();
  const done = req.user ? await one('SELECT 1 AS d FROM module_progress WHERE user_id = $1 AND module_id = $2', [req.user.id, m.id]) : null;
  const L = isEn(req);
  res.render('public/module-detail', { m, done: !!done, title: (L && m.title_en) || m.title_id, lead: '', crumbs: crumbs(L, 5, 3, (L && m.title_en) || m.title_id) });
}));
router.post('/pengembangan-karier/modul-keterampilan-industri/:slug/selesai', formLimiter, h(async (req, res, next) => {
  const m = await one('SELECT id, slug FROM skill_modules WHERE slug = $1 AND published', [req.params.slug]);
  if (!m) return next();
  const back = `/pengembangan-karier/modul-keterampilan-industri/${m.slug}`;
  if (!req.user) return res.redirect('/masuk?next=' + encodeURIComponent(back));
  await query('INSERT INTO module_progress (user_id, module_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [req.user.id, m.id]);
  req.flash('success', 'Modul ditandai selesai.');
  res.redirect(back);
}));

router.get('/pengembangan-karier/bank-template-dan-panduan', h(async (req, res) => {
  const rows = await many('SELECT * FROM resources WHERE published ORDER BY kind, category, sort, id');
  view(req, res, 'public/resources', { rows });
}));

// ------------------------------------------------------------------ AGENDA & EVENT
async function eventList(req, res, types, page) {
  const upcoming = await many('SELECT e.*, c.name AS company_name FROM events e LEFT JOIN companies c ON c.id = e.company_id WHERE e.published AND e.start_at >= now() AND e.type = ANY($1) ORDER BY e.start_at', [types]);
  const past = await many('SELECT e.*, c.name AS company_name FROM events e LEFT JOIN companies c ON c.id = e.company_id WHERE e.published AND e.start_at < now() AND e.type = ANY($1) ORDER BY e.start_at DESC LIMIT 6', [types]);
  view(req, res, 'public/events', { upcoming, past, page });
}
router.get('/agenda-dan-event/career-expo-dan-job-fair', h(async (req, res) => eventList(req, res, EVENT_GROUPS.expo, null)));
router.get('/agenda-dan-event/campus-hiring-dan-walk-in-interview', h(async (req, res) => eventList(req, res, EVENT_GROUPS.hiring, null)));
router.get('/agenda-dan-event/webinar-industri-dan-alumni-talk', h(async (req, res) => eventList(req, res, EVENT_GROUPS.webinar, null)));
router.get('/agenda-dan-event/arsip-dan-rekaman-kegiatan', h(async (req, res) => {
  const q = str(req.query.q, 80); const tipe = str(req.query.tipe, 20);
  const params = []; const where = ['e.published', 'e.start_at < now()'];
  if (q) { params.push(like(q)); where.push(`(e.title_id ILIKE $${params.length} OR e.title_en ILIKE $${params.length})`); }
  if (['career_expo', 'job_fair', 'campus_hiring', 'walk_in', 'webinar', 'alumni_talk', 'workshop'].includes(tipe)) { params.push(tipe); where.push(`e.type = $${params.length}`); }
  const rows = await many(`SELECT e.* FROM events e WHERE ${where.join(' AND ')} ORDER BY e.start_at DESC LIMIT 60`, params);
  view(req, res, 'public/archive', { rows, flt: { q, tipe } });
}));

router.get('/agenda-dan-event/kalender.ics', h(async (req, res) => {
  const rows = await many('SELECT * FROM events WHERE published AND start_at >= now() - interval \'30 days\' ORDER BY start_at');
  const fmt = (d) => new Date(d).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//UCC UIKA//ID', 'CALSCALE:GREGORIAN'];
  rows.forEach((e) => {
    lines.push('BEGIN:VEVENT', `UID:ucc-event-${e.id}@uika-bogor.ac.id`, `DTSTAMP:${fmt(new Date())}`, `DTSTART:${fmt(e.start_at)}`, `DTEND:${fmt(e.end_at || new Date(new Date(e.start_at).getTime() + 3600000))}`,
      `SUMMARY:${util.icsEscape(e.title_id)}`, `LOCATION:${util.icsEscape(e.location || '')}`, 'END:VEVENT');
  });
  lines.push('END:VCALENDAR');
  res.type('text/calendar; charset=utf-8').send(lines.join('\r\n'));
}));

async function loadEvent(slug) {
  return one(`SELECT e.*, c.name AS company_name, c.slug AS company_slug,
      (SELECT count(*) FROM event_registrations r WHERE r.event_id = e.id AND r.status <> 'batal')::int AS registered
    FROM events e LEFT JOIN companies c ON c.id = e.company_id WHERE e.slug = $1 AND e.published`, [slug]);
}
router.get('/agenda-dan-event/event/:slug', h(async (req, res, next) => {
  const e = await loadEvent(req.params.slug);
  if (!e) return next();
  const L = isEn(req);
  const tiket = str(req.query.kode, 20).toUpperCase();
  const found = tiket ? await one('SELECT reg_code, name, status, created_at FROM event_registrations WHERE reg_code = $1 AND event_id = $2', [tiket, e.id]) : null;
  res.render('public/event-detail', { e, found, form: req.user ? { name: req.user.name, email: req.user.email, phone: req.user.phone } : {}, errors: [], title: (L && e.title_en) || e.title_id, lead: '', crumbs: [crumbHome(L), { label: sec(5).title[L ? 1 : 0], href: sec(5).path }, { label: (L && e.title_en) || e.title_id }] });
}));
router.post('/agenda-dan-event/event/:slug/daftar', formLimiter, h(async (req, res, next) => {
  const e = await loadEvent(req.params.slug);
  if (!e) return next();
  const b = req.body; const t = res.locals.t; const L = isEn(req);
  if (b.website) return res.redirect('/');
  const form = { name: str(b.name, 120), email: str(b.email, 254).toLowerCase(), phone: str(b.phone, 30), affiliation: str(b.affiliation, 160) };
  const errors = [];
  if (form.name.length < 3) errors.push(t('Nama lengkap wajib diisi.', 'Full name is required.'));
  if (!isEmail(form.email)) errors.push(t('Email tidak valid.', 'Invalid email.'));
  const ended = new Date(e.end_at || e.start_at) < new Date();
  if (ended) errors.push(t('Event sudah berakhir.', 'This event has ended.'));
  const fail = (code) => res.status(code).render('public/event-detail', { e, found: null, form, errors, title: (L && e.title_en) || e.title_id, lead: '', crumbs: [crumbHome(L), { label: sec(5).title[L ? 1 : 0], href: sec(5).path }, { label: (L && e.title_en) || e.title_id }] });
  if (errors.length) return fail(422);
  let code = null; let state = 'ok';
  for (let k = 0; k < 5 && !code; k++) {
    const c = util.randomCode(7, 'REG');
    try {
      state = await tx(async (cl) => {
        const ev = (await cl.query('SELECT id, quota FROM events WHERE id = $1 FOR UPDATE', [e.id])).rows[0];
        const n = (await cl.query(`SELECT count(*)::int AS n FROM event_registrations WHERE event_id = $1 AND status <> 'batal'`, [e.id])).rows[0].n;
        if (ev.quota !== null && n >= ev.quota) return 'full';
        if ((await cl.query(`SELECT 1 FROM event_registrations WHERE event_id = $1 AND lower(email) = $2 AND status <> 'batal'`, [e.id, form.email])).rows.length) return 'dup';
        await cl.query('INSERT INTO event_registrations (event_id, user_id, name, email, phone, affiliation, reg_code) VALUES ($1,$2,$3,$4,$5,$6,$7)', [e.id, req.user ? req.user.id : null, form.name, form.email, form.phone || null, form.affiliation || null, c]);
        return 'ok';
      });
      code = c;
    } catch (err) { if (err.code !== '23505') throw err; }
    if (state !== 'ok') break;
  }
  if (state === 'full') { errors.push(t('Kuota pendaftaran sudah penuh.', 'Registration quota is full.')); return fail(422); }
  if (state === 'dup') { errors.push(t('Email ini sudah terdaftar pada event ini.', 'This email is already registered for this event.')); return fail(422); }
  req.flash('success', `Pendaftaran berhasil. Kode Anda: ${code}`);
  res.redirect(`/agenda-dan-event/event/${e.slug}?kode=${code}`);
}));

// ------------------------------------------------------------------ PUBLIKASI & IKU
async function tracerStats(facultyId) {
  const fw = facultyId ? 'AND p.faculty_id = ' + Number(facultyId) : '';
  const [status, byProdi, sat] = await Promise.all([
    many(`SELECT t.work_status, count(*)::int AS n FROM tracer_responses t LEFT JOIN prodi p ON p.id = t.prodi_id WHERE true ${fw} GROUP BY t.work_status ORDER BY n DESC`),
    many(`SELECT p.name AS prodi, f.code AS fac, count(t.id)::int AS responses,
            COALESCE((SELECT sum(g.graduates) FROM graduate_counts g WHERE g.prodi_id = p.id AND g.grad_year >= EXTRACT(YEAR FROM now())::int - 3), 0)::int AS graduates,
            round(avg(t.months_to_job) FILTER (WHERE t.months_to_job IS NOT NULL), 1)::float AS avg_wait,
            round(avg(t.field_relevance), 1)::float AS relevance
          FROM prodi p JOIN faculties f ON f.id = p.faculty_id LEFT JOIN tracer_responses t ON t.prodi_id = p.id WHERE true ${fw} GROUP BY p.id, f.code ORDER BY f.code, p.name`),
    one(`SELECT round(avg(t.satisfaction), 2)::float AS satisfaction, round(avg(t.field_relevance), 2)::float AS relevance, round(avg(t.months_to_job), 1)::float AS wait, count(*)::int AS n FROM tracer_responses t LEFT JOIN prodi p ON p.id = t.prodi_id WHERE true ${fw}`),
  ]);
  return { status, byProdi, sat };
}
router.get('/publikasi-dan-iku/laporan-tracer-study-dan-kebekerjaan', h(async (req, res) => {
  const stats = await tracerStats(null);
  const reports = await many(`SELECT * FROM publications WHERE kind IN ('laporan_tracer','laporan_lain') AND published ORDER BY year DESC NULLS LAST, id DESC`);
  view(req, res, 'public/tracer-report', { stats, reports });
}));
router.get('/publikasi-dan-iku/profil-pengguna-lulusan-per-fakultas', h(async (req, res) => {
  const faculties = await many('SELECT * FROM faculties ORDER BY id');
  const fid = intOr(req.query.fakultas) || (faculties[0] && faculties[0].id);
  const stats = await tracerStats(fid);
  const [reports, testi, top] = await Promise.all([
    many(`SELECT * FROM publications WHERE kind = 'profil_pengguna' AND published AND (faculty_id = $1 OR faculty_id IS NULL) ORDER BY year DESC NULLS LAST`, [fid]),
    many(`SELECT * FROM testimonials WHERE kind = 'pengguna' AND published AND consent_given ORDER BY sort LIMIT 3`),
    many(`SELECT COALESCE(c.name, pr.company_name) AS org, count(*)::int AS n FROM placement_records pr LEFT JOIN companies c ON c.id = pr.company_id WHERE pr.verified AND pr.faculty_id = $1 AND COALESCE(c.name, pr.company_name) IS NOT NULL GROUP BY 1 ORDER BY n DESC LIMIT 8`, [fid]),
  ]);
  view(req, res, 'public/faculty-profile', { faculties, fid, stats, reports, testi, top });
}));
router.get('/publikasi-dan-iku/repositori-bukti-penyaluran', h(async (req, res) => {
  const rows = await many(`SELECT d.*, c.name AS company_name FROM evidence_documents d LEFT JOIN companies c ON c.id = d.company_id WHERE d.is_public ORDER BY d.doc_date DESC NULLS LAST, d.id DESC`);
  view(req, res, 'public/evidence', { rows });
}));
router.get('/publikasi-dan-iku/infografis-tren-pasar-kerja', h(async (req, res) => {
  const [sectors, skills, types, cities, kinds, byYear] = await Promise.all([
    many(`SELECT c.sector AS label, count(*)::int AS n FROM vacancies v JOIN companies c ON c.id = v.company_id WHERE ${VAC_OPEN} AND c.sector IS NOT NULL GROUP BY c.sector ORDER BY n DESC LIMIT 8`),
    many(`SELECT trim(s) AS label, count(*)::int AS n FROM vacancies v JOIN companies c ON c.id = v.company_id, unnest(string_to_array(v.skills, ',')) s WHERE v.status = 'published' AND c.status = 'verified' AND trim(s) <> '' GROUP BY trim(s) ORDER BY n DESC LIMIT 10`),
    many(`SELECT v.employment_type AS label, count(*)::int AS n FROM vacancies v JOIN companies c ON c.id = v.company_id WHERE ${VAC_OPEN} GROUP BY v.employment_type ORDER BY n DESC`),
    many(`SELECT v.city AS label, count(*)::int AS n FROM vacancies v JOIN companies c ON c.id = v.company_id WHERE ${VAC_OPEN} AND v.city IS NOT NULL GROUP BY v.city ORDER BY n DESC LIMIT 6`),
    many(`SELECT kind AS label, count(*)::int AS n FROM placement_records WHERE verified GROUP BY kind ORDER BY n DESC`),
    many(`SELECT placement_year AS label, count(*)::int AS n FROM placement_records WHERE verified GROUP BY placement_year ORDER BY placement_year`),
  ]);
  const imgs = await many(`SELECT * FROM publications WHERE kind = 'infografis' AND published ORDER BY year DESC NULLS LAST, id DESC`);
  view(req, res, 'public/trends', { sectors, skills, types, cities, kinds, byYear, imgs });
}));

// ------------------------------------------------------------------ BANTUAN & FAQ
router.get('/bantuan-dan-faq/faq-mahasiswa-dan-alumni', h(async (req, res) => {
  const rows = await many(`SELECT * FROM faqs WHERE published AND audience = 'mahasiswa' ORDER BY sort, id`);
  view(req, res, 'public/faq', { rows, audience: 'mahasiswa' });
}));
router.get('/bantuan-dan-faq/faq-mitra-dudi', h(async (req, res) => {
  const rows = await many(`SELECT * FROM faqs WHERE published AND audience = 'mitra' ORDER BY sort, id`);
  view(req, res, 'public/faq', { rows, audience: 'mitra' });
}));
router.get('/bantuan-dan-faq/tiket-konsultasi-dan-kontak', h(async (req, res) => {
  const tiket = str(req.query.tiket, 20).toUpperCase();
  const found = tiket ? await one('SELECT ticket_code, subject, status, reply, created_at, updated_at FROM tickets WHERE ticket_code = $1', [tiket]) : null;
  view(req, res, 'public/ticket', { form: req.user ? { name: req.user.name, email: req.user.email, audience: req.user.role === 'mitra' ? 'mitra' : (req.user.is_alumni ? 'alumni' : 'mahasiswa') } : {}, errors: [], tiket, found });
}));
router.post('/bantuan-dan-faq/tiket-konsultasi-dan-kontak', formLimiter, h(async (req, res) => {
  const b = req.body;
  if (b.website) return res.redirect('/');
  const t = res.locals.t;
  const form = { name: str(b.name, 120), email: str(b.email, 254).toLowerCase(), audience: ['mahasiswa', 'alumni', 'mitra', 'lainnya'].includes(b.audience) ? b.audience : 'lainnya', category: str(b.category, 60), subject: str(b.subject, 160), message: str(b.message, 3000) };
  const errors = [];
  if (form.name.length < 3) errors.push(t('Nama wajib diisi.', 'Name is required.'));
  if (!isEmail(form.email)) errors.push(t('Email tidak valid.', 'Invalid email.'));
  if (form.subject.length < 5) errors.push(t('Subjek minimal 5 karakter.', 'Subject must be at least 5 characters.'));
  if (form.message.length < 15) errors.push(t('Pesan minimal 15 karakter.', 'Message must be at least 15 characters.'));
  if (errors.length) return view(req, res.status(422), 'public/ticket', { form, errors, tiket: '', found: null });
  let code;
  for (let k = 0; k < 5; k++) {
    code = util.randomCode(7, 'TKT');
    try {
      await query('INSERT INTO tickets (ticket_code, user_id, name, email, audience, category, subject, message) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)', [code, req.user ? req.user.id : null, form.name, form.email, form.audience, form.category || null, form.subject, form.message]);
      break;
    } catch (e) { if (e.code !== '23505') throw e; }
  }
  req.flash('success', `Tiket dibuat. Simpan kode untuk melacak: ${code}`);
  res.redirect(`${req.path}?tiket=${code}`);
}));

// ------------------------------------------------------------------ halaman CMS generik (profil, panduan, dll.)
const pageExtras = {
  'profil/tim-dan-konselor-karier': async () => ({ staff: await many(`SELECT * FROM staff WHERE published ORDER BY CASE kind WHEN 'pimpinan' THEN 0 WHEN 'staf' THEN 1 ELSE 2 END, sort, name`) }),
  'lowongan-dan-magang/panduan-melamar-dan-etika-rekrutmen': async () => ({ resources: await many(`SELECT * FROM resources WHERE published AND category ILIKE ANY(ARRAY['%CV%','%Surat%','%Etika%']) ORDER BY sort, id LIMIT 6`) }),
};
const pageHandler = h(async (req, res) => {
  const slug = req.path.replace(/^\//, '');
  const page = await one('SELECT * FROM pages WHERE slug = $1 AND published', [slug]);
  const extras = pageExtras[slug] ? await pageExtras[slug](req) : {};
  const hit = leaves.find((l) => l.path === req.path);
  const L = isEn(req);
  view(req, res, 'public/page', { page, extras, slug, title: page ? ((L && page.title_en) || page.title_id) : undefined, lead: page ? ((L && page.summary_en) || page.summary_id || (hit && hit.desc[L ? 1 : 0])) : undefined });
});
leaves.forEach((l) => router.get(l.path, pageHandler));

// ------------------------------------------------------------------ hub tiap bagian
sitemap.forEach((s) => {
  router.get(s.path, (req, res) => {
    const L = isEn(req);
    res.render('public/hub', { sec: s, title: s.title[L ? 1 : 0], lead: s.desc[L ? 1 : 0], crumbs: [crumbHome(L), { label: s.title[L ? 1 : 0] }] });
  });
});

module.exports = router;
