const { one } = require('../db');

const HOME = {
  admin: '/dashboard/admin-dan-pimpinan',
  pimpinan: '/dashboard/admin-dan-pimpinan',
  fakultas: '/dashboard/fakultas-dan-prodi',
  mitra: '/dashboard/mitra-dudi',
  mahasiswa: '/dashboard/mahasiswa-alumni',
};

async function loadUser(req, res, next) {
  res.locals.user = null;
  req.user = null;
  try {
    const id = req.session && req.session.userId;
    if (id) {
      const u = await one(
        `SELECT u.id, u.name, u.email, u.role, u.nim, u.phone, u.faculty_id, u.prodi_id, u.grad_year, u.is_alumni, u.company_id, u.active,
                f.name_id AS faculty_name, c.name AS company_name, c.status AS company_status
           FROM users u LEFT JOIN faculties f ON f.id = u.faculty_id LEFT JOIN companies c ON c.id = u.company_id WHERE u.id = $1`, [id]);
      if (u && u.active) { req.user = u; res.locals.user = u; }
      else { delete req.session.userId; }
    }
    next();
  } catch (e) { next(e); }
}

function requireLogin(req, res, next) {
  if (req.user) return next();
  if (req.method === 'GET') req.session.returnTo = req.originalUrl;
  req.flash('warn', 'Silakan masuk terlebih dahulu.');
  return res.redirect('/masuk');
}

const ADMIN_ROLES = new Set(['admin', 'pimpinan']);

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      if (req.method === 'GET') req.session.returnTo = req.originalUrl;
      req.flash('warn', 'Silakan masuk terlebih dahulu.');
      return res.redirect(roles.every((r) => ADMIN_ROLES.has(r)) ? '/admin/masuk' : '/masuk');
    }
    if (!roles.includes(req.user.role)) {
      return res.status(403).render('error', { layout: 'layouts/public', code: 403, message: 'Anda tidak memiliki akses ke halaman ini.' });
    }
    next();
  };
}

module.exports = { loadUser, requireLogin, requireRole, HOME };
