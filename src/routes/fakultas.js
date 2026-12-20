const express = require('express');
const { many, one, query } = require('../db');
const util = require('../util');
const { h, intOr, str } = require('./helpers');

const router = express.Router();
const BASE = '/dashboard/fakultas-dan-prodi';
router.use(h(async (req, res, next) => {
  res.locals.layout = 'layouts/dashboard'; res.locals.nav = 'fakultas';
  const u = req.user;
  // fakultas: terkunci ke fakultasnya. admin/pimpinan: bebas memilih (kosong = semua fakultas).
  const fixed = u.role === 'fakultas';
  req.fid = fixed ? (u.faculty_id || -1) : intOr(req.query.fakultas);
  req.canWrite = u.role === 'fakultas' || u.role === 'admin';
  res.locals.faculties = fixed ? [] : await many('SELECT id, name_id FROM faculties ORDER BY id');
  res.locals.fixed = fixed; res.locals.canWrite = req.canWrite;
  res.locals.fid = req.fid;
  res.locals.facultyInfo = req.fid && req.fid > 0 ? await one('SELECT name_id, name_en FROM faculties WHERE id = $1', [req.fid]) : null;
  res.locals.unscoped = fixed && !u.faculty_id;
  next();
}));

router.get('/', h(async (req, res) => {
  if (res.locals.unscoped) return res.render('dashboard/fakultas-home', { title: 'Dashboard Fakultas / Prodi', kpi: null, prodiRows: [] });
  const year = intOr(req.query.tahun) || new Date().getFullYear();
  // hitung terpisah agar parameter tidak tertukar
  const K = {};
  K.students = (await one(`SELECT count(*)::int AS n FROM users u WHERE u.role = 'mahasiswa' AND NOT u.is_alumni${req.fid ? ' AND u.faculty_id = $1' : ''}`, req.fid ? [req.fid] : [])).n;
  K.alumni = (await one(`SELECT count(*)::int AS n FROM users u WHERE u.role = 'mahasiswa' AND u.is_alumni${req.fid ? ' AND u.faculty_id = $1' : ''}`, req.fid ? [req.fid] : [])).n;
  K.interns = (await one(`SELECT count(*)::int AS n FROM internships i JOIN users u ON u.id = i.user_id WHERE i.status IN ('diterima','berjalan')${req.fid ? ' AND u.faculty_id = $1' : ''}`, req.fid ? [req.fid] : [])).n;
  K.placed = (await one(`SELECT count(*)::int AS n FROM placement_records pr WHERE pr.verified${req.fid ? ' AND pr.faculty_id = $1' : ''}`, req.fid ? [req.fid] : [])).n;
  const prodiRows = await many(`SELECT p.name, p.level, f.code,
      (SELECT count(*) FROM users u WHERE u.prodi_id = p.id AND u.role = 'mahasiswa')::int AS users,
      (SELECT count(*) FROM tracer_responses t WHERE t.prodi_id = p.id AND t.survey_year = ${year})::int AS responses,
      (SELECT COALESCE(sum(g.graduates), 0) FROM graduate_counts g WHERE g.prodi_id = p.id AND g.grad_year BETWEEN ${year - 3} AND ${year})::int AS graduates
    FROM prodi p JOIN faculties f ON f.id = p.faculty_id WHERE true ${req.fid ? 'AND p.faculty_id = $1' : ''} ORDER BY f.id, p.name`, req.fid ? [req.fid] : []);
  res.render('dashboard/fakultas-home', { title: 'Dashboard Fakultas / Prodi', kpi: K, prodiRows, year });
}));

// ------------------------------------------------------------------ monitoring magang
async function internRows(req) {
  const params = []; let where = 'true';
  if (req.fid) { params.push(req.fid); where += ` AND u.faculty_id = $${params.length}`; }
  const st = str(req.query.status, 20);
  if (['diterima', 'berjalan', 'selesai', 'berhenti'].includes(st)) { params.push(st); where += ` AND i.status = $${params.length}`; }
  const rows = await many(`SELECT i.*, u.name, u.nim, p.name AS prodi_name, COALESCE(c.name, i.company_name) AS org
      FROM internships i JOIN users u ON u.id = i.user_id LEFT JOIN prodi p ON p.id = u.prodi_id LEFT JOIN companies c ON c.id = i.company_id WHERE ${where} ORDER BY i.start_date DESC NULLS LAST, i.id DESC LIMIT 500`, params);
  return { rows, st };
}
router.get('/monitoring-magang-lokal', h(async (req, res) => {
  const { rows, st } = await internRows(req);
  const sum = { total: rows.length, berjalan: 0, selesai: 0, diterima: 0, berhenti: 0 };
  rows.forEach((r) => { sum[r.status] += 1; });
  const bySchemeMap = {}; rows.forEach((r) => { bySchemeMap[r.scheme] = (bySchemeMap[r.scheme] || 0) + 1; });
  res.render('dashboard/fakultas-interns', { title: 'Monitoring Magang Lokal', rows, st, sum, byScheme: bySchemeMap, query: req.query });
}));
router.get('/monitoring-magang-lokal/ekspor.csv', h(async (req, res) => {
  const { rows } = await internRows(req);
  const out = rows.map((r) => ({ Nama: r.name, NIM: r.nim, Prodi: r.prodi_name, Instansi: r.org, Skema: r.scheme, Mulai: r.start_date, Selesai: r.end_date, Status: r.status, 'Dosen pembimbing': r.campus_supervisor, 'Pembimbing lapangan': r.company_supervisor, Nilai: r.final_score }));
  res.type('text/csv; charset=utf-8').set('Content-Disposition', 'attachment; filename="monitoring-magang.csv"').send(util.toCsv(out, ['Nama', 'NIM', 'Prodi', 'Instansi', 'Skema', 'Mulai', 'Selesai', 'Status', 'Dosen pembimbing', 'Pembimbing lapangan', 'Nilai']));
}));

// ------------------------------------------------------------------ status responden tracer
async function tracerStatus(req) {
  const year = intOr(req.query.tahun) || new Date().getFullYear();
  const params = [year]; let w = '';
  if (req.fid) { params.push(req.fid); w = ' AND p.faculty_id = $2'; }
  const prodiRows = await many(`SELECT p.id, p.name, p.level, f.code,
      COALESCE((SELECT sum(g.graduates) FROM graduate_counts g WHERE g.prodi_id = p.id AND g.grad_year BETWEEN $1 - 3 AND $1), 0)::int AS graduates,
      (SELECT count(*) FROM tracer_responses t WHERE t.prodi_id = p.id AND t.survey_year = $1)::int AS responses,
      (SELECT count(*) FROM users u WHERE u.prodi_id = p.id AND u.is_alumni AND u.role = 'mahasiswa')::int AS alumni_accounts
    FROM prodi p JOIN faculties f ON f.id = p.faculty_id WHERE true ${w} ORDER BY f.id, p.name`, params);
  const pending = await many(`SELECT u.id, u.name, u.nim, u.email, u.grad_year, p.name AS prodi_name FROM users u LEFT JOIN prodi p ON p.id = u.prodi_id
      WHERE u.role = 'mahasiswa' AND u.is_alumni AND u.active ${req.fid ? 'AND u.faculty_id = $2' : ''}
        AND NOT EXISTS (SELECT 1 FROM tracer_responses t WHERE t.user_id = u.id AND t.survey_year = $1) ORDER BY u.grad_year DESC NULLS LAST, u.name LIMIT 300`, params);
  return { year, prodiRows, pending };
}
router.get('/status-responden-tracer-study', h(async (req, res) => {
  const d = await tracerStatus(req);
  res.render('dashboard/fakultas-tracer', { title: 'Status Responden Tracer Study', ...d, query: req.query });
}));
router.get('/status-responden-tracer-study/belum-mengisi.csv', h(async (req, res) => {
  const d = await tracerStatus(req);
  const out = d.pending.map((r) => ({ Nama: r.name, NIM: r.nim, Prodi: r.prodi_name, 'Tahun lulus': r.grad_year, Email: r.email }));
  await query('INSERT INTO audit_log (user_id, action, entity, detail) VALUES ($1,$2,$3,$4)', [req.user.id, 'export', 'tracer_pending', `tahun ${d.year}`]);
  res.type('text/csv; charset=utf-8').set('Content-Disposition', 'attachment; filename="alumni-belum-mengisi-tracer.csv"').send(util.toCsv(out, ['Nama', 'NIM', 'Prodi', 'Tahun lulus', 'Email']));
}));

// ------------------------------------------------------------------ kebutuhan kurikulum
router.get('/pemetaan-kebutuhan-kurikulum-dudi', h(async (req, res) => {
  const params = []; let w = '';
  if (req.fid) { params.push(req.fid); w = ' AND (v.faculty_id = $1 OR v.faculty_id IS NULL)'; }
  const demand = await many(`SELECT lower(trim(s)) AS skill, count(DISTINCT v.id)::int AS n, count(DISTINCT v.company_id)::int AS companies
      FROM vacancies v JOIN companies c ON c.id = v.company_id, unnest(string_to_array(v.skills, ',')) s
     WHERE v.status IN ('published','closed') AND c.status = 'verified' AND v.created_at > now() - interval '12 months' AND trim(s) <> '' ${w}
     GROUP BY lower(trim(s)) ORDER BY n DESC, skill LIMIT 20`, params);
  const notes = await many(`SELECT n.*, p.name AS prodi_name, f.code AS faculty_code FROM curriculum_notes n LEFT JOIN prodi p ON p.id = n.prodi_id JOIN faculties f ON f.id = n.faculty_id WHERE true ${req.fid ? 'AND n.faculty_id = $1' : ''} ORDER BY n.created_at DESC`, req.fid ? [req.fid] : []);
  const byskill = new Map(); notes.forEach((n) => { const k = n.skill.toLowerCase(); if (!byskill.has(k)) byskill.set(k, n); });
  demand.forEach((d) => { d.note = byskill.get(d.skill) || null; });
  const prodi = await many(`SELECT p.id, p.name, p.level FROM prodi p WHERE true ${req.fid ? 'AND p.faculty_id = $1' : ''} ORDER BY p.name`, req.fid ? [req.fid] : []);
  res.render('dashboard/fakultas-curriculum', { title: 'Kebutuhan Kurikulum DUDI', demand, notes, prodi, errors: [], form: {} });
}));
router.post('/pemetaan-kebutuhan-kurikulum-dudi', h(async (req, res) => {
  if (!req.canWrite) return res.status(403).render('error', { layout: 'layouts/public', code: 403, message: 'Tampilan ini hanya-baca untuk peran Anda.' });
  const b = req.body;
  const facultyId = req.user.role === 'fakultas' ? req.user.faculty_id : intOr(b.faculty_id);
  const skill = str(b.skill, 80);
  const coverage = ['sudah_ada', 'perlu_penguatan', 'belum_ada'].includes(b.coverage) ? b.coverage : '';
  const prodiId = intOr(b.prodi_id);
  const errors = [];
  if (!facultyId) errors.push('Pilih fakultas.');
  if (skill.length < 2) errors.push('Nama keterampilan wajib diisi.');
  if (!coverage) errors.push('Pilih status cakupan kurikulum.');
  if (prodiId && !(await one('SELECT 1 FROM prodi WHERE id = $1 AND faculty_id = $2', [prodiId, facultyId]))) errors.push('Program studi tidak sesuai fakultas.');
  if (errors.length) { req.flash('error', errors.join(' ')); return res.redirect(BASE + '/pemetaan-kebutuhan-kurikulum-dudi' + (req.fid ? '?fakultas=' + req.fid : '')); }
  await query('INSERT INTO curriculum_notes (faculty_id, prodi_id, skill, coverage, note, created_by) VALUES ($1,$2,$3,$4,$5,$6)', [facultyId, prodiId, skill, coverage, str(b.note, 800) || null, req.user.id]);
  req.flash('success', 'Catatan kurikulum ditambahkan.');
  res.redirect(BASE + '/pemetaan-kebutuhan-kurikulum-dudi' + (req.user.role === 'admin' && req.fid ? '?fakultas=' + req.fid : ''));
}));
router.post('/pemetaan-kebutuhan-kurikulum-dudi/:id/hapus', h(async (req, res) => {
  if (!req.canWrite) return res.status(403).render('error', { layout: 'layouts/public', code: 403, message: 'Tampilan ini hanya-baca untuk peran Anda.' });
  const params = [intOr(req.params.id, 0)]; let w = '';
  if (req.user.role === 'fakultas') { params.push(req.user.faculty_id || -1); w = ' AND faculty_id = $2'; }
  await query(`DELETE FROM curriculum_notes WHERE id = $1${w}`, params);
  req.flash('success', 'Catatan dihapus.');
  res.redirect(BASE + '/pemetaan-kebutuhan-kurikulum-dudi' + (req.user.role === 'admin' && req.fid ? '?fakultas=' + req.fid : ''));
}));

module.exports = router;
