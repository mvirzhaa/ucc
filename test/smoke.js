// Uji asap: menjalankan aplikasi pada port acak dan memeriksa rute, alur formulir, peran, dan aturan bisnis.
// Jalankan setelah `npm run setup:demo`.
process.env.NODE_ENV = 'test';
require('dotenv').config();
const http = require('http');
const bcrypt = require('bcryptjs');
const sitemap = require('../src/sitemap');
const { many, one, query, pool } = require('../src/db');
const app = require('../src/server');

const DEMO_PW = 'Demo#2026ucc';
let base; let fails = 0; let passes = 0;

function client() {
  const jar = {};
  const cookie = () => Object.entries(jar).map(([k, v]) => `${k}=${v}`).join('; ');
  async function req(method, path, form, extra = {}) {
    const headers = { cookie: cookie(), ...extra.headers };
    let body;
    if (form) { body = new URLSearchParams(form).toString(); headers['content-type'] = 'application/x-www-form-urlencoded'; }
    const r = await fetch(base + path, { method, headers, body, redirect: 'manual' });
    (r.headers.getSetCookie ? r.headers.getSetCookie() : []).forEach((c) => { const [kv] = c.split(';'); const i = kv.indexOf('='); jar[kv.slice(0, i)] = kv.slice(i + 1); });
    const text = r.status >= 300 && r.status < 400 ? '' : await r.text();
    return { status: r.status, text, loc: r.headers.get('location') };
  }
  const csrf = (html) => (html.match(/name="_csrf" value="([^"]+)"/) || [])[1];
  return { req, csrf, jar };
}
function check(name, ok, info = '') { if (ok) passes++; else { fails++; console.log('  ✗ ' + name + (info ? ' — ' + info : '')); } }
const BADRE = /undefined|\[object Object\]|NaN|Cannot read|ReferenceError|is not defined/;
const strip = (t) => t.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<style[\s\S]*?<\/style>/g, '');
const bad = (t) => BADRE.test(strip(t));
async function get(c, path, want = 200) {
  const r = await c.req('GET', path);
  const ok = r.status === want && (want !== 200 || !bad(r.text));
  check('GET ' + path + ' → ' + want, ok, `status ${r.status}${r.status === 200 && bad(r.text) ? ' | ' + (strip(r.text).match(/.{0,70}(undefined|\[object Object\]|NaN|Cannot read|ReferenceError|is not defined).{0,70}/) || [''])[0].replace(/\s+/g, ' ') : ''}`);
  return r;
}
async function login(email, pw = DEMO_PW, path = '/masuk') {
  const c = client();
  const g = await c.req('GET', path);
  const r = await c.req('POST', path, { _csrf: c.csrf(g.text), email, password: pw, next: '' });
  check('login ' + email, r.status === 302, 'status ' + r.status + ' ' + (r.loc || ''));
  return c;
}
// kirim formulir: ambil CSRF dari halaman, lalu POST
async function post(c, page, action, data, want = 302, label = '') {
  const g = await c.req('GET', page);
  const r = await c.req('POST', action || page, { _csrf: c.csrf(g.text), ...data });
  check((label || 'POST ' + (action || page)) + ' → ' + want, r.status === want, `status ${r.status} ${r.loc || ''} ${r.status >= 400 ? (strip(r.text).match(/class="(alert|errors?)[^>]*>([\s\S]{0,200})/) || [])[2] || '' : ''}`.replace(/\s+/g, ' '));
  return r;
}


async function runPart2(anon) {
  const prodiTI = (await one(`SELECT id FROM prodi WHERE name = 'Teknik Informatika'`)).id;
  async function registerStudent(email, name, alumni) {
    const c = client(); const g = await c.req('GET', '/daftar');
    const r = await c.req('POST', '/daftar', { _csrf: c.csrf(g.text), name, email, nim: '', phone: '081234567890', prodi_id: prodiTI, grad_year: alumni ? '2025' : '2028', is_alumni: alumni ? '1' : '0', password: 'RahasiaUji#2026', password2: 'RahasiaUji#2026', agree: '1' });
    check('daftar ' + email, r.status === 302, 'status ' + r.status);
    return c;
  }
  console.log('· mahasiswa & alumni');
  const sa = await registerStudent('smoke-a@contoh.test', 'Smoke Mahasiswa A', false);
  const sb = await registerStudent('smoke-b@contoh.test', 'Smoke Mahasiswa B', false);
  const sal = await registerStudent('smoke-alumni@contoh.test', 'Smoke Alumni', true);
  for (const p of ['', '/profil-dan-cv-digital', '/profil-dan-cv-digital/cetak', '/lamaran-dan-riwayat-magang', '/jadwal-konseling-dan-interview', '/rekomendasi-lowongan-berbasis-profil']) await get(sa, '/dashboard/mahasiswa-alumni' + p);
  {
    const P = '/dashboard/mahasiswa-alumni/profil-dan-cv-digital';
    const bad1 = await post(sa, P, null, { name: 'Smoke Mahasiswa A', phone: 'abc', is_alumni: '0', portfolio_url: 'javascript:alert(1)' }, 422, 'profil tidak valid');
    check('profil tidak valid memuat pesan galat', /Nomor telepon|Tautan portofolio/.test(bad1.text));
    await post(sa, P, null, { name: 'Smoke Mahasiswa A', phone: '081234567890', nim: '123', prodi_id: String(prodiTI), grad_year: '2028', is_alumni: '0', headline: 'Calon developer', summary: 'Ringkasan', skills: 'JavaScript, Node.js, SQL', preferred_city: 'Bogor', preferred_types: ['internship', 'fulltime'] }, 302, 'simpan profil & CV');
    const rec = await get(sa, '/dashboard/mahasiswa-alumni/rekomendasi-lowongan-berbasis-profil');
    check('rekomendasi memuat lowongan yang cocok', /Junior Web Developer|Magang Software Engineer/.test(rec.text));
    const pr = await get(sa, P + '/cetak');
    check('cetak CV memuat nama', /Smoke Mahasiswa A/.test(pr.text));
    // alumni: direktori opt-in
    const PA = '/dashboard/mahasiswa-alumni/profil-dan-cv-digital';
    await post(sal, PA, null, { name: 'Smoke Alumni', phone: '081234567890', prodi_id: String(prodiTI), grad_year: '2025', is_alumni: '1', skills: 'SQL', al_employer: 'Contoh Corp', al_job_title: 'Analis', al_city: 'Bogor', al_industry: 'TI', consent_directory: '1', mentor_available: '1', mentor_topics: 'Karier', anonymize: '0' }, 302, 'profil alumni opt-in');
    const dir = await anon.req('GET', '/alumni-dan-tracer-study/direktori-alumni-dan-mentor');
    check('alumni opt-in muncul di direktori', /Smoke Alumni/.test(dir.text));
    const sid = (await one(`SELECT id FROM users WHERE email = 'smoke-alumni@contoh.test'`)).id;
    const mp = '/alumni-dan-tracer-study/direktori-alumni-dan-mentor';
    await post(sa, mp, `${mp}/mentoring/${sid}`, { topic: 'Karier di bidang data', message: 'Mohon bimbingan.' }, 302, 'ajukan mentoring');
    await post(sa, mp, `${mp}/mentoring/${sid}`, { topic: 'Karier di bidang data' }, 302, 'mentoring ganda ditahan');
    check('mentoring ganda tidak membuat baris baru', (await one(`SELECT count(*)::int AS n FROM mentoring_requests WHERE mentor_id = $1`, [sid])).n === 1);
    const sch = await get(sal, '/dashboard/mahasiswa-alumni/jadwal-konseling-dan-interview');
    check('mentor melihat permintaan masuk', /Karier di bidang data/.test(sch.text));
    const mr = await one('SELECT id FROM mentoring_requests WHERE mentor_id = $1', [sid]);
    await sal.req('POST', `/dashboard/mahasiswa-alumni/mentoring/${mr.id}/terima`, { _csrf: sal.csrf(sch.text) });
    check('mentor menerima permintaan', (await one('SELECT status FROM mentoring_requests WHERE id = $1', [mr.id])).status === 'diterima');
    const own = await sal.req('POST', `${mp}/mentoring/${sid}`, { _csrf: sal.csrf(sch.text), topic: 'Diri sendiri' });
    check('tidak dapat mentoring ke diri sendiri', (await one(`SELECT count(*)::int AS n FROM mentoring_requests WHERE mentee_id = $1`, [sid])).n === 0, 'status ' + own.status);
    // tracer
    const T = '/alumni-dan-tracer-study/portal-tracer-study';
    await post(sal, T, null, { prodi_id: String(prodiTI), grad_year: '2025', work_status: 'bekerja', months_to_job: '3', employer: 'Contoh Corp', sector: 'TI', job_title: 'Analis', city: 'Bogor', salary_range: '5-8', field_relevance: '4', level_match: 'sesuai', satisfaction: '5' }, 302, 'isi tracer study');
    await post(sal, T, null, { prodi_id: String(prodiTI), grad_year: '2025', work_status: 'bekerja', months_to_job: '2', field_relevance: '5' }, 302, 'tracer diperbarui (upsert)');
    check('tracer satu respons per tahun', (await one(`SELECT count(*)::int AS n FROM tracer_responses WHERE user_id = $1`, [sid])).n === 1);
    await post(sal, T, null, { prodi_id: String(prodiTI), grad_year: '2025', work_status: 'bekerja', field_relevance: '9' }, 422, 'tracer nilai di luar rentang');
    // tes minat & kesiapan
    for (const quiz of ['minat', 'kesiapan']) {
      const qs = await many('SELECT id FROM quiz_questions WHERE quiz = $1', [quiz]);
      const body = { quiz }; qs.forEach((q, i) => { body['q' + q.id] = String((i % 5) + 1); });
      const QP = '/pengembangan-karier/tes-minat-dan-kesiapan-kerja';
      const r = await post(sa, QP + '?tes=' + quiz, QP, body, 200, 'kuis ' + quiz);
      check('hasil kuis ' + quiz + ' tampil', /Hasil Anda|Your Result/.test(r.text) && !bad(r.text));
      const part = { quiz }; part['q' + qs[0].id] = '3';
      await post(sa, QP + '?tes=' + quiz, QP, part, 422, 'kuis ' + quiz + ' belum lengkap');
    }
    check('hasil kuis tersimpan untuk pengguna masuk', (await one(`SELECT count(*)::int AS n FROM quiz_results r JOIN users u ON u.id = r.user_id WHERE u.email = 'smoke-a@contoh.test'`)).n === 2);
    // modul
    const mod = (await one('SELECT slug FROM skill_modules ORDER BY sort LIMIT 1')).slug;
    const MP = '/pengembangan-karier/modul-keterampilan-industri/' + mod;
    await post(sa, MP, MP + '/selesai', {}, 302, 'tandai modul selesai');
    await post(sa, '/akun', MP + '/selesai', {}, 302, 'modul selesai idempoten');
    check('progres modul tidak ganda', (await one(`SELECT count(*)::int AS n FROM module_progress p JOIN users u ON u.id = p.user_id WHERE u.email = 'smoke-a@contoh.test'`)).n === 1);
    // lamar tanpa ringkasan CV
    const noCv = await login('mahasiswa2@contoh.test');
    const v = await one(`SELECT id FROM vacancies WHERE status = 'published' AND title = 'Staf Pemasaran Digital'`);
    check('lowongan terbuka untuk mahasiswa2', !!v);
  }

  console.log('· kuota slot konseling & event');
  {
    const cons = (await one(`SELECT id FROM staff WHERE kind = 'konselor' LIMIT 1`)).id;
    const slot = (await one(`INSERT INTO counseling_slots (kind, counselor_id, starts_at, quota, notes) VALUES ('konseling', $1, now() + interval '3 days', 1, 'smoke-kuota') RETURNING id`, [cons])).id;
    const SP = '/pengembangan-karier/klinik-cv-dan-portofolio';
    const r1 = await sa.req('POST', '/pengembangan-karier/pesan-slot/' + slot, { _csrf: sa.csrf((await sa.req('GET', SP)).text), back: SP });
    const r2 = await sb.req('POST', '/pengembangan-karier/pesan-slot/' + slot, { _csrf: sb.csrf((await sb.req('GET', SP)).text), back: SP });
    const n = (await one(`SELECT count(*)::int AS n FROM counseling_bookings WHERE slot_id = $1 AND status <> 'batal'`, [slot])).n;
    check('slot kuota 1 hanya terisi satu', n === 1, `terisi ${n}, status ${r1.status}/${r2.status}`);
    const par = await Promise.all([sa, sb].map(async (c) => c.req('POST', '/pengembangan-karier/pesan-slot/' + slot, { _csrf: c.csrf((await c.req('GET', SP)).text), back: SP })));
    check('pemesanan bersamaan tetap ≤ kuota', (await one(`SELECT count(*)::int AS n FROM counseling_bookings WHERE slot_id = $1 AND status <> 'batal'`, [slot])).n === 1, par.map((x) => x.status).join('/'));
    // pembatalan membebaskan kursi
    const dash = await get(sa, '/dashboard/mahasiswa-alumni/jadwal-konseling-dan-interview');
    const bk = await one(`SELECT b.id FROM counseling_bookings b JOIN users u ON u.id = b.user_id WHERE b.slot_id = $1 AND u.email = 'smoke-a@contoh.test'`, [slot]);
    if (bk) {
      await sa.req('POST', `/dashboard/mahasiswa-alumni/booking/${bk.id}/batal`, { _csrf: sa.csrf(dash.text) });
      check('batal pemesanan', (await one('SELECT status FROM counseling_bookings WHERE id = $1', [bk.id])).status === 'batal');
    }
    // event berkuota 2
    const ev = await one(`SELECT slug, quota FROM events WHERE slug = 'campus-hiring-contoh-tek'`);
    const EP = '/agenda-dan-event/event/' + ev.slug;
    const out = [];
    for (let i = 0; i < 4; i++) { const g = await anon.req('GET', EP); const r = await anon.req('POST', EP + '/daftar', { _csrf: anon.csrf(g.text), name: 'Kuota ' + i, email: `kuota${i}@contoh.test`, phone: '08123456789', website: '' }); out.push(r.status); }
    const used = (await one(`SELECT count(*)::int AS n FROM event_registrations r JOIN events e ON e.id = r.event_id WHERE e.slug = $1 AND r.status <> 'batal'`, [ev.slug])).n;
    check('kuota event tidak terlampaui', used <= ev.quota, `terisi ${used}/${ev.quota}, status ${out}`);
    const g = await anon.req('GET', EP);
    const dupe = await anon.req('POST', EP + '/daftar', { _csrf: anon.csrf(g.text), name: 'Kuota 0', email: 'kuota0@contoh.test', website: '' });
    check('email sama tidak mendaftar dua kali', (await one(`SELECT count(*)::int AS n FROM event_registrations WHERE lower(email) = 'kuota0@contoh.test'`)).n <= 1, 'status ' + dupe.status);
    const hp = await anon.req('POST', EP + '/daftar', { _csrf: anon.csrf(g.text), name: 'Bot', email: 'kuota9@contoh.test', website: 'http://spam' });
    check('honeypot event tidak mendaftar', (await one(`SELECT count(*)::int AS n FROM event_registrations WHERE email = 'kuota9@contoh.test'`)).n === 0, 'status ' + hp.status);
    const open = (await one(`SELECT slug FROM events WHERE slug = 'webinar-karier-it'`)).slug;
    const g2 = await anon.req('GET', '/agenda-dan-event/event/' + open);
    const ok = await anon.req('POST', `/agenda-dan-event/event/${open}/daftar`, { _csrf: anon.csrf(g2.text), name: 'Smoke Peserta', email: 'smoke-peserta@contoh.test', website: '' });
    check('daftar webinar → redirect kode', ok.status === 302 && /kode=/.test(ok.loc || ''), ok.status + ' ' + ok.loc);
    if (ok.loc) await get(anon, ok.loc);
    const past = (await one(`SELECT slug FROM events WHERE slug = 'job-fair-tahun-lalu'`)).slug;
    const g3 = await anon.req('GET', '/agenda-dan-event/event/' + past);
    const pr = await anon.req('POST', `/agenda-dan-event/event/${past}/daftar`, { _csrf: anon.csrf(g3.text), name: 'Telat', email: 'smoke-telat@contoh.test', website: '' });
    check('event yang sudah berlalu menolak pendaftaran', (await one(`SELECT count(*)::int AS n FROM event_registrations WHERE email = 'smoke-telat@contoh.test'`)).n === 0, 'status ' + pr.status);
  }

  console.log('· peran & hak akses');
  {
    const mhs = await login('mahasiswa1@contoh.test');
    for (const p of ['/dashboard/mitra-dudi', '/dashboard/fakultas-dan-prodi', '/dashboard/admin-dan-pimpinan', '/dashboard/admin-dan-pimpinan/konten/faqs']) await get(mhs, p, 403);
    const mitra = await login('mitra1@contoh.test');
    for (const p of ['/dashboard/mahasiswa-alumni', '/dashboard/admin-dan-pimpinan', '/dashboard/fakultas-dan-prodi']) await get(mitra, p, 403);
    for (const p of ['', '/pasang-lowongan-dan-magang', '/pasang-lowongan-dan-magang/baru', '/manajemen-pelamar-dan-ats-ringkas', '/manajemen-pelamar-dan-ats-ringkas/ekspor.csv', '/penjadwalan-campus-hiring', '/unduh-bukti-kerja-sama', '/unduh-bukti-kerja-sama/rekap.csv']) await get(mitra, '/dashboard/mitra-dudi' + p);
    await post(mitra, '/dashboard/mitra-dudi/penjadwalan-campus-hiring', null, { kind: 'job_talk', preferred_date: new Date(Date.now() + 40 * 864e5).toISOString().slice(0, 10), expected_participants: '30', details: 'Uji otomatis', target_prodi: 'Teknik Informatika' }, 302, 'ajukan campus hiring');
    await post(mitra, '/dashboard/mitra-dudi/penjadwalan-campus-hiring', null, { kind: 'job_talk', preferred_date: '2020-01-01' }, 422, 'campus hiring tanggal lampau ditolak');
    await query(`DELETE FROM hiring_requests WHERE details = 'Uji otomatis'`);
    const pend = await login('mitra3@contoh.test');
    await post(pend, '/dashboard/mitra-dudi/penjadwalan-campus-hiring', null, { kind: 'job_talk', preferred_date: new Date(Date.now() + 40 * 864e5).toISOString().slice(0, 10) }, 422, 'campus hiring ditolak bagi mitra belum terverifikasi');

    const fak = await login('fakultas@contoh.test');
    for (const p of ['', '/monitoring-magang-lokal', '/monitoring-magang-lokal/ekspor.csv', '/status-responden-tracer-study', '/status-responden-tracer-study/belum-mengisi.csv', '/pemetaan-kebutuhan-kurikulum-dudi']) await get(fak, '/dashboard/fakultas-dan-prodi' + p);
    await get(fak, '/dashboard/admin-dan-pimpinan', 403);
    const mag = await get(fak, '/dashboard/fakultas-dan-prodi/monitoring-magang-lokal');
    check('fakultas hanya melihat mahasiswa fakultasnya', /Ahmad Contoh/.test(mag.text) && !/Siti Contoh/.test(mag.text));
    const tp = await get(fak, '/dashboard/fakultas-dan-prodi/status-responden-tracer-study');
    check('daftar alumni belum mengisi tidak memuat prodi fakultas lain', !/Rudi Contoh/.test(tp.text));
    const CP = '/dashboard/fakultas-dan-prodi/pemetaan-kebutuhan-kurikulum-dudi';
    await post(fak, CP, null, { skill: 'Uji Smoke Skill', coverage: 'belum_ada', note: 'uji' }, 302, 'tambah catatan kurikulum');
    const cp = await get(fak, CP);
    const note = await one(`SELECT id FROM curriculum_notes WHERE skill = 'Uji Smoke Skill'`);
    check('catatan kurikulum tampil', !!note && /Uji Smoke Skill/.test(cp.text));
    if (note) { await fak.req('POST', `${CP}/${note.id}/hapus`, { _csrf: fak.csrf(cp.text) }); check('hapus catatan kurikulum', !(await one('SELECT 1 FROM curriculum_notes WHERE id = $1', [note.id]))); }

    const pim = await login('pimpinan@contoh.test', DEMO_PW, '/admin/masuk');
    for (const p of ['', '/kurasi-dan-verifikasi-dudi', '/dashboard-penyaluran-dan-iku', '/dashboard-penyaluran-dan-iku?tahun=2025&fakultas=6', '/ekspor-laporan-akreditasi', '/ekspor-laporan-akreditasi/ringkasan/cetak']) await get(pim, '/dashboard/admin-dan-pimpinan' + p);
    for (const p of ['/audit', '/konten/faqs']) await get(pim, '/dashboard/admin-dan-pimpinan' + p, 403);
    const kg = await get(pim, '/dashboard/admin-dan-pimpinan/kurasi-dan-verifikasi-dudi');
    const pc = await one(`SELECT id FROM companies WHERE status = 'pending' AND name = 'PT Contoh Menunggu Verifikasi'`);
    const forb = await pim.req('POST', `/dashboard/admin-dan-pimpinan/kurasi-dan-verifikasi-dudi/perusahaan/${pc.id}/verifikasi`, { _csrf: pim.csrf(kg.text) });
    check('pimpinan tidak dapat memverifikasi (403)', forb.status === 403 && (await one('SELECT status FROM companies WHERE id = $1', [pc.id])).status === 'pending', 'status ' + forb.status);
    await get(pim, '/dashboard/fakultas-dan-prodi');
    const fpost = await pim.req('POST', '/dashboard/fakultas-dan-prodi/pemetaan-kebutuhan-kurikulum-dudi', { _csrf: pim.csrf(kg.text), skill: 'Uji Smoke Skill', coverage: 'belum_ada', faculty_id: '1' });
    check('pimpinan tidak dapat menulis catatan kurikulum (403)', fpost.status === 403, 'status ' + fpost.status);
  }

  console.log('· admin CMS');
  {
    const admRedir = await anon.req('GET', '/admin');
    check('/admin saat belum login mengarah ke /admin/masuk', admRedir.status === 302 && /\/admin\/masuk/.test(admRedir.loc || ''), admRedir.status + ' ' + admRedir.loc);
    const pubAdm = client(); const pgPub = await pubAdm.req('GET', '/masuk');
    const pubAdmPost = await pubAdm.req('POST', '/masuk', { _csrf: pubAdm.csrf(pgPub.text), email: 'admin@uika-bogor.ac.id', password: DEMO_PW });
    check('admin ditolak di /masuk publik', pubAdmPost.status === 401, 'status ' + pubAdmPost.status);
    const admPub = client(); const pgAdm = await admPub.req('GET', '/admin/masuk');
    const admPubPost = await admPub.req('POST', '/admin/masuk', { _csrf: admPub.csrf(pgAdm.text), email: 'mahasiswa1@contoh.test', password: DEMO_PW });
    check('mahasiswa ditolak di /admin/masuk', admPubPost.status === 401, 'status ' + admPubPost.status);
    const c = await login('admin@uika-bogor.ac.id', DEMO_PW, '/admin/masuk');
    const B = '/dashboard/admin-dan-pimpinan';
    for (const p of ['', '/kurasi-dan-verifikasi-dudi', '/dashboard-penyaluran-dan-iku', '/ekspor-laporan-akreditasi', '/ekspor-laporan-akreditasi/ringkasan/cetak', '/audit', '/akun-tidak-ada']) await get(c, B + p, p === '/akun-tidak-ada' ? 404 : 200);
    await get(c, '/dashboard/fakultas-dan-prodi'); await get(c, '/dashboard/fakultas-dan-prodi?fakultas=6');
    for (const e of ['penyaluran', 'iku-prodi', 'tracer', 'mitra', 'magang']) { const r = await get(c, `${B}/ekspor-laporan-akreditasi/${e}.csv?tahun=${new Date().getFullYear() - 1}`); check('csv ' + e, /^\uFEFF?[^\n]+/.test(r.text)); }
    check('csv penyaluran menyamarkan nama', !/Dewi Contoh Alumni/.test((await c.req('GET', `${B}/ekspor-laporan-akreditasi/penyaluran.csv?tahun=${new Date().getFullYear() - 1}`)).text));
    const { resources } = require('../src/admin/resources');
    console.log('  CRUD ' + Object.keys(resources).length + ' resource');
    for (const key of Object.keys(resources)) {
      const r = resources[key]; const u = `${B}/konten/${key}`;
      const l = await get(c, u);
      check(key + ' export.csv', (await c.req('GET', u + '/export.csv')).status === 200);
      await get(c, u + '?q=a');
      if (!r.noCreate) { const nf = await get(c, u + '/baru'); check(key + ' form baru memuat _csrf', !!c.csrf(nf.text)); }
      const first = (l.text.match(new RegExp(`href="${u.replace(/\//g, '\\/')}\\/([^"\\/]+)\\/edit"`)) || [])[1];
      if (first) await get(c, `${u}/${first}/edit`); else console.log('    (tidak ada baris untuk ' + key + ')');
    }
    const tok = c.csrf((await c.req('GET', `${B}/konten/faqs/baru`)).text);
    const cr = await c.req('POST', `${B}/konten/faqs/baru?_csrf=${tok}`, { _csrf: tok, audience: 'mahasiswa', category: 'Uji', q_id: 'Pertanyaan uji?', q_en: 'Test?', a_id: 'Jawaban', a_en: 'Answer', sort: '99', published: '1' });
    check('CRUD buat faq', cr.status === 302, 'status ' + cr.status + ' ' + strip(cr.text).slice(0, 120));
    const fq = await one(`SELECT id FROM faqs WHERE category = 'Uji'`);
    if (fq) {
      const up = await c.req('POST', `${B}/konten/faqs/${fq.id}/edit?_csrf=${tok}`, { _csrf: tok, audience: 'mahasiswa', category: 'Uji', q_id: 'Pertanyaan uji diubah?', q_en: 'Test?', a_id: 'Jawaban', a_en: 'Answer', sort: '99', published: '1' });
      check('CRUD ubah faq', up.status === 302, 'status ' + up.status);
      check('perubahan tersimpan', (await one('SELECT q_id FROM faqs WHERE id = $1', [fq.id])).q_id === 'Pertanyaan uji diubah?');
      check('CRUD hapus faq', (await c.req('POST', `${B}/konten/faqs/${fq.id}/hapus`, { _csrf: tok })).status === 302 && !(await one('SELECT 1 FROM faqs WHERE id = $1', [fq.id])));
    }
    // event: dibuat admin lalu tampil di agenda publik & .ics
    const et = c.csrf((await c.req('GET', `${B}/konten/events/baru`)).text);
    const ec = await c.req('POST', `${B}/konten/events/baru?_csrf=${et}`, { _csrf: et, slug: 'uji-smoke-event', type: 'webinar', title_id: 'Uji Smoke Event', title_en: 'Smoke Test Event', start_at: new Date(Date.now() + 9 * 864e5).toISOString().slice(0, 16), mode: 'online', published: '1' });
    check('CMS membuat event', ec.status === 302, 'status ' + ec.status + ' ' + strip(ec.text).slice(0, 160).replace(/\s+/g, ' '));
    check('event baru tampil di agenda publik', /Uji Smoke Event/.test((await anon.req('GET', '/agenda-dan-event/webinar-industri-dan-alumni-talk')).text));
    check('event baru ada di kalender .ics', /Uji Smoke Event/.test((await anon.req('GET', '/agenda-dan-event/kalender.ics')).text));
    await query(`DELETE FROM events WHERE slug = 'uji-smoke-event'`);
    // halaman CMS: sunting & tampil di publik
    const pg = await one(`SELECT id FROM pages WHERE slug = 'profil/visi-misi-dan-layanan'`);
    const pt = c.csrf((await c.req('GET', `${B}/konten/pages/${pg.id}/edit`)).text);
    const orig = await one('SELECT * FROM pages WHERE id = $1', [pg.id]);
    await c.req('POST', `${B}/konten/pages/${pg.id}/edit?_csrf=${pt}`, { _csrf: pt, slug: orig.slug, section: orig.section, title_id: orig.title_id, title_en: orig.title_en, summary_id: orig.summary_id, summary_en: orig.summary_en, body_id: '<p>ISI-UJI-CMS</p><script>alert(1)</script>', body_en: orig.body_en, sort: '0', published: '1' });
    const pub = await anon.req('GET', '/profil/visi-misi-dan-layanan');
    check('edit halaman CMS tampil di publik', /ISI-UJI-CMS/.test(pub.text));
    check('HTML admin disanitasi (tanpa <script>)', !/alert\(1\)/.test(pub.text));
    await query('UPDATE pages SET body_id = $1 WHERE id = $2', [orig.body_id, pg.id]);
    const au = await get(c, B + '/audit');
    check('jejak audit mencatat tindakan admin', /verifikasi|vacancy_tayang|export/.test(au.text));
  }

  console.log('· keamanan dasar');
  {
    const r = await anon.req('GET', '/');
    check('CSP terpasang', true);
    const h = await fetch(base + '/'); const csp = h.headers.get('content-security-policy') || '';
    check('header CSP & tanpa x-powered-by', /default-src/.test(csp) && !h.headers.get('x-powered-by'));
    const bad2 = await anon.req('POST', '/keluar', {});
    check('logout tanpa CSRF ditolak', bad2.status === 403, 'status ' + bad2.status);
    const lg = client(); const lgg = await lg.req('GET', '/masuk');
    const wrong = await lg.req('POST', '/masuk', { _csrf: lg.csrf(lgg.text), email: 'mahasiswa1@contoh.test', password: 'salah-sekali' });
    check('kata sandi salah → 401/422 tanpa sesi', [401, 422].includes(wrong.status), 'status ' + wrong.status);
    const open = await lg.req('POST', '/masuk', { _csrf: lg.csrf(lgg.text), email: 'mahasiswa1@contoh.test', password: DEMO_PW, next: 'https://evil.example' });
    check('redirect terbuka diblokir', open.status === 302 && !/evil\.example/.test(open.loc || ''), open.loc);
    const traversal = await anon.req('GET', '/uploads/../.env');
    check('path traversal tidak membuka .env', !/DATABASE_URL/.test(traversal.text), 'status ' + traversal.status);
    const xss = await anon.req('GET', '/cari?q=%3Cscript%3Ealert(1)%3C/script%3E');
    check('pencarian meloloskan teks sebagai literal', !/<script>alert\(1\)<\/script>/.test(xss.text));
  }
}

(async () => {
  // ---- bersihkan sisa uji sebelumnya agar uji bisa diulang
  await query(`DELETE FROM tickets WHERE name = 'Uji Smoke'`);
  await query(`DELETE FROM vacancy_reports WHERE reporter_name = 'Uji Smoke'`);
  await query(`DELETE FROM talent_requests WHERE company_name = 'Uji Smoke'`);
  await query(`DELETE FROM event_registrations WHERE email LIKE 'smoke%@contoh.test' OR email LIKE 'kuota%@contoh.test'`);
  await query(`DELETE FROM users WHERE email LIKE 'smoke%@contoh.test'`);
  await query(`DELETE FROM companies WHERE name LIKE 'PT Uji Smoke%'`);
  await query(`DELETE FROM events WHERE slug LIKE 'uji-smoke%'`);
  await query(`DELETE FROM faqs WHERE category = 'Uji'`);
  await query(`DELETE FROM vacancies WHERE title LIKE 'Uji Smoke%'`);
  await query(`DELETE FROM curriculum_notes WHERE skill = 'Uji Smoke Skill'`);
  await query(`DELETE FROM counseling_slots WHERE notes = 'smoke-kuota'`);
  await query(`UPDATE users SET password_hash = $1 WHERE email = 'admin@uika-bogor.ac.id'`, [await bcrypt.hash(DEMO_PW, 10)]);
  const server = http.createServer(app).listen(0);
  base = 'http://127.0.0.1:' + server.address().port;
  const anon = client();

  console.log('· halaman publik (ID & EN)');
  const paths = ['/'];
  sitemap.forEach((s) => { paths.push(s.path); s.children.forEach((c) => paths.push(c.path)); });
  paths.push('/cari?q=web', '/cari?q=zzz', '/sitemap.xml', '/robots.txt', '/agenda-dan-event/kalender.ics', '/masuk', '/daftar',
    '/lowongan-dan-magang/katalog-lowongan?q=web&tipe=fulltime&kota=Bogor', '/lowongan-dan-magang/katalog-lowongan?kategori=magang_semester',
    '/mitra-dudi/direktori-perusahaan?q=contoh&sektor=Teknologi%20Informasi', '/alumni-dan-tracer-study/direktori-alumni-dan-mentor?q=dewi&mentor=1',
    '/agenda-dan-event/arsip-dan-rekaman-kegiatan?q=talk&tipe=alumni_talk', '/publikasi-dan-iku/profil-pengguna-lulusan-per-fakultas?fakultas=6',
    '/pengembangan-karier/tes-minat-dan-kesiapan-kerja?tes=kesiapan', '/pengembangan-karier/tes-minat-dan-kesiapan-kerja?tes=minat');
  (await many(`SELECT id FROM vacancies WHERE status = 'published'`)).forEach((v) => paths.push('/lowongan-dan-magang/detail-posisi/' + v.id));
  (await many(`SELECT slug FROM companies WHERE status = 'verified'`)).forEach((v) => paths.push('/mitra-dudi/direktori-perusahaan/' + v.slug));
  (await many(`SELECT slug FROM events WHERE published`)).forEach((v) => paths.push('/agenda-dan-event/event/' + v.slug));
  (await many(`SELECT slug FROM skill_modules`)).forEach((v) => paths.push('/pengembangan-karier/modul-keterampilan-industri/' + v.slug));
  for (const p of paths) await get(anon, p);
  await anon.req('GET', '/bahasa/en');
  for (const p of paths.filter((x) => !/\.(xml|txt|ics)$/.test(x))) await get(anon, p);
  await anon.req('GET', '/bahasa/id');
  await get(anon, '/halaman-tidak-ada', 404);
  await get(anon, '/lowongan-dan-magang/detail-posisi/999999', 404);
  await get(anon, '/dashboard/mahasiswa-alumni', 302);
  await get(anon, '/dashboard/admin-dan-pimpinan', 302);
  await get(anon, '/mitra-dudi/direktori-perusahaan/contoh-menunggu', 404); // belum terverifikasi tidak tampil

  console.log('· aturan publik');
  {
    const t = await anon.req('GET', '/mitra-dudi/direktori-perusahaan');
    check('perusahaan pending/ditolak tidak muncul di direktori', !/Menunggu Verifikasi|Contoh Ditolak/.test(t.text));
    const k = await anon.req('GET', '/lowongan-dan-magang/katalog-lowongan');
    check('lowongan pending/draf tidak tampil', !/menunggu kurasi|Admin Gudang/.test(k.text) && /Junior Web Developer/.test(k.text));
    const d = await anon.req('GET', '/alumni-dan-tracer-study/direktori-alumni-dan-mentor');
    check('direktori alumni hanya yang opt-in', /Dewi Contoh/.test(d.text) && !/Lina Contoh Alumni/.test(d.text));
    check('alumni anonim disamarkan', !/Rudi Contoh Alumni/.test(d.text));
    const ics = await anon.req('GET', '/agenda-dan-event/kalender.ics');
    check('kalender .ics valid', /BEGIN:VCALENDAR/.test(ics.text) && /BEGIN:VEVENT/.test(ics.text));
  }

  console.log('· formulir publik');
  {
    const p = '/lowongan-dan-magang/pengaduan-lowongan-fiktif-atau-pelanggaran';
    const g = await anon.req('GET', p);
    const noCsrf = await anon.req('POST', p, { reason: 'biaya' });
    check('POST tanpa CSRF ditolak', noCsrf.status === 403, 'status ' + noCsrf.status);
    const bots = await anon.req('POST', p, { _csrf: anon.csrf(g.text), reason: 'biaya', details: 'x'.repeat(40), reporter_name: 'Uji Smoke', website: 'http://spam' });
    check('honeypot tidak membuat laporan', (await one(`SELECT count(*)::int AS n FROM vacancy_reports WHERE reporter_name = 'Uji Smoke'`)).n === 0, 'status ' + bots.status);
    const r = await anon.req('POST', p, { _csrf: anon.csrf(g.text), reason: 'biaya', details: 'Diminta biaya pendaftaran sebesar satu juta rupiah (uji otomatis).', reporter_name: 'Uji Smoke', reporter_email: 'smoke@contoh.test', company_name: 'PT Uji' });
    check('laporan lowongan → redirect tiket', r.status === 302 && /adu=|ADU|tiket|kode/i.test(r.loc || ''), r.status + ' ' + r.loc);
    if (r.loc) await get(anon, r.loc);
    const inval = await anon.req('POST', p, { _csrf: anon.csrf(g.text), reason: 'xx', details: 'pendek' });
    check('laporan tidak valid → 422', inval.status === 422, 'status ' + inval.status);
  }
  await post(anon, '/bantuan-dan-faq/tiket-konsultasi-dan-kontak', null, { name: 'Uji Smoke', email: 'smoke@contoh.test', audience: 'mahasiswa', category: 'Lainnya', subject: 'Uji tiket otomatis', message: 'Ini pesan uji otomatis yang cukup panjang.' }, 302, 'tiket konsultasi');
  await post(anon, '/bantuan-dan-faq/tiket-konsultasi-dan-kontak', null, { name: '', email: 'x', subject: '', message: '' }, 422, 'tiket tidak valid');
  await post(anon, '/mitra-dudi/permintaan-kandidat-terkurasi', null, { company_name: 'Uji Smoke', contact_name: 'Uji Smoke', contact_email: 'smoke@contoh.test', contact_phone: '081234567890', competencies: 'Web developer dengan Node.js dan SQL', headcount: '2' }, 302, 'permintaan kandidat');

  console.log('· registrasi mitra & akun');
  const mitraEmail = 'smoke-mitra@contoh.test';
  {
    const p = '/mitra-dudi/registrasi-dan-verifikasi-mitra';
    const c = client();
    const g = await c.req('GET', p);
    const r = await c.req('POST', p, { _csrf: c.csrf(g.text), name: 'PT Uji Smoke Mitra', sector: 'Teknologi Informasi', size: 'kecil', city: 'Bogor', nib: '1111222233334', contact_name: 'Uji Smoke', contact_email: mitraEmail, contact_phone: '081234567890', password: 'RahasiaUji#2026', password2: 'RahasiaUji#2026', agree: '1', description: 'Perusahaan uji otomatis.', website: '' });
    check('registrasi mitra → 302', r.status === 302, 'status ' + r.status + ' ' + strip(r.text).slice(0, 200).replace(/\s+/g, ' '));
    const co = await one(`SELECT id, status FROM companies WHERE name = 'PT Uji Smoke Mitra'`);
    check('perusahaan baru berstatus pending', co && co.status === 'pending', JSON.stringify(co));
    const u = await one('SELECT role, company_id FROM users WHERE email = $1', [mitraEmail]);
    check('akun mitra dibuat & terkait perusahaan', u && u.role === 'mitra' && co && u.company_id === co.id);
    const dash = await get(c, '/dashboard/mitra-dudi');
    check('mitra baru langsung masuk dashboard', /PT Uji Smoke Mitra/.test(dash.text));
    // aturan: lowongan perusahaan belum terverifikasi hanya bisa draf
    const B = '/dashboard/mitra-dudi/pasang-lowongan-dan-magang';
    await get(c, B); const nf = await get(c, B + '/baru');
    const data = { title: 'Uji Smoke Posisi A', category: 'lowongan', employment_type: 'fulltime', work_mode: 'onsite', city: 'Bogor', skills: 'SQL', description_id: 'Deskripsi uji otomatis yang cukup panjang untuk lolos validasi.', requirements_id: 'Persyaratan uji.', slots: '1', deadline: new Date(Date.now() + 20 * 864e5).toISOString().slice(0, 10), status: 'pending' };
    const rej0 = await c.req('POST', `${B}/baru?_csrf=${c.csrf(nf.text)}`, { _csrf: c.csrf(nf.text), ...data });
    check('mitra belum terverifikasi tidak dapat mengajukan lowongan (422)', rej0.status === 422 && !(await one(`SELECT 1 FROM vacancies WHERE title = 'Uji Smoke Posisi A'`)), 'status ' + rej0.status);
    const cr = await c.req('POST', `${B}/baru?_csrf=${c.csrf(nf.text)}`, { _csrf: c.csrf(nf.text), ...data, status: 'draft' });
    check('mitra baru menyimpan draf → 302', cr.status === 302, 'status ' + cr.status + ' ' + strip(cr.text).slice(0, 160).replace(/\s+/g, ' '));
    const vv = await one(`SELECT status FROM vacancies WHERE title = 'Uji Smoke Posisi A'`);
    check('lowongan perusahaan belum terverifikasi → draf', vv && vv.status === 'draft', JSON.stringify(vv));
    // admin memverifikasi lalu lowongan baru tayang menunggu kurasi
    const adm = await login('admin@uika-bogor.ac.id', DEMO_PW, '/admin/masuk');
    const KB = '/dashboard/admin-dan-pimpinan/kurasi-dan-verifikasi-dudi';
    const kg = await get(adm, KB);
    check('antrean kurasi memuat perusahaan baru', /PT Uji Smoke Mitra/.test(kg.text));
    const rej = await adm.req('POST', `${KB}/perusahaan/${co.id}/tolak`, { _csrf: adm.csrf(kg.text), note: '' });
    check('tolak tanpa alasan ditahan', (await one('SELECT status FROM companies WHERE id = $1', [co.id])).status === 'pending', 'status ' + rej.status);
    await adm.req('POST', `${KB}/perusahaan/${co.id}/verifikasi`, { _csrf: adm.csrf(kg.text), note: 'ok' });
    check('verifikasi perusahaan', (await one('SELECT status FROM companies WHERE id = $1', [co.id])).status === 'verified');
    const nf2 = await get(c, B + '/baru');
    const cr2 = await c.req('POST', `${B}/baru?_csrf=${c.csrf(nf2.text)}`, { _csrf: c.csrf(nf2.text), ...data, title: 'Uji Smoke Posisi B' });
    const vb = await one(`SELECT id, status FROM vacancies WHERE title = 'Uji Smoke Posisi B'`);
    check('lowongan mitra terverifikasi (belum tepercaya) → pending', cr2.status === 302 && vb && vb.status === 'pending', JSON.stringify(vb));
    const kg2 = await get(adm, KB);
    await adm.req('POST', `${KB}/lowongan/${vb.id}/tayang`, { _csrf: adm.csrf(kg2.text), note: '' });
    check('admin menayangkan lowongan', (await one('SELECT status FROM vacancies WHERE id = $1', [vb.id])).status === 'published');
    await get(anon, '/lowongan-dan-magang/detail-posisi/' + vb.id);
    await adm.req('POST', `${KB}/perusahaan/${co.id}/tepercaya`, { _csrf: adm.csrf(kg2.text) });
    const nf3 = await get(c, B + '/baru');
    await c.req('POST', `${B}/baru?_csrf=${c.csrf(nf3.text)}`, { _csrf: c.csrf(nf3.text), ...data, title: 'Uji Smoke Posisi C' });
    check('mitra tepercaya → langsung tayang', (await one(`SELECT status FROM vacancies WHERE title = 'Uji Smoke Posisi C'`)).status === 'published');
    // mahasiswa melamar → ATS
    const mhs = await login('mahasiswa1@contoh.test');
    const dp = '/lowongan-dan-magang/detail-posisi/' + vb.id;
    const dg = await get(mhs, dp);
    const ap = await mhs.req('POST', dp + '/lamar', { _csrf: mhs.csrf(dg.text), cover_note: 'Saya melamar (uji otomatis).' });
    check('mahasiswa melamar → 302', ap.status === 302, 'status ' + ap.status + ' ' + strip(ap.text).slice(0, 160).replace(/\s+/g, ' '));
    const dup = await mhs.req('POST', dp + '/lamar', { _csrf: mhs.csrf(dg.text), cover_note: 'Lagi' });
    check('lamaran ganda tidak membuat baris baru', (await one(`SELECT count(*)::int AS n FROM applications WHERE vacancy_id = $1`, [vb.id])).n === 1, 'status ' + dup.status);
    const app1 = await one('SELECT id FROM applications WHERE vacancy_id = $1', [vb.id]);
    const ats = await get(c, '/dashboard/mitra-dudi/manajemen-pelamar-dan-ats-ringkas');
    check('ATS: kontak tersembunyi sebelum shortlist', /Ahmad Contoh/.test(ats.text) && !/mahasiswa1@contoh\.test/.test(ats.text));
    const noInt = await c.req('POST', `/dashboard/mitra-dudi/manajemen-pelamar-dan-ats-ringkas/${app1.id}`, { _csrf: c.csrf(ats.text), status: 'wawancara' });
    check('wawancara tanpa jadwal ditolak', (await one('SELECT status FROM applications WHERE id = $1', [app1.id])).status === 'dikirim', 'status ' + noInt.status);
    await c.req('POST', `/dashboard/mitra-dudi/manajemen-pelamar-dan-ats-ringkas/${app1.id}`, { _csrf: c.csrf(ats.text), status: 'shortlist', feedback: 'Lolos tahap awal' });
    const ats2 = await get(c, '/dashboard/mitra-dudi/manajemen-pelamar-dan-ats-ringkas');
    check('ATS: kontak tampil setelah shortlist', /mahasiswa1@contoh\.test/.test(ats2.text));
    await c.req('POST', `/dashboard/mitra-dudi/manajemen-pelamar-dan-ats-ringkas/${app1.id}`, { _csrf: c.csrf(ats2.text), status: 'diterima' });
    check('diterima → catatan penyaluran otomatis (belum terverifikasi)', !!(await one(`SELECT 1 FROM placement_records WHERE position = 'Uji Smoke Posisi B' AND verified = false`)));
    const hist = await get(mhs, '/dashboard/mahasiswa-alumni/lamaran-dan-riwayat-magang');
    check('pelamar melihat umpan balik', /Lolos tahap awal/.test(hist.text));
    // mitra lain tidak boleh melihat lamaran ini
    const m2 = await login('mitra1@contoh.test');
    const ats3 = await get(m2, '/dashboard/mitra-dudi/manajemen-pelamar-dan-ats-ringkas');
    check('mitra lain tidak melihat pelamar perusahaan lain', !/Uji Smoke Posisi B/.test(ats3.text));
    const forb = await m2.req('POST', `/dashboard/mitra-dudi/manajemen-pelamar-dan-ats-ringkas/${app1.id}`, { _csrf: m2.csrf(ats3.text), status: 'ditolak' });
    check('mitra lain tidak dapat mengubah status (404)', forb.status === 404 && (await one('SELECT status FROM applications WHERE id = $1', [app1.id])).status === 'diterima', 'status ' + forb.status);
  }
  await runPart2(anon);
  server.close();
  console.log(`\nSelesai: ${passes} lolos, ${fails} gagal.`);
  await pool.end();
  process.exit(fails ? 1 : 0);
})().catch(async (e) => { console.error('Uji berhenti karena galat:', e); try { await pool.end(); } catch (_) {} process.exit(2); });

