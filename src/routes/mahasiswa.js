const express = require('express');
const { many, one, query } = require('../db');
const { h, intOr, str } = require('./helpers');

const router = express.Router();
router.use((req, res, next) => { res.locals.layout = 'layouts/dashboard'; res.locals.nav = 'mahasiswa'; next(); });
const BASE = '/dashboard/mahasiswa-alumni';

const csvList = (v, max = 40) => String(v || '').split(',').map((s) => s.trim()).filter(Boolean).slice(0, max);
const cleanSkills = (v) => csvList(v).map((s) => s.slice(0, 40)).join(', ');

async function cvOf(userId) { return (await one('SELECT * FROM cv_profiles WHERE user_id = $1', [userId])) || {}; }
function cvCompleteness(cv) {
  const keys = ['headline', 'summary', 'skills', 'education', 'experience', 'organizations', 'certifications', 'portfolio_url'];
  const done = keys.filter((k) => cv[k] && String(cv[k]).trim()).length;
  return Math.round((done / keys.length) * 100);
}

// ------------------------------------------------------------------ rekomendasi (dipakai ringkasan & halaman rekomendasi)
async function recommend(user, limit) {
  const cv = await cvOf(user.id);
  const mySkills = csvList(cv.skills).map((s) => s.toLowerCase());
  const types = csvList(cv.preferred_types);
  const prodi = user.prodi_id ? await one('SELECT name FROM prodi WHERE id = $1', [user.prodi_id]) : null;
  const rows = await many(`SELECT v.*, c.name AS company_name, c.slug AS company_slug, c.logo AS company_logo FROM vacancies v JOIN companies c ON c.id = v.company_id
      WHERE v.status = 'published' AND c.status = 'verified' AND (v.deadline IS NULL OR v.deadline >= CURRENT_DATE)
        AND NOT EXISTS (SELECT 1 FROM applications a WHERE a.vacancy_id = v.id AND a.user_id = $1) ORDER BY v.id DESC LIMIT 200`, [user.id]);
  const scored = rows.map((v) => {
    const vs = csvList(v.skills).map((s) => s.toLowerCase());
    const matched = vs.filter((s) => mySkills.includes(s));
    let score = matched.length * 3; const why = [];
    if (matched.length) why.push({ k: 'skills', v: matched });
    if (user.faculty_id && v.faculty_id === user.faculty_id) { score += 2; why.push({ k: 'faculty' }); }
    if (prodi && v.target_prodi && v.target_prodi.toLowerCase().includes(prodi.name.toLowerCase())) { score += 2; why.push({ k: 'prodi' }); }
    if (cv.preferred_city && v.city && v.city.toLowerCase() === cv.preferred_city.toLowerCase()) { score += 1; why.push({ k: 'city' }); }
    if (types.includes(v.employment_type)) { score += 1; why.push({ k: 'type' }); }
    if (user.is_alumni && v.category !== 'lowongan') score -= 2;
    if (!user.is_alumni && v.category === 'lowongan' && v.employment_type === 'fulltime') score -= 1;
    return { ...v, score, why };
  }).filter((v) => v.score > 0).sort((a, b) => b.score - a.score || b.id - a.id);
  return { items: scored.slice(0, limit), hasProfile: mySkills.length > 0 };
}

router.get('/', h(async (req, res) => {
  const u = req.user;
  const [cv, apps, nextSlots, tracer, mods, recs, interviews] = await Promise.all([
    cvOf(u.id),
    one(`SELECT count(*)::int AS total, count(*) FILTER (WHERE status IN ('dikirim','ditinjau'))::int AS process, count(*) FILTER (WHERE status IN ('shortlist','wawancara'))::int AS advance, count(*) FILTER (WHERE status = 'diterima')::int AS accepted FROM applications WHERE user_id = $1`, [u.id]),
    many(`SELECT b.id, s.kind, s.starts_at, s.mode, s.location FROM counseling_bookings b JOIN counseling_slots s ON s.id = b.slot_id WHERE b.user_id = $1 AND b.status = 'dipesan' AND s.starts_at > now() ORDER BY s.starts_at LIMIT 3`, [u.id]),
    one('SELECT id FROM tracer_responses WHERE user_id = $1 AND survey_year = $2', [u.id, new Date().getFullYear()]),
    one(`SELECT (SELECT count(*) FROM module_progress WHERE user_id = $1)::int AS done, (SELECT count(*) FROM skill_modules WHERE published)::int AS total`, [u.id]),
    recommend(u, 3),
    many(`SELECT a.id, a.interview_at, a.interview_mode, a.interview_location, v.title, c.name AS company_name FROM applications a JOIN vacancies v ON v.id = a.vacancy_id JOIN companies c ON c.id = v.company_id WHERE a.user_id = $1 AND a.interview_at > now() AND a.status = 'wawancara' ORDER BY a.interview_at LIMIT 3`, [u.id]),
  ]);
  res.render('dashboard/mahasiswa-home', { title: 'Dashboard Mahasiswa / Alumni', cv, completeness: cvCompleteness(cv), apps, nextSlots, tracer, mods, recs, interviews });
}));

// ------------------------------------------------------------------ profil & CV digital
async function profileData(u) {
  const [cv, alumni, prodi] = await Promise.all([
    cvOf(u.id),
    one('SELECT * FROM alumni_profiles WHERE user_id = $1', [u.id]),
    many('SELECT p.id, p.name, p.level, f.code FROM prodi p JOIN faculties f ON f.id = p.faculty_id ORDER BY f.id, p.name'),
  ]);
  return { cv, alumni: alumni || {}, prodi };
}
router.get('/profil-dan-cv-digital', h(async (req, res) => {
  const d = await profileData(req.user);
  res.render('dashboard/mahasiswa-profile', { title: 'Profil & CV Digital', ...d, completeness: cvCompleteness(d.cv), errors: [] });
}));

router.post('/profil-dan-cv-digital', h(async (req, res) => {
  const b = req.body; const u = req.user; const t = res.locals.t;
  const acc = { name: str(b.name, 120), phone: str(b.phone, 30), nim: str(b.nim, 30), prodi_id: intOr(b.prodi_id), grad_year: intOr(b.grad_year), is_alumni: b.is_alumni === '1' };
  const cv = { headline: str(b.headline, 160), summary: str(b.summary, 1500), skills: cleanSkills(b.skills), education: str(b.education, 1500), experience: str(b.experience, 3000), organizations: str(b.organizations, 1500), certifications: str(b.certifications, 1500),
    portfolio_url: str(b.portfolio_url, 300), preferred_city: str(b.preferred_city, 80), preferred_types: ['fulltime', 'parttime', 'contract', 'internship'].filter((x) => [].concat(b.preferred_types || []).includes(x)).join(',') };
  const al = { city: str(b.al_city, 80), industry: str(b.al_industry, 80), employer: str(b.al_employer, 160), job_title: str(b.al_job_title, 120), linkedin: str(b.al_linkedin, 300),
    consent_directory: b.consent_directory === '1', mentor_available: b.mentor_available === '1', mentor_topics: str(b.mentor_topics, 300), anonymize: b.anonymize !== '0' };
  const errors = [];
  if (acc.name.length < 3) errors.push(t('Nama lengkap wajib diisi.', 'Full name is required.'));
  if (acc.phone && !/^[0-9+\-\s]{8,20}$/.test(acc.phone)) errors.push(t('Nomor telepon tidak valid.', 'Invalid phone number.'));
  if (cv.portfolio_url && !/^https?:\/\//i.test(cv.portfolio_url)) errors.push(t('Tautan portofolio harus diawali http:// atau https://.', 'Portfolio link must start with http:// or https://.'));
  if (al.linkedin && !/^https?:\/\//i.test(al.linkedin)) errors.push(t('Tautan LinkedIn harus diawali http:// atau https://.', 'LinkedIn link must start with http:// or https://.'));
  if (acc.grad_year && (acc.grad_year < 1980 || acc.grad_year > new Date().getFullYear() + 8)) errors.push(t('Tahun lulus tidak valid.', 'Invalid graduation year.'));
  const pr = acc.prodi_id ? await one('SELECT id, faculty_id FROM prodi WHERE id = $1', [acc.prodi_id]) : null;
  if (acc.prodi_id && !pr) errors.push(t('Program studi tidak valid.', 'Invalid study programme.'));
  if (al.consent_directory && !acc.is_alumni) errors.push(t('Direktori alumni hanya untuk akun berstatus alumni.', 'The alumni directory is only for alumni accounts.'));
  if (errors.length) {
    const d = await profileData(u);
    return res.status(422).render('dashboard/mahasiswa-profile', { title: 'Profil & CV Digital', ...d, cv: { ...d.cv, ...cv }, alumni: { ...d.alumni, ...al }, completeness: cvCompleteness(cv), errors });
  }
  await query('UPDATE users SET name=$1, phone=$2, nim=$3, prodi_id=$4, faculty_id=$5, grad_year=$6, is_alumni=$7 WHERE id=$8', [acc.name, acc.phone || null, acc.nim || null, pr ? pr.id : null, pr ? pr.faculty_id : null, acc.grad_year, acc.is_alumni, u.id]);
  await query(`INSERT INTO cv_profiles (user_id, headline, summary, skills, education, experience, organizations, certifications, portfolio_url, preferred_city, preferred_types, updated_at)
               VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11, now())
               ON CONFLICT (user_id) DO UPDATE SET headline=$2, summary=$3, skills=$4, education=$5, experience=$6, organizations=$7, certifications=$8, portfolio_url=$9, preferred_city=$10, preferred_types=$11, updated_at=now()`,
    [u.id, cv.headline || null, cv.summary || null, cv.skills || null, cv.education || null, cv.experience || null, cv.organizations || null, cv.certifications || null, cv.portfolio_url || null, cv.preferred_city || null, cv.preferred_types || null]);
  if (acc.is_alumni) {
    await query(`INSERT INTO alumni_profiles (user_id, city, industry, employer, job_title, linkedin, consent_directory, mentor_available, mentor_topics, anonymize, updated_at)
                 VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10, now())
                 ON CONFLICT (user_id) DO UPDATE SET city=$2, industry=$3, employer=$4, job_title=$5, linkedin=$6, consent_directory=$7, mentor_available=$8, mentor_topics=$9, anonymize=$10, updated_at=now()`,
      [u.id, al.city || null, al.industry || null, al.employer || null, al.job_title || null, al.linkedin || null, al.consent_directory, al.consent_directory && al.mentor_available, al.mentor_topics || null, al.anonymize]);
  } else {
    await query('UPDATE alumni_profiles SET consent_directory = false, mentor_available = false WHERE user_id = $1', [u.id]);
  }
  req.flash('success', 'Profil & CV digital tersimpan.');
  res.redirect(BASE + '/profil-dan-cv-digital');
}));

router.get('/profil-dan-cv-digital/cetak', h(async (req, res) => {
  const [cv, prodi] = await Promise.all([cvOf(req.user.id), req.user.prodi_id ? one('SELECT p.name, p.level, f.name_id, f.name_en FROM prodi p JOIN faculties f ON f.id = p.faculty_id WHERE p.id = $1', [req.user.prodi_id]) : null]);
  res.render('dashboard/cv-print', { layout: false, title: 'CV ' + req.user.name, cv, prodi });
}));

// ------------------------------------------------------------------ lamaran & riwayat magang
router.get('/lamaran-dan-riwayat-magang', h(async (req, res) => {
  const [apps, internships, mentoring] = await Promise.all([
    many(`SELECT a.*, v.title, v.category, v.employment_type, v.city, c.name AS company_name, c.slug AS company_slug FROM applications a JOIN vacancies v ON v.id = a.vacancy_id JOIN companies c ON c.id = v.company_id WHERE a.user_id = $1 ORDER BY a.created_at DESC`, [req.user.id]),
    many(`SELECT i.*, COALESCE(c.name, i.company_name) AS org FROM internships i LEFT JOIN companies c ON c.id = i.company_id WHERE i.user_id = $1 ORDER BY i.start_date DESC NULLS LAST, i.id DESC`, [req.user.id]),
    many(`SELECT m.*, u.name AS mentor_name, a.job_title, a.employer FROM mentoring_requests m JOIN users u ON u.id = m.mentor_id LEFT JOIN alumni_profiles a ON a.user_id = u.id WHERE m.mentee_id = $1 ORDER BY m.created_at DESC`, [req.user.id]),
  ]);
  res.render('dashboard/mahasiswa-applications', { title: 'Lamaran & Riwayat Magang', apps, internships, mentoring });
}));
router.post('/lamaran/:id/tarik', h(async (req, res, next) => {
  const r = await one(`UPDATE applications SET status = 'ditarik', updated_at = now() WHERE id = $1 AND user_id = $2 AND status IN ('dikirim','ditinjau','shortlist') RETURNING id`, [intOr(req.params.id, 0), req.user.id]);
  if (!r) { req.flash('error', 'Lamaran tidak dapat ditarik pada status ini.'); return res.redirect(BASE + '/lamaran-dan-riwayat-magang'); }
  req.flash('success', 'Lamaran ditarik.');
  res.redirect(BASE + '/lamaran-dan-riwayat-magang');
}));

// ------------------------------------------------------------------ jadwal konseling & interview
router.get('/jadwal-konseling-dan-interview', h(async (req, res) => {
  const [bookings, interviews, incoming] = await Promise.all([
    many(`SELECT b.*, s.kind, s.starts_at, s.duration_min, s.mode, s.location, st.name AS counselor_name FROM counseling_bookings b JOIN counseling_slots s ON s.id = b.slot_id LEFT JOIN staff st ON st.id = s.counselor_id WHERE b.user_id = $1 ORDER BY s.starts_at DESC`, [req.user.id]),
    many(`SELECT a.id, a.status, a.interview_at, a.interview_mode, a.interview_location, v.title, c.name AS company_name FROM applications a JOIN vacancies v ON v.id = a.vacancy_id JOIN companies c ON c.id = v.company_id WHERE a.user_id = $1 AND a.interview_at IS NOT NULL ORDER BY a.interview_at DESC`, [req.user.id]),
    many(`SELECT m.*, u.name AS mentee_name, p.name AS mentee_prodi FROM mentoring_requests m JOIN users u ON u.id = m.mentee_id LEFT JOIN prodi p ON p.id = u.prodi_id WHERE m.mentor_id = $1 ORDER BY (m.status = 'diajukan') DESC, m.created_at DESC`, [req.user.id]),
  ]);
  res.render('dashboard/mahasiswa-schedule', { title: 'Jadwal Konseling & Interview', bookings, interviews, incoming });
}));
router.post('/booking/:id/batal', h(async (req, res) => {
  const r = await one(`UPDATE counseling_bookings b SET status = 'batal' FROM counseling_slots s WHERE b.id = $1 AND b.user_id = $2 AND s.id = b.slot_id AND b.status = 'dipesan' AND s.starts_at > now() RETURNING b.id`, [intOr(req.params.id, 0), req.user.id]);
  req.flash(r ? 'success' : 'error', r ? 'Pemesanan dibatalkan.' : 'Pemesanan tidak dapat dibatalkan.');
  res.redirect(BASE + '/jadwal-konseling-dan-interview');
}));
router.post('/mentoring/:id/:aksi', h(async (req, res) => {
  const map = { terima: 'diterima', tolak: 'ditolak', selesai: 'selesai' };
  const st = map[req.params.aksi];
  const r = st ? await one(`UPDATE mentoring_requests SET status = $1 WHERE id = $2 AND mentor_id = $3 AND status IN ('diajukan','diterima') RETURNING id`, [st, intOr(req.params.id, 0), req.user.id]) : null;
  req.flash(r ? 'success' : 'error', r ? 'Status mentoring diperbarui.' : 'Permintaan tidak ditemukan.');
  res.redirect(BASE + '/jadwal-konseling-dan-interview');
}));

// ------------------------------------------------------------------ rekomendasi
router.get('/rekomendasi-lowongan-berbasis-profil', h(async (req, res) => {
  const recs = await recommend(req.user, 24);
  res.render('dashboard/mahasiswa-recs', { title: 'Rekomendasi Lowongan', recs, cv: await cvOf(req.user.id) });
}));

module.exports = router;
