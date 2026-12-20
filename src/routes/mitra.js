const express = require('express');
const { many, one, query } = require('../db');
const util = require('../util');
const { createCrud } = require('../admin/crud');
const { resources } = require('../admin/resources');
const { h, intOr, str } = require('./helpers');

const router = express.Router();
const BASE = '/dashboard/mitra-dudi';
router.use((req, res, next) => { res.locals.layout = 'layouts/dashboard'; res.locals.nav = 'mitra'; next(); });

// ------------------------------------------------------------------ ringkasan
router.get('/', h(async (req, res) => {
  const cid = req.user.company_id;
  const company = cid ? await one('SELECT * FROM companies WHERE id = $1', [cid]) : null;
  if (!company) return res.render('dashboard/mitra-home', { title: 'Dashboard Mitra DUDI', company: null });
  const [kpi, recent, hiring] = await Promise.all([
    one(`SELECT (SELECT count(*) FROM vacancies WHERE company_id = $1 AND status = 'published')::int AS live,
                (SELECT count(*) FROM vacancies WHERE company_id = $1 AND status = 'pending')::int AS pending,
                (SELECT count(*) FROM applications a JOIN vacancies v ON v.id = a.vacancy_id WHERE v.company_id = $1)::int AS applicants,
                (SELECT count(*) FROM applications a JOIN vacancies v ON v.id = a.vacancy_id WHERE v.company_id = $1 AND a.status = 'dikirim')::int AS fresh,
                (SELECT count(*) FROM applications a JOIN vacancies v ON v.id = a.vacancy_id WHERE v.company_id = $1 AND a.status = 'diterima')::int AS hired`, [cid]),
    many(`SELECT a.id, a.status, a.created_at, u.name, v.title FROM applications a JOIN vacancies v ON v.id = a.vacancy_id JOIN users u ON u.id = a.user_id WHERE v.company_id = $1 ORDER BY a.created_at DESC LIMIT 6`, [cid]),
    many(`SELECT * FROM hiring_requests WHERE company_id = $1 ORDER BY created_at DESC LIMIT 3`, [cid]),
  ]);
  res.render('dashboard/mitra-home', { title: 'Dashboard Mitra DUDI', company, kpi, recent, hiring });
}));

// ------------------------------------------------------------------ pasang lowongan (CRUD terbatas pada perusahaan sendiri)
const V = resources.vacancies;
const mitraVacancy = {
  ...V,
  group: undefined,
  from: 'vacancies t JOIN companies c ON c.id = t.company_id',
  select: `t.*, c.name AS company_name, (SELECT count(*) FROM applications a WHERE a.vacancy_id = t.id)::int AS applicants`,
  filters: [{ name: 'status', label: 'Status', options: [['draft', 'Draf'], ['pending', 'Menunggu kurasi'], ['published', 'Tayang'], ['closed', 'Ditutup'], ['rejected', 'Ditolak']] }],
  list: V.list.filter((c) => c.key !== 'company_name').concat([{ key: 'review_note', label: 'Catatan kurasi', type: 'trunc' }]),
  fields: V.fields.filter((f) => !['company_id', 'review_note'].includes(f.name)).map((f) => (f.name === 'status'
    ? { ...f, label: 'Status', options: [['draft', 'Draf (belum diajukan)'], ['pending', 'Ajukan / tayangkan'], ['published', 'Tayang (ajukan ulang bila diubah)'], ['closed', 'Tutup lowongan'], ['rejected', 'Ditolak (ubah lalu ajukan ulang)']], default: 'pending',
      help: 'Mitra tepercaya langsung tayang; mitra lain melewati kurasi UCC terlebih dahulu.' } : f)),
  before: async (v, c) => {
    const co = await one('SELECT status, trusted FROM companies WHERE id = $1', [c.req.user.company_id]);
    if (!co) { c.errors.push('Akun Anda belum dikaitkan dengan perusahaan.'); return; }
    if (c.isCreate) { v.company_id = c.req.user.company_id; v.created_by = c.req.user.id; }
    v.updated_at = new Date();
    if (v.salary_min && v.salary_max && v.salary_min > v.salary_max) c.errors.push('Gaji minimum tidak boleh melebihi maksimum.');
    if (v.status === 'pending' || v.status === 'published') {
      if (co.status !== 'verified') { c.errors.push('Lowongan baru dapat diajukan setelah perusahaan Anda terverifikasi. Simpan sebagai draf terlebih dahulu.'); return; }
      v.status = co.trusted ? 'published' : 'pending';
      if (co.trusted && !(c.existing && c.existing.published_at)) v.published_at = new Date();
      v.review_note = null;
    } else if (v.status === 'rejected') v.status = 'draft';
  },
};
router.use('/pasang-lowongan-dan-magang', (req, res, next) => (req.user.company_id ? next() : res.status(403).render('error', { layout: 'layouts/public', code: 403, message: 'Akun Anda belum dikaitkan dengan perusahaan.' })),
  createCrud({
    resources: { vacancies: mitraVacancy }, single: 'vacancies', base: BASE + '/pasang-lowongan-dan-magang', nav: 'mitra', canExport: false,
    scope: (r, req, n) => ({ sql: `t.company_id = $${n + 1}`, params: [req.user.company_id] }),
  }));

// ------------------------------------------------------------------ pelamar & ATS ringkas
const STATUSES = ['dikirim', 'ditinjau', 'shortlist', 'wawancara', 'diterima', 'ditolak'];
router.get('/manajemen-pelamar-dan-ats-ringkas', h(async (req, res) => {
  const cid = req.user.company_id || 0;
  const vac = intOr(req.query.lowongan); const st = STATUSES.includes(req.query.status) ? req.query.status : '';
  const params = [cid]; let where = 'v.company_id = $1';
  if (vac) { params.push(vac); where += ` AND a.vacancy_id = $${params.length}`; }
  if (st) { params.push(st); where += ` AND a.status = $${params.length}`; }
  const rows = await many(`SELECT a.*, v.title, u.name, u.email, u.phone, u.grad_year, u.is_alumni, p.name AS prodi_name, cv.headline, cv.skills, cv.portfolio_url, cv.summary
      FROM applications a JOIN vacancies v ON v.id = a.vacancy_id JOIN users u ON u.id = a.user_id LEFT JOIN prodi p ON p.id = u.prodi_id LEFT JOIN cv_profiles cv ON cv.user_id = u.id
     WHERE ${where} AND a.status <> 'ditarik' ORDER BY a.created_at DESC LIMIT 200`, params);
  const counts = await many(`SELECT a.status, count(*)::int AS n FROM applications a JOIN vacancies v ON v.id = a.vacancy_id WHERE v.company_id = $1 GROUP BY a.status`, [cid]);
  const vacancies = await many('SELECT id, title FROM vacancies WHERE company_id = $1 ORDER BY id DESC', [cid]);
  res.render('dashboard/mitra-applicants', { title: 'Pelamar & ATS Ringkas', rows, counts: Object.fromEntries(counts.map((c) => [c.status, c.n])), vacancies, flt: { vac, st }, STATUSES });
}));

router.post('/manajemen-pelamar-dan-ats-ringkas/:id', h(async (req, res, next) => {
  const id = intOr(req.params.id, 0);
  const a = await one(`SELECT a.id, a.status, a.company_note, a.feedback FROM applications a JOIN vacancies v ON v.id = a.vacancy_id WHERE a.id = $1 AND v.company_id = $2`, [id, req.user.company_id || 0]);
  if (!a) return next();
  const b = req.body;
  const status = STATUSES.includes(b.status) ? b.status : a.status;
  const at = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(b.interview_at || '') ? b.interview_at : null;
  if (status === 'wawancara' && !at) { req.flash('error', 'Isi tanggal & jam wawancara untuk status Wawancara.'); return res.redirect(BASE + '/manajemen-pelamar-dan-ats-ringkas'); }
  await query(`UPDATE applications SET status = $1, company_note = $2, feedback = $3, interview_at = $4, interview_mode = $5, interview_location = $6, updated_at = now() WHERE id = $7`,
    [status, b.company_note === undefined ? a.company_note : (str(b.company_note, 1500) || null), b.feedback === undefined ? a.feedback : (str(b.feedback, 1500) || null), at, at ? (['offline', 'online'].includes(b.interview_mode) ? b.interview_mode : 'online') : null, at ? (str(b.interview_location, 200) || null) : null, id]);
  if (status === 'diterima') {
    const ap = await one(`SELECT a.user_id, v.company_id, v.category, v.id AS vid, v.title, u.prodi_id, u.faculty_id, u.grad_year, u.name FROM applications a JOIN vacancies v ON v.id = a.vacancy_id JOIN users u ON u.id = a.user_id WHERE a.id = $1`, [id]);
    // catat penyaluran (belum terverifikasi: menunggu bukti & verifikasi admin)
    const exists = await one(`SELECT 1 FROM placement_records WHERE user_id = $1 AND company_id = $2 AND position = $3 AND source = 'platform'`, [ap.user_id, ap.company_id, ap.title]);
    if (!exists) await query(`INSERT INTO placement_records (user_id, person_name, prodi_id, faculty_id, grad_year, placement_year, kind, company_id, position, source, verified) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'platform',false)`,
      [ap.user_id, ap.name, ap.prodi_id, ap.faculty_id, ap.grad_year, new Date().getFullYear(), ap.category === 'lowongan' ? 'kerja' : 'magang', ap.company_id, ap.title]);
  }
  req.flash('success', 'Status pelamar diperbarui.');
  res.redirect(BASE + '/manajemen-pelamar-dan-ats-ringkas' + (req.body.back ? '?' + String(req.body.back).replace(/[^a-z0-9=&_]/gi, '') : ''));
}));

router.get('/manajemen-pelamar-dan-ats-ringkas/ekspor.csv', h(async (req, res) => {
  const rows = (await many(`SELECT v.title, u.name, p.name AS prodi, u.grad_year, a.status, a.created_at,
        CASE WHEN a.status IN ('shortlist','wawancara','diterima') THEN u.email END AS email, CASE WHEN a.status IN ('shortlist','wawancara','diterima') THEN u.phone END AS phone
      FROM applications a JOIN vacancies v ON v.id = a.vacancy_id JOIN users u ON u.id = a.user_id LEFT JOIN prodi p ON p.id = u.prodi_id WHERE v.company_id = $1 AND a.status <> 'ditarik' ORDER BY a.created_at DESC`, [req.user.company_id || 0]))
    .map((r) => ({ Posisi: r.title, Nama: r.name, Prodi: r.prodi, 'Tahun lulus': r.grad_year, Status: r.status, Email: r.email, Telepon: r.phone, 'Tanggal lamar': util.fmtDate(r.created_at) }));
  res.type('text/csv; charset=utf-8').set('Content-Disposition', 'attachment; filename="pelamar.csv"').send(util.toCsv(rows, ['Posisi', 'Nama', 'Prodi', 'Tahun lulus', 'Status', 'Email', 'Telepon', 'Tanggal lamar']));
}));

// ------------------------------------------------------------------ campus hiring
router.get('/penjadwalan-campus-hiring', h(async (req, res) => {
  const cid = req.user.company_id || 0;
  const [requests, packages, events] = await Promise.all([
    many(`SELECT r.*, p.name_id AS package_name, e.title_id AS event_title, e.slug AS event_slug, e.start_at FROM hiring_requests r LEFT JOIN recruitment_packages p ON p.id = r.package_id LEFT JOIN events e ON e.id = r.event_id WHERE r.company_id = $1 ORDER BY r.created_at DESC`, [cid]),
    many('SELECT id, name_id, kind, price_text FROM recruitment_packages WHERE published ORDER BY sort, id'),
    many(`SELECT * FROM events WHERE company_id = $1 AND published ORDER BY start_at DESC LIMIT 10`, [cid]),
  ]);
  const prodi = await many('SELECT p.name, p.level, f.code FROM prodi p JOIN faculties f ON f.id = p.faculty_id ORDER BY f.id, p.name');
  res.render('dashboard/mitra-hiring', { title: 'Penjadwalan Campus Hiring', requests, packages, events, prodi, errors: [], form: {} });
}));
router.post('/penjadwalan-campus-hiring', h(async (req, res) => {
  const b = req.body; const cid = req.user.company_id;
  const co = cid ? await one('SELECT status FROM companies WHERE id = $1', [cid]) : null;
  const kinds = ['campus_hiring', 'job_talk', 'booth', 'walk_in'];
  const form = { kind: kinds.includes(b.kind) ? b.kind : 'campus_hiring', package_id: intOr(b.package_id), preferred_date: /^\d{4}-\d{2}-\d{2}$/.test(b.preferred_date || '') ? b.preferred_date : '', target_prodi: str(b.target_prodi, 300), expected_participants: intOr(b.expected_participants), details: str(b.details, 2000) };
  const errors = [];
  if (!co || co.status !== 'verified') errors.push('Pengajuan campus hiring tersedia setelah perusahaan Anda terverifikasi.');
  if (!form.preferred_date) errors.push('Pilih tanggal yang diinginkan.');
  else if (form.preferred_date < new Date().toISOString().slice(0, 10)) errors.push('Tanggal yang diinginkan tidak boleh di masa lalu.');
  if (form.expected_participants !== null && (form.expected_participants < 1 || form.expected_participants > 5000)) errors.push('Perkiraan peserta tidak valid.');
  if (errors.length) {
    const [requests, packages, events, prodi] = await Promise.all([
      many(`SELECT r.*, p.name_id AS package_name, e.title_id AS event_title, e.slug AS event_slug, e.start_at FROM hiring_requests r LEFT JOIN recruitment_packages p ON p.id = r.package_id LEFT JOIN events e ON e.id = r.event_id WHERE r.company_id = $1 ORDER BY r.created_at DESC`, [cid || 0]),
      many('SELECT id, name_id, kind, price_text FROM recruitment_packages WHERE published ORDER BY sort, id'), many(`SELECT * FROM events WHERE company_id = $1 AND published ORDER BY start_at DESC LIMIT 10`, [cid || 0]),
      many('SELECT p.name, p.level, f.code FROM prodi p JOIN faculties f ON f.id = p.faculty_id ORDER BY f.id, p.name'),
    ]);
    return res.status(422).render('dashboard/mitra-hiring', { title: 'Penjadwalan Campus Hiring', requests, packages, events, prodi, errors, form });
  }
  const pkg = form.package_id ? await one('SELECT id FROM recruitment_packages WHERE id = $1 AND published', [form.package_id]) : null;
  await query(`INSERT INTO hiring_requests (company_id, package_id, kind, preferred_date, target_prodi, expected_participants, details, created_by) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [cid, pkg ? pkg.id : null, form.kind, form.preferred_date, form.target_prodi || null, form.expected_participants, form.details || null, req.user.id]);
  req.flash('success', 'Pengajuan terkirim. UCC akan menanggapi dan menjadwalkan.');
  res.redirect(BASE + '/penjadwalan-campus-hiring');
}));

// ------------------------------------------------------------------ bukti kerja sama
router.get('/unduh-bukti-kerja-sama', h(async (req, res) => {
  const cid = req.user.company_id || 0;
  const [company, docs, history, stats] = await Promise.all([
    one('SELECT * FROM companies WHERE id = $1', [cid]),
    many('SELECT * FROM evidence_documents WHERE company_id = $1 ORDER BY doc_date DESC NULLS LAST, id DESC', [cid]),
    many('SELECT * FROM company_hiring_history WHERE company_id = $1 ORDER BY year DESC', [cid]),
    one(`SELECT (SELECT count(*) FROM placement_records WHERE company_id = $1 AND verified AND kind = 'kerja')::int AS hired,
                (SELECT count(*) FROM placement_records WHERE company_id = $1 AND verified AND kind = 'magang')::int AS interns,
                (SELECT count(*) FROM events WHERE company_id = $1 AND published)::int AS events`, [cid]),
  ]);
  res.render('dashboard/mitra-evidence', { title: 'Bukti Kerja Sama', company, docs, history, stats });
}));
router.get('/unduh-bukti-kerja-sama/rekap.csv', h(async (req, res) => {
  const rows = (await many(`SELECT person_name, kind, position, placement_year, verified FROM placement_records WHERE company_id = $1 ORDER BY placement_year DESC, id DESC`, [req.user.company_id || 0]))
    .map((r) => ({ Nama: util.anonymize(r.person_name), Jenis: r.kind, Posisi: r.position, Tahun: r.placement_year, Terverifikasi: r.verified ? 'ya' : 'belum' }));
  res.type('text/csv; charset=utf-8').set('Content-Disposition', 'attachment; filename="rekap-kerja-sama.csv"').send(util.toCsv(rows, ['Nama', 'Jenis', 'Posisi', 'Tahun', 'Terverifikasi']));
}));

module.exports = router;
