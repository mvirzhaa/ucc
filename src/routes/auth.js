const express = require('express');
const bcrypt = require('bcryptjs');
const { many, one, query } = require('../db');
const util = require('../util');
const { HOME, requireLogin } = require('../middleware/auth');
const { h, str, isEmail, intOr, formLimiter, loginLimiter } = require('./helpers');

const router = express.Router();
const DUMMY_HASH = bcrypt.hashSync('dummy-password-untuk-menyamakan-waktu', 10);

function startSession(req, user, next, done) {
  const returnTo = req.session.returnTo;
  req.session.regenerate((err) => {
    if (err) return next(err);
    req.session.userId = user.id;
    if (returnTo) req.session.returnTo = returnTo;
    req.session.save((e2) => (e2 ? next(e2) : done()));
  });
}

const ADMIN_ROLES = new Set(['admin', 'pimpinan']);

router.get('/admin', (req, res) => {
  if (!req.user) {
    req.session.returnTo = HOME.admin;
    return res.redirect('/admin/masuk');
  }
  return res.redirect(HOME.admin);
});

router.get('/admin/masuk', (req, res) => {
  if (req.user && ADMIN_ROLES.has(req.user.role)) return res.redirect(HOME[req.user.role]);
  res.render('auth/login', { title: res.locals.t('Masuk Admin', 'Admin Sign in'), lead: '', crumbs: [], next: util.safeNext(req.query.next, ''), email: '', adminMode: true, loginAction: '/admin/masuk' });
});

router.post('/admin/masuk', loginLimiter, h(async (req, res, next) => {
  const email = str(req.body.email, 254).toLowerCase();
  const password = String(req.body.password || '').slice(0, 200);
  const u = await one('SELECT id, role, password_hash, active FROM users WHERE lower(email) = $1', [email]);
  const ok = await bcrypt.compare(password, u ? u.password_hash : DUMMY_HASH);
  if (!u || !ok || !u.active || !ADMIN_ROLES.has(u.role)) {
    return res.status(401).render('auth/login', { title: res.locals.t('Masuk Admin', 'Admin Sign in'), lead: '', crumbs: [], next: util.safeNext(req.body.next, ''), email, adminMode: true, loginAction: '/admin/masuk', error: res.locals.t('Email atau kata sandi salah.', 'Incorrect email or password.') });
  }
  await query('UPDATE users SET last_login = now() WHERE id = $1', [u.id]);
  const target = util.safeNext(req.body.next, '') || util.safeNext(req.session.returnTo, '') || HOME[u.role];
  startSession(req, u, next, () => { delete req.session.returnTo; res.redirect(target); });
}));

router.get('/masuk', (req, res) => {
  if (req.user) return res.redirect(HOME[req.user.role] || '/');
  res.render('auth/login', { title: res.locals.t('Masuk', 'Sign in'), lead: '', crumbs: [], next: util.safeNext(req.query.next, ''), email: '' });
});

router.post('/masuk', loginLimiter, h(async (req, res, next) => {
  const email = str(req.body.email, 254).toLowerCase();
  const password = String(req.body.password || '').slice(0, 200);
  const u = await one('SELECT id, role, password_hash, active FROM users WHERE lower(email) = $1', [email]);
  const ok = await bcrypt.compare(password, u ? u.password_hash : DUMMY_HASH);
  if (!u || !ok || !u.active || ADMIN_ROLES.has(u.role)) {
    return res.status(401).render('auth/login', { title: res.locals.t('Masuk', 'Sign in'), lead: '', crumbs: [], next: util.safeNext(req.body.next, ''), email, error: res.locals.t('Email atau kata sandi salah.', 'Incorrect email or password.') });
  }
  await query('UPDATE users SET last_login = now() WHERE id = $1', [u.id]);
  const target = util.safeNext(req.body.next, '') || util.safeNext(req.session.returnTo, '') || HOME[u.role] || '/';
  startSession(req, u, next, () => { delete req.session.returnTo; res.redirect(target); });
}));

router.post('/keluar', (req, res) => {
  const cookiePath = (process.env.BASE_PATH || '').replace(/\/+$/, '') || '/';
  req.session.destroy(() => { res.clearCookie('ucc.sid', { path: cookiePath }); res.redirect('/'); });
});

const prodiList = () => many(`SELECT p.id, p.name, p.level, p.faculty_id, f.name_id AS faculty_name FROM prodi p JOIN faculties f ON f.id = p.faculty_id ORDER BY f.id, p.name`);
async function renderRegister(res, status, form, errors, next) {
  res.status(status).render('auth/register', { title: res.locals.t('Daftar Akun Mahasiswa / Alumni', 'Create Student / Alumni Account'), lead: '', crumbs: [], prodi: await prodiList(), form, errors, next });
}

router.get('/daftar', h(async (req, res) => {
  if (req.user) return res.redirect(HOME[req.user.role] || '/');
  await renderRegister(res, 200, {}, [], util.safeNext(req.query.next, ''));
}));

router.post('/daftar', formLimiter, h(async (req, res, next) => {
  const b = req.body;
  if (b.website) return res.redirect('/');
  const form = { name: str(b.name, 120), email: str(b.email, 254).toLowerCase(), nim: str(b.nim, 30), phone: str(b.phone, 30), prodi_id: intOr(b.prodi_id), grad_year: intOr(b.grad_year), is_alumni: b.is_alumni === '1' };
  const errors = [];
  if (form.name.length < 3) errors.push(res.locals.t('Nama lengkap wajib diisi.', 'Full name is required.'));
  if (!isEmail(form.email)) errors.push(res.locals.t('Email tidak valid.', 'Invalid email.'));
  const pw = String(b.password || '');
  if (pw.length < 8 || pw.length > 100) errors.push(res.locals.t('Kata sandi minimal 8 karakter.', 'Password must be at least 8 characters.'));
  if (pw !== String(b.password2 || '')) errors.push(res.locals.t('Konfirmasi kata sandi tidak sama.', 'Passwords do not match.'));
  if (!b.agree) errors.push(res.locals.t('Anda harus menyetujui kebijakan privasi.', 'You must accept the privacy policy.'));
  if (form.grad_year && (form.grad_year < 1980 || form.grad_year > new Date().getFullYear() + 8)) errors.push(res.locals.t('Tahun lulus tidak valid.', 'Invalid graduation year.'));
  const pr = form.prodi_id ? await one('SELECT id, faculty_id FROM prodi WHERE id = $1', [form.prodi_id]) : null;
  if (form.prodi_id && !pr) errors.push(res.locals.t('Program studi tidak valid.', 'Invalid study programme.'));
  if (!errors.length && await one('SELECT 1 FROM users WHERE lower(email) = $1', [form.email])) errors.push(res.locals.t('Email sudah terdaftar. Silakan masuk.', 'Email already registered. Please sign in.'));
  if (errors.length) return renderRegister(res, 422, form, errors, util.safeNext(b.next, ''));
  const hash = await bcrypt.hash(pw, 11);
  const u = await one(`INSERT INTO users (name, email, password_hash, role, nim, phone, faculty_id, prodi_id, grad_year, is_alumni) VALUES ($1,$2,$3,'mahasiswa',$4,$5,$6,$7,$8,$9) RETURNING id, role`,
    [form.name, form.email, hash, form.nim || null, form.phone || null, pr ? pr.faculty_id : null, pr ? pr.id : null, form.grad_year, form.is_alumni]);
  req.flash('success', res.locals.t('Akun berhasil dibuat. Lengkapi profil & CV digital Anda.', 'Account created. Please complete your profile & digital CV.'));
  const target = util.safeNext(b.next, '') || HOME.mahasiswa;
  startSession(req, u, next, () => res.redirect(target));
}));

// ---- akun (semua peran): ubah nama, telepon, kata sandi
router.get('/akun', requireLogin, (req, res) => {
  res.render('auth/account', { layout: 'layouts/dashboard', title: 'Akun Saya', errors: [], nav: ({ pimpinan: 'admin' })[req.user.role] || req.user.role });
});

router.post('/akun', requireLogin, formLimiter, h(async (req, res) => {
  const b = req.body;
  const errors = [];
  const name = str(b.name, 120); const phone = str(b.phone, 30);
  if (name.length < 3) errors.push('Nama wajib diisi.');
  let hash = null;
  if (b.new_password) {
    const row = await one('SELECT password_hash FROM users WHERE id = $1', [req.user.id]);
    if (!(await bcrypt.compare(String(b.current_password || ''), row.password_hash))) errors.push('Kata sandi saat ini salah.');
    if (String(b.new_password).length < 8) errors.push('Kata sandi baru minimal 8 karakter.');
    if (b.new_password !== b.new_password2) errors.push('Konfirmasi kata sandi baru tidak sama.');
    if (!errors.length) hash = await bcrypt.hash(String(b.new_password), 11);
  }
  if (errors.length) return res.status(422).render('auth/account', { layout: 'layouts/dashboard', title: 'Akun Saya', errors, nav: ({ pimpinan: 'admin' })[req.user.role] || req.user.role });
  await query('UPDATE users SET name = $1, phone = $2' + (hash ? ', password_hash = $4' : '') + ' WHERE id = $3', hash ? [name, phone || null, req.user.id, hash] : [name, phone || null, req.user.id]);
  req.flash('success', 'Akun diperbarui.');
  res.redirect('/akun');
}));

module.exports = router;
module.exports.startSession = startSession;
