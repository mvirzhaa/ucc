require('dotenv').config();
const path = require('path');
const fs = require('fs');
const express = require('express');
const helmet = require('helmet');
const session = require('express-session');
const PgStore = require('connect-pg-simple')(session);
const expressLayouts = require('express-ejs-layouts');
const rateLimit = require('express-rate-limit');
const { pool } = require('./db');
const locals = require('./middleware/locals');
const csrf = require('./middleware/csrf');
const { loadUser, requireRole } = require('./middleware/auth');

const isProd = process.env.NODE_ENV === 'production';
const basePath = (process.env.BASE_PATH || '').replace(/\/+$/, '');
const app = express();

if (isProd && !process.env.SESSION_SECRET) { console.error('SESSION_SECRET wajib diisi di produksi'); process.exit(1); }
if (isProd && (process.env.SESSION_SECRET || '').length < 32) { console.error('SESSION_SECRET minimal 32 karakter'); process.exit(1); }

app.set('trust proxy', 1);
app.disable('x-powered-by');
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.use(expressLayouts);
app.set('layout', 'layouts/public');

app.use(helmet({
  contentSecurityPolicy: {
    useDefaults: true,
    directives: {
      'default-src': ["'self'"],
      'script-src': ["'self'"],
      'style-src': ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
      'font-src': ["'self'", 'https://fonts.gstatic.com', 'data:'],
      'img-src': ["'self'", 'data:', 'https:'],
      'frame-src': ['https://www.youtube-nocookie.com'],
      'object-src': ["'none'"],
      'form-action': ["'self'"],
      'upgrade-insecure-requests': isProd ? [] : null,
    },
  },
  crossOriginEmbedderPolicy: false,
  referrerPolicy: { policy: 'same-origin' },
}));

const uploadDir = process.env.UPLOAD_DIR || path.join(__dirname, '..', 'public', 'uploads');
fs.mkdirSync(uploadDir, { recursive: true });

app.use(express.urlencoded({ extended: false, limit: '200kb' }));
app.use(express.json({ limit: '100kb' }));

app.use(session({
  store: new PgStore({ pool, createTableIfMissing: true, tableName: 'session' }),
  name: 'ucc.sid',
  secret: process.env.SESSION_SECRET || 'dev-secret-hanya-untuk-pengembangan',
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: 'lax', secure: isProd, path: basePath || '/', maxAge: 1000 * 60 * 60 * 8 },
}));

const router = express.Router();
router.use('/uploads', express.static(uploadDir, { maxAge: '7d', index: false, setHeaders: (res) => res.setHeader('Content-Disposition', 'inline') }));
router.use(express.static(path.join(__dirname, '..', 'public'), { maxAge: isProd ? '1d' : 0, index: false }));
router.use(rateLimit({ windowMs: 60 * 1000, limit: 300, standardHeaders: true, legacyHeaders: false, skip: () => process.env.NODE_ENV === 'test' }));

if (basePath) {
  const esc = basePath.slice(1).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const htmlLinkRe = new RegExp(`\\b(href|action|src)="\\/(?!\\/)(?!${esc}(?:\\/|"))`, 'g');
  router.use((req, res, next) => {
    const origRedirect = res.redirect.bind(res);
    res.redirect = function redirectWithBase(statusOrUrl, maybeUrl) {
      const hasStatus = typeof statusOrUrl === 'number';
      let target = hasStatus ? maybeUrl : statusOrUrl;
      if (typeof target === 'string' && target.startsWith('/') && !target.startsWith('//')
          && target !== basePath && !target.startsWith(`${basePath}/`)) {
        target = basePath + target;
      }
      return hasStatus ? origRedirect(statusOrUrl, target) : origRedirect(target);
    };
    const origSend = res.send.bind(res);
    res.send = function sendWithBase(body) {
      const ct = String(res.get('Content-Type') || '');
      if (typeof body === 'string' && (!ct || ct.includes('text/html'))) {
        body = body.replace(htmlLinkRe, `$1="${basePath}/`);
      }
      return origSend(body);
    };
    next();
  });
}

router.use(locals);
router.use(loadUser);
router.use(csrf);

// ---- rute
router.use('/', require('./routes/public'));
router.use('/', require('./routes/auth'));
router.use('/dashboard/mahasiswa-alumni', requireRole('mahasiswa'), require('./routes/mahasiswa'));
router.use('/dashboard/mitra-dudi', requireRole('mitra'), require('./routes/mitra'));
router.use('/dashboard/fakultas-dan-prodi', requireRole('fakultas', 'admin', 'pimpinan'), require('./routes/fakultas'));
router.use('/dashboard/admin-dan-pimpinan', requireRole('admin', 'pimpinan'), require('./routes/admin'));

router.use((req, res) => {
  res.status(404).render('error', { layout: 'layouts/public', code: 404, message: res.locals.t('Halaman tidak ditemukan.', 'Page not found.') });
});

app.use(basePath || '/', router);

app.use(locals);
app.use((req, res) => {
  res.status(404).render('error', { layout: 'layouts/public', code: 404, message: res.locals.t('Halaman tidak ditemukan.', 'Page not found.') });
});

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error('[error]', req.method, req.originalUrl, err);
  if (res.headersSent) return;
  const code = err.status || (err.code === 'LIMIT_FILE_SIZE' ? 413 : 500);
  const msg = err.code === 'LIMIT_FILE_SIZE' ? 'Ukuran berkas terlalu besar.'
    : (code < 500 || !isProd ? err.message : 'Terjadi kesalahan pada server.');
  res.status(code).render('error', { layout: 'layouts/public', code, message: msg });
});

const PORT = process.env.PORT || 3000;
if (require.main === module) {
  app.listen(PORT, () => console.log(`UCC UIKA berjalan di http://localhost:${PORT}`));
}
module.exports = app;
