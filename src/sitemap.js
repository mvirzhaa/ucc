// Sumber tunggal struktur situs UCC. Dipakai untuk menu, breadcrumb, halaman hub, sitemap.xml.
// title/desc: [Indonesia, English]
const S = (path, id, en, did, den) => ({ path, title: [id, en], desc: [did, den] });
const P = '';
module.exports = [
  {
    path: '/profil', title: ['Profil', 'Profile'],
    desc: ['Mengenal UCC: layanan, tim konselor, perlindungan data, dan tata kelola kerja sama.', 'About UCC: services, career counsellors, data protection and partnership governance.'],
    children: [
      S('/profil/visi-misi-dan-layanan', 'Visi, Misi & Layanan', 'Vision, Mission & Services', 'Arah dan ragam layanan Unit Career Center.', 'Direction and range of Career Center services.'),
      S('/profil/tim-dan-konselor-karier', 'Tim & Konselor Karier', 'Team & Career Counsellors', 'Pimpinan, staf, dan konselor karier UCC.', 'UCC leaders, staff and career counsellors.'),
      S('/profil/kebijakan-privasi-dan-perlindungan-data', 'Kebijakan Privasi & Perlindungan Data', 'Privacy Policy & Data Protection', 'Cara kami melindungi data mahasiswa, alumni, dan mitra.', 'How we protect student, alumni and partner data.'),
      S('/profil/tata-kelola-kerja-sama-dudi', 'Tata Kelola Kerja Sama DUDI', 'Industry Partnership Governance', 'Aturan verifikasi, etika rekrutmen, dan kerja sama dengan dunia usaha.', 'Verification, recruitment ethics and industry partnership rules.'),
    ],
  },
  {
    path: '/lowongan-dan-magang', title: ['Lowongan & Magang', 'Jobs & Internships'],
    desc: ['Lowongan kerja dan magang terkurasi dari mitra DUDI yang terverifikasi.', 'Curated jobs and internships from verified industry partners.'],
    children: [
      S('/lowongan-dan-magang/katalog-lowongan', 'Katalog Lowongan', 'Job Catalogue', 'Cari lowongan: full-time, part-time, kontrak, remote, kota, dan fakultas.', 'Search jobs: full-time, part-time, contract, remote, city and faculty.'),
      S('/lowongan-dan-magang/magang-lokal', 'Magang Lokal', 'Local Internships', 'Magang semester/MBKM, magang riset, dan proyek industri lokal.', 'Semester/MBKM internships, research internships and local industry projects.'),
      S('/lowongan-dan-magang/detail-posisi', 'Detail Posisi', 'Position Details', 'Cara membaca detail posisi dan posisi terbaru.', 'How to read position details and the latest positions.'),
      S('/lowongan-dan-magang/panduan-melamar-dan-etika-rekrutmen', 'Panduan Melamar & Etika Rekrutmen', 'Application Guide & Recruitment Ethics', 'Langkah melamar dan hak Anda sebagai pelamar.', 'How to apply and your rights as a candidate.'),
      S('/lowongan-dan-magang/pengaduan-lowongan-fiktif-atau-pelanggaran', 'Pengaduan Lowongan Fiktif atau Pelanggaran', 'Report Fake Vacancies or Violations', 'Laporkan lowongan mencurigakan atau pelanggaran etika rekrutmen.', 'Report suspicious vacancies or recruitment ethics violations.'),
    ],
  },
  {
    path: '/mitra-dudi', title: ['Mitra DUDI', 'Industry Partners'],
    desc: ['Direktori perusahaan mitra, pendaftaran, paket rekrutmen, dan permintaan kandidat.', 'Partner directory, registration, recruitment packages and candidate requests.'],
    children: [
      S('/mitra-dudi/direktori-perusahaan', 'Direktori Perusahaan', 'Company Directory', 'Profil industri, sektor, skala, dan riwayat rekrutmen.', 'Industry profile, sector, size and hiring history.'),
      S('/mitra-dudi/registrasi-dan-verifikasi-mitra', 'Registrasi & Verifikasi Mitra', 'Partner Registration & Verification', 'Daftarkan perusahaan Anda; kami verifikasi sebelum lowongan tayang.', 'Register your company; we verify before vacancies go live.'),
      S('/mitra-dudi/paket-rekrutmen-dan-branding', 'Paket Rekrutmen & Branding', 'Recruitment & Branding Packages', 'Campus hiring, job talk, dan booth career fair.', 'Campus hiring, job talks and career fair booths.'),
      S('/mitra-dudi/permintaan-kandidat-terkurasi', 'Permintaan Kandidat Terkurasi', 'Curated Candidate Request', 'Ajukan kebutuhan talenta per prodi dan kompetensi.', 'Request talent by programme and competency.'),
      S('/mitra-dudi/testimoni-pengguna-lulusan', 'Testimoni Pengguna Lulusan', 'Graduate Employer Testimonials', 'Kesan perusahaan terhadap lulusan UIKA.', 'Employers’ impressions of UIKA graduates.'),
    ],
  },
  {
    path: '/alumni-dan-tracer-study', title: ['Alumni & Tracer Study', 'Alumni & Tracer Study'],
    desc: ['Portal tracer study, direktori alumni dan mentor, jejaring, wirausaha, dan cerita sukses.', 'Tracer study portal, alumni and mentor directory, networks, entrepreneurship and success stories.'],
    children: [
      S('/alumni-dan-tracer-study/portal-tracer-study', 'Portal Tracer Study', 'Tracer Study Portal', 'Survei kelulusan: masa tunggu kerja dan kesesuaian bidang.', 'Graduate survey: time to first job and field relevance.'),
      S('/alumni-dan-tracer-study/direktori-alumni-dan-mentor', 'Direktori Alumni & Mentor', 'Alumni & Mentor Directory', 'Hanya alumni yang memberi izin (opt-in).', 'Only alumni who opted in.'),
      S('/alumni-dan-tracer-study/jejaring-ikatan-alumni-dan-bab-wilayah', 'Jejaring Ikatan Alumni & Bab Wilayah', 'Alumni Association & Regional Chapters', 'Ikatan alumni dan bab di berbagai wilayah.', 'Alumni association and regional chapters.'),
      S('/alumni-dan-tracer-study/alumni-entrepreneurship-dan-umkm', 'Alumni Entrepreneurship & UMKM', 'Alumni Entrepreneurship & MSMEs', 'Usaha yang dirintis alumni.', 'Businesses founded by alumni.'),
      S('/alumni-dan-tracer-study/jejak-karier-dan-cerita-sukses', 'Jejak Karier & Cerita Sukses', 'Career Paths & Success Stories', 'Perjalanan karier alumni.', 'Alumni career journeys.'),
    ],
  },
  {
    path: '/pengembangan-karier', title: ['Pengembangan Karier', 'Career Development'],
    desc: ['Klinik CV, simulasi wawancara, tes minat, modul keterampilan, dan template.', 'CV clinic, interview simulation, interest test, skills modules and templates.'],
    children: [
      S('/pengembangan-karier/klinik-cv-dan-portofolio', 'Klinik CV & Portofolio', 'CV & Portfolio Clinic', 'Konsultasi dan review CV bersama konselor.', 'CV consultation and review with counsellors.'),
      S('/pengembangan-karier/simulasi-wawancara-dan-asesmen', 'Simulasi Wawancara & Asesmen', 'Interview Simulation & Assessment', 'Latihan wawancara dan bank pertanyaan.', 'Interview practice and question bank.'),
      S('/pengembangan-karier/tes-minat-dan-kesiapan-kerja', 'Tes Minat & Kesiapan Kerja', 'Interest & Work-readiness Test', 'Kenali minat karier dan ukur kesiapan kerja.', 'Discover career interests and measure work readiness.'),
      S('/pengembangan-karier/modul-keterampilan-industri', 'Modul Keterampilan Industri', 'Industry Skills Modules', 'Soft skills, literasi digital, dan etika kerja.', 'Soft skills, digital literacy and work ethics.'),
      S('/pengembangan-karier/bank-template-dan-panduan', 'Bank Template & Panduan', 'Template & Guide Bank', 'Template CV, surat lamaran, dan panduan karier.', 'CV and cover letter templates and career guides.'),
    ],
  },
  {
    path: '/agenda-dan-event', title: ['Agenda & Event', 'Agenda & Events'],
    desc: ['Career expo, campus hiring, webinar industri, dan arsip kegiatan.', 'Career expos, campus hiring, industry webinars and activity archive.'],
    children: [
      S('/agenda-dan-event/career-expo-dan-job-fair', 'Career Expo & Job Fair', 'Career Expo & Job Fair', 'Bursa kerja kampus.', 'Campus job fairs.'),
      S('/agenda-dan-event/campus-hiring-dan-walk-in-interview', 'Campus Hiring & Walk-in Interview', 'Campus Hiring & Walk-in Interview', 'Rekrutmen langsung di kampus.', 'On-campus direct recruitment.'),
      S('/agenda-dan-event/webinar-industri-dan-alumni-talk', 'Webinar Industri & Alumni Talk', 'Industry Webinars & Alumni Talks', 'Belajar dari praktisi dan alumni.', 'Learn from practitioners and alumni.'),
      S('/agenda-dan-event/arsip-dan-rekaman-kegiatan', 'Arsip & Rekaman Kegiatan', 'Activity Archive & Recordings', 'Kegiatan yang telah berlangsung.', 'Past activities.'),
    ],
  },
  {
    path: '/publikasi-dan-iku', title: ['Publikasi & IKU', 'Publications & KPIs'],
    desc: ['Laporan tracer study, kebekerjaan, bukti penyaluran, dan tren pasar kerja.', 'Tracer study and employability reports, placement evidence and job-market trends.'],
    children: [
      S('/publikasi-dan-iku/laporan-tracer-study-dan-kebekerjaan', 'Laporan Tracer Study & Kebekerjaan', 'Tracer Study & Employability Reports', 'Ringkasan dan dokumen laporan.', 'Summaries and report documents.'),
      S('/publikasi-dan-iku/profil-pengguna-lulusan-per-fakultas', 'Profil Pengguna Lulusan per Fakultas', 'Graduate Employer Profile by Faculty', 'Siapa yang mempekerjakan lulusan kami.', 'Who employs our graduates.'),
      S('/publikasi-dan-iku/repositori-bukti-penyaluran', 'Repositori Bukti Penyaluran', 'Placement Evidence Repository', 'Berita acara, MoU/MoA rekrutmen, dan rekap magang.', 'Minutes, recruitment MoU/MoA and internship summaries.'),
      S('/publikasi-dan-iku/infografis-tren-pasar-kerja', 'Infografis Tren Pasar Kerja', 'Job Market Trend Infographics', 'Tren lowongan berdasarkan sektor dan jenis.', 'Vacancy trends by sector and type.'),
    ],
  },
  {
    path: '/bantuan-dan-faq', title: ['Bantuan & FAQ', 'Help & FAQ'],
    desc: ['Pertanyaan umum untuk mahasiswa, alumni, dan mitra, serta tiket konsultasi.', 'Common questions for students, alumni and partners, plus consultation tickets.'],
    children: [
      S('/bantuan-dan-faq/faq-mahasiswa-dan-alumni', 'FAQ Mahasiswa & Alumni', 'Student & Alumni FAQ', 'Pertanyaan yang sering diajukan.', 'Frequently asked questions.'),
      S('/bantuan-dan-faq/faq-mitra-dudi', 'FAQ Mitra DUDI', 'Industry Partner FAQ', 'Pertanyaan khusus mitra dunia usaha.', 'Questions specific to industry partners.'),
      S('/bantuan-dan-faq/tiket-konsultasi-dan-kontak', 'Tiket Konsultasi & Kontak', 'Consultation Ticket & Contact', 'Hubungi kami dan lacak tiket.', 'Contact us and track your ticket.'),
    ],
  },
];
