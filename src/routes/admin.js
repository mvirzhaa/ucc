const express = require('express');
const { many, one, query } = require('../db');
const util = require('../util');
const { createCrud } = require('../admin/crud');
const { resources, menu } = require('../admin/resources');
const { h, str, intOr } = require('./helpers');

const router = express.Router();
const BASE = '/dashboard/admin-dan-pimpinan';
router.use((req, res, next) => { res.locals.layout = 'layouts/dashboard'; res.locals.nav = 'admin'; res.locals.adminMenu = menu; res.locals.adminBase = BASE; next(); });
const audit = (req, action, entity, id, detail) => query('INSERT INTO audit_log (user_id, action, entity, entity_id, detail) VALUES ($1,$2,$3,$4,$5)', [req.user.id, action, entity, id ? String(id) : null, detail || null]);
const adminOnly = (req, res, next) => (req.user.role === 'admin' ? next() : res.status(403).render('error', { layout: 'layouts/public', code: 403, message: 'Tindakan ini hanya untuk Admin UCC. Peran Pimpinan bersifat baca-saja.' }));

// ------------------------------------------------------------------ IKU (dipakai ringkasan, dashboard IKU & ekspor)
const PRODUCTIVE = `('kerja','wirausaha','studi_lanjut')`;
async function ikuData(year, facultyId) {
  const fw = facultyId ? ' AND p.faculty_id = ' + Number(facultyId) : '';
  const rows = await many(`SELECT p.id, p.name, p.level, f.code, f.id AS fid,
      COALESCE((SELECT sum(g.graduates) FROM graduate_counts g WHERE g.prodi_id = p.id AND g.grad_year = $1), 0)::int AS graduates,
      (SELECT count(*) FROM placement_records r WHERE r.prodi_id = p.id AND r.grad_year = $1 AND r.verified AND r.kind IN ${PRODUCTIVE})::int AS verified,
      (SELECT count(*) FROM placement_records r WHERE r.prodi_id = p.id AND r.grad_year = $1 AND NOT r.verified AND r.kind IN ${PRODUCTIVE})::int AS unverified,
      (SELECT count(*) FROM placement_records r WHERE r.prodi_id = p.id AND r.grad_year = $1 AND r.verified AND r.kind = 'kerja')::int AS kerja,
      (SELECT count(*) FROM placement_records r WHERE r.prodi_id = p.id AND r.grad_year = $1 AND r.verified AND r.kind = 'wirausaha')::int AS wirausaha,
      (SELECT count(*) FROM placement_records r WHERE r.prodi_id = p.id AND r.grad_year = $1 AND r.verified AND r.kind = 'studi_lanjut')::int AS studi,
      (SELECT count(*) FROM tracer_responses t WHERE t.prodi_id = p.id AND t.grad_year = $1)::int AS tracer
    FROM prodi p JOIN faculties f ON f.id = p.faculty_id WHERE true ${fw} ORDER BY f.id, p.name`, [year]);
  rows.forEach((r) => { r.pct = r.graduates ? Math.round((r.verified / r.graduates) * 1000) / 10 : null; r.tracerPct = r.graduates ? Math.round((r.tracer / r.graduates) * 1000) / 10 : null; });
  const tot = rows.reduce((a, r) => ({ graduates: a.graduates + r.graduates, verified: a.verified + r.verified, unverified: a.unverified + r.unverified, tracer: a.tracer + r.tracer }), { graduates: 0, verified: 0, unverified: 0, tracer: 0 });
  tot.pct = tot.graduates ? Math.round((tot.verified / tot.graduates) * 1000) / 10 : null;
  tot.tracerPct = tot.graduates ? Math.round((tot.tracer / tot.graduates) * 1000) / 10 : null;
  return { rows, tot };
}

// ------------------------------------------------------------------ ringkasan
router.get('/', h(async (req, res) => {
  const year = new Date().getFullYear();
  const kpi = await one(`SELECT
      (SELECT count(*) FROM companies WHERE status = 'pending')::int AS pending_companies,
      (SELECT count(*) FROM companies WHERE status = 'verified')::int AS partners,
      (SELECT count(*) FROM vacancies WHERE status = 'pending')::int AS pending_vacancies,
      (SELECT count(*) FROM vacancies WHERE status = 'published' AND (deadline IS NULL OR deadline >= CURRENT_DATE))::int AS live_vacancies,
      (SELECT count(*) FROM vacancy_reports WHERE status = 'baru')::int AS new_reports,
      (SELECT count(*) FROM tickets WHERE status = 'baru')::int AS new_tickets,
      (SELECT count(*) FROM talent_requests WHERE status = 'baru')::int AS new_talent,
      (SELECT count(*) FROM hiring_requests WHERE status = 'diajukan')::int AS new_hiring,
      (SELECT count(*) FROM applications WHERE created_at > now() - interval '30 days')::int AS apps_30d,
      (SELECT count(*) FROM users WHERE role = 'mahasiswa')::int AS users`);
  const iku = await ikuData(year - 1, null);
  const monthly = await many(`SELECT to_char(m, 'Mon YY') AS label, (SELECT count(*) FROM applications a WHERE date_trunc('month', a.created_at) = m)::int AS n
      FROM generate_series(date_trunc('month', now()) - interval '5 months', date_trunc('month', now()), interval '1 month') m ORDER BY m`);
  const [companies, reports, upcoming] = await Promise.all([
    many(`SELECT id, name, sector, created_at FROM companies WHERE status = 'pending' ORDER BY created_at LIMIT 5`),
    many(`SELECT id, ticket_code, reason, company_name, created_at FROM vacancy_reports WHERE status = 'baru' ORDER BY created_at LIMIT 5`),
    many(`SELECT e.id, e.title_id, e.start_at, e.quota, (SELECT count(*) FROM event_registrations r WHERE r.event_id = e.id AND r.status <> 'batal')::int AS registered FROM events e WHERE e.published AND e.start_at >= now() ORDER BY e.start_at LIMIT 4`),
  ]);
  res.render('dashboard/admin-home', { title: user(req).role === 'admin' ? 'Dashboard Admin UCC' : 'Dashboard Pimpinan UCC', kpi, iku, ikuYear: year - 1, monthly, companies, reports, upcoming });
}));
function user(req) { return req.user; }

// ------------------------------------------------------------------ kurasi & verifikasi DUDI
router.get('/kurasi-dan-verifikasi-dudi', h(async (req, res) => {
  const [companies, vacancies, reports, recentDone] = await Promise.all([
    many(`SELECT c.*, (SELECT count(*) FROM users u WHERE u.company_id = c.id)::int AS accounts FROM companies c WHERE c.status = 'pending' ORDER BY c.created_at`),
    many(`SELECT v.id, v.title, v.category, v.employment_type, v.city, v.deadline, v.description_id, v.requirements_id, v.skills, v.salary_min, v.salary_max, v.created_at, c.name AS company_name, c.status AS company_status, c.trusted FROM vacancies v JOIN companies c ON c.id = v.company_id WHERE v.status = 'pending' ORDER BY v.created_at`),
    many(`SELECT r.*, v.title AS vacancy_title FROM vacancy_reports r LEFT JOIN vacancies v ON v.id = r.vacancy_id WHERE r.status IN ('baru','ditinjau') ORDER BY r.created_at`),
    many(`SELECT id, name, status, verified_at, trusted FROM companies WHERE status <> 'pending' ORDER BY COALESCE(verified_at, updated_at) DESC LIMIT 10`),
  ]);
  res.render('dashboard/admin-curation', { title: 'Kurasi & Verifikasi DUDI', companies, vacancies, reports, recentDone, canAct: req.user.role === 'admin' });
}));

router.post('/kurasi-dan-verifikasi-dudi/perusahaan/:id/:aksi', adminOnly, h(async (req, res, next) => {
  const id = intOr(req.params.id, 0); const aksi = req.params.aksi;
  const note = str(req.body.note, 500) || null;
  const map = { verifikasi: 'verified', tolak: 'rejected', tangguhkan: 'suspended' };
  const co = await one('SELECT id, name, status FROM companies WHERE id = $1', [id]);
  if (!co) return next();
  if (aksi === 'tepercaya' || aksi === 'cabut-tepercaya') {
    if (co.status !== 'verified') { req.flash('error', 'Hanya perusahaan terverifikasi yang dapat ditandai tepercaya.'); return res.redirect(BASE + '/kurasi-dan-verifikasi-dudi'); }
    await query('UPDATE companies SET trusted = $1, updated_at = now() WHERE id = $2', [aksi === 'tepercaya', id]);
    await audit(req, aksi, 'companies', id, co.name);
  } else if (map[aksi]) {
    if (aksi === 'tolak' && !note) { req.flash('error', 'Isi alasan penolakan agar mitra tahu apa yang perlu diperbaiki.'); return res.redirect(BASE + '/kurasi-dan-verifikasi-dudi'); }
    await query(`UPDATE companies SET status = $1, verification_note = $2, verified_at = CASE WHEN $1 = 'verified' THEN now() ELSE verified_at END, verified_by = CASE WHEN $1 = 'verified' THEN $3::int ELSE verified_by END, updated_at = now() WHERE id = $4`, [map[aksi], note, req.user.id, id]);
    if (aksi === 'tangguhkan') await query(`UPDATE vacancies SET status = 'closed', review_note = 'Perusahaan ditangguhkan.', updated_at = now() WHERE company_id = $1 AND status IN ('published','pending')`, [id]);
    await audit(req, aksi, 'companies', id, co.name);
  } else return next();
  req.flash('success', 'Status perusahaan diperbarui.');
  res.redirect(BASE + '/kurasi-dan-verifikasi-dudi');
}));

router.post('/kurasi-dan-verifikasi-dudi/lowongan/:id/:aksi', adminOnly, h(async (req, res, next) => {
  const id = intOr(req.params.id, 0); const aksi = req.params.aksi; const note = str(req.body.note, 500) || null;
  const v = await one(`SELECT v.id, v.title, c.status AS cstatus FROM vacancies v JOIN companies c ON c.id = v.company_id WHERE v.id = $1`, [id]);
  if (!v) return next();
  if (aksi === 'tayang') {
    if (v.cstatus !== 'verified') { req.flash('error', 'Verifikasi perusahaannya terlebih dahulu.'); return res.redirect(BASE + '/kurasi-dan-verifikasi-dudi'); }
    await query(`UPDATE vacancies SET status = 'published', published_at = COALESCE(published_at, now()), review_note = $1, updated_at = now() WHERE id = $2`, [note, id]);
  } else if (aksi === 'tolak') {
    if (!note) { req.flash('error', 'Isi catatan penolakan agar mitra dapat memperbaiki lowongan.'); return res.redirect(BASE + '/kurasi-dan-verifikasi-dudi'); }
    await query(`UPDATE vacancies SET status = 'rejected', review_note = $1, updated_at = now() WHERE id = $2`, [note, id]);
  } else return next();
  await audit(req, 'vacancy_' + aksi, 'vacancies', id, v.title);
  req.flash('success', 'Lowongan diperbarui.');
  res.redirect(BASE + '/kurasi-dan-verifikasi-dudi');
}));

// ------------------------------------------------------------------ dashboard penyaluran & IKU
router.get('/dashboard-penyaluran-dan-iku', h(async (req, res) => {
  const year = intOr(req.query.tahun) || new Date().getFullYear() - 1;
  const fid = intOr(req.query.fakultas);
  const { rows, tot } = await ikuData(year, fid);
  const [faculties, kinds, trend, employers, years] = await Promise.all([
    many('SELECT id, name_id, code FROM faculties ORDER BY id'),
    many(`SELECT r.kind AS label, count(*)::int AS n FROM placement_records r WHERE r.grad_year = $1 AND r.verified ${fid ? 'AND r.faculty_id = ' + Number(fid) : ''} GROUP BY r.kind ORDER BY n DESC`, [year]),
    many(`SELECT g.grad_year AS label, COALESCE(sum(g.graduates), 0)::int AS graduates,
            (SELECT count(*) FROM placement_records r WHERE r.grad_year = g.grad_year AND r.verified AND r.kind IN ${PRODUCTIVE} ${fid ? 'AND r.faculty_id = ' + Number(fid) : ''})::int AS verified
          FROM graduate_counts g JOIN prodi p ON p.id = g.prodi_id ${fid ? 'WHERE p.faculty_id = ' + Number(fid) : ''} GROUP BY g.grad_year ORDER BY g.grad_year DESC LIMIT 5`),
    many(`SELECT COALESCE(c.name, r.company_name) AS label, count(*)::int AS n FROM placement_records r LEFT JOIN companies c ON c.id = r.company_id WHERE r.verified AND r.grad_year = $1 AND COALESCE(c.name, r.company_name) IS NOT NULL ${fid ? 'AND r.faculty_id = ' + Number(fid) : ''} GROUP BY 1 ORDER BY n DESC LIMIT 8`, [year]),
    many('SELECT DISTINCT grad_year FROM graduate_counts ORDER BY grad_year DESC'),
  ]);
  res.render('dashboard/admin-iku', { title: 'Dashboard Penyaluran & IKU', year, fid, rows, tot, faculties, kinds, trend: trend.reverse(), employers, years: years.map((y) => y.grad_year) });
}));

// ------------------------------------------------------------------ ekspor laporan akreditasi
const EXPORTS = {
  'penyaluran': { label: 'Data penyaluran lulusan', run: async (y) => (await many(`SELECT r.person_name, p.name AS prodi, f.code AS fakultas, r.grad_year, r.placement_year, r.kind, COALESCE(c.name, r.company_name) AS instansi, r.position, r.source, r.verified FROM placement_records r LEFT JOIN prodi p ON p.id = r.prodi_id LEFT JOIN faculties f ON f.id = r.faculty_id LEFT JOIN companies c ON c.id = r.company_id WHERE r.grad_year = $1 OR r.placement_year = $1 ORDER BY f.code, p.name, r.person_name`, [y]))
      .map((r) => ({ Nama: util.anonymize(r.person_name), Prodi: r.prodi, Fakultas: r.fakultas, 'Tahun lulus': r.grad_year, 'Tahun penyaluran': r.placement_year, Jenis: r.kind, Instansi: r.instansi, Posisi: r.position, Sumber: r.source, Terverifikasi: r.verified ? 'ya' : 'belum' })) },
  'iku-prodi': { label: 'Rekap IKU per program studi', run: async (y) => (await ikuData(y, null)).rows.map((r) => ({ Fakultas: r.code, Prodi: `${r.level} ${r.name}`, Lulusan: r.graduates, 'Bekerja (terverifikasi)': r.kerja, 'Wirausaha (terverifikasi)': r.wirausaha, 'Studi lanjut (terverifikasi)': r.studi, 'Total terverifikasi': r.verified, 'Belum terverifikasi': r.unverified, 'Persentase (%)': r.pct, 'Responden tracer': r.tracer, 'Respons tracer (%)': r.tracerPct })) },
  'tracer': { label: 'Rekap jawaban tracer study (tanpa identitas)', run: async (y) => (await many(`SELECT p.name AS prodi, t.grad_year, t.work_status, t.months_to_job, t.sector, t.city, t.salary_range, t.field_relevance, t.level_match, t.satisfaction FROM tracer_responses t LEFT JOIN prodi p ON p.id = t.prodi_id WHERE t.survey_year = $1 OR t.grad_year = $1 ORDER BY p.name`, [y]))
      .map((r) => ({ Prodi: r.prodi, 'Tahun lulus': r.grad_year, Status: r.work_status, 'Masa tunggu (bln)': r.months_to_job, Sektor: r.sector, Kota: r.city, 'Rentang gaji (juta)': r.salary_range, 'Kesesuaian bidang (1-5)': r.field_relevance, 'Kesesuaian jenjang': r.level_match, 'Kepuasan (1-5)': r.satisfaction })) },
  'mitra': { label: 'Daftar mitra DUDI & rekam jejak rekrutmen', run: async () => (await many(`SELECT c.name, c.sector, c.size, c.city, c.status, c.trusted, COALESCE((SELECT sum(hired) FROM company_hiring_history h WHERE h.company_id = c.id), 0)::int AS hired, COALESCE((SELECT sum(interns) FROM company_hiring_history h WHERE h.company_id = c.id), 0)::int AS interns, (SELECT count(*) FROM vacancies v WHERE v.company_id = c.id)::int AS vacancies FROM companies c ORDER BY c.name`))
      .map((r) => ({ Perusahaan: r.name, Sektor: r.sector, Skala: r.size, Kota: r.city, Verifikasi: r.status, Tepercaya: r.trusted ? 'ya' : '', 'Lulusan direkrut': r.hired, Pemagang: r.interns, 'Jumlah lowongan': r.vacancies })) },
  'magang': { label: 'Data magang lokal', run: async (y) => (await many(`SELECT u.name, p.name AS prodi, COALESCE(c.name, i.company_name) AS org, i.scheme, i.start_date, i.end_date, i.status FROM internships i JOIN users u ON u.id = i.user_id LEFT JOIN prodi p ON p.id = u.prodi_id LEFT JOIN companies c ON c.id = i.company_id WHERE EXTRACT(YEAR FROM COALESCE(i.start_date, i.created_at)) = $1 ORDER BY i.start_date`, [y]))
      .map((r) => ({ Nama: util.anonymize(r.name), Prodi: r.prodi, Instansi: r.org, Skema: r.scheme, Mulai: r.start_date, Selesai: r.end_date, Status: r.status })) },
};
router.get('/ekspor-laporan-akreditasi', h(async (req, res) => {
  const year = intOr(req.query.tahun) || new Date().getFullYear() - 1;
  const years = (await many('SELECT DISTINCT grad_year FROM graduate_counts ORDER BY grad_year DESC')).map((y) => y.grad_year);
  const { tot } = await ikuData(year, null);
  res.render('dashboard/admin-export', { title: 'Ekspor Laporan Akreditasi', year, years, exports: Object.entries(EXPORTS).map(([k, v]) => ({ key: k, label: v.label })), tot });
}));
router.get('/ekspor-laporan-akreditasi/:kind.csv', h(async (req, res, next) => {
  const ex = EXPORTS[req.params.kind];
  if (!ex) return next();
  const year = intOr(req.query.tahun) || new Date().getFullYear() - 1;
  const rows = await ex.run(year);
  await audit(req, 'export', 'laporan_akreditasi', req.params.kind, `tahun ${year}, ${rows.length} baris`);
  res.type('text/csv; charset=utf-8').set('Content-Disposition', `attachment; filename="${req.params.kind}-${year}.csv"`).send(util.toCsv(rows, rows[0] ? Object.keys(rows[0]) : ['Data']));
}));
router.get('/ekspor-laporan-akreditasi/ringkasan/cetak', h(async (req, res) => {
  const year = intOr(req.query.tahun) || new Date().getFullYear() - 1;
  const { rows, tot } = await ikuData(year, null);
  const partners = await one(`SELECT count(*)::int AS n FROM companies WHERE status = 'verified'`);
  await audit(req, 'export', 'laporan_akreditasi', 'ringkasan', `tahun ${year}`);
  res.render('dashboard/admin-print', { layout: false, title: `Ringkasan Penyaluran Lulusan ${year}`, year, rows, tot, partners: partners.n, today: new Date() });
}));

// ------------------------------------------------------------------ khusus admin: CMS konten & audit
router.get('/audit', adminOnly, h(async (req, res) => {
  const rows = await many(`SELECT a.*, u.name AS user_name FROM audit_log a LEFT JOIN users u ON u.id = a.user_id ORDER BY a.id DESC LIMIT 300`);
  res.render('dashboard/admin-audit', { title: 'Jejak Audit', rows });
}));
router.use('/konten', adminOnly, createCrud({ resources, base: BASE + '/konten', nav: 'admin', canExport: true }));

module.exports = router;
