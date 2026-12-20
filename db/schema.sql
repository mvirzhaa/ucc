-- =====================================================================
-- Skema database UCC UIKA (Unit Career Center) - PostgreSQL
-- Idempoten: aman dijalankan berulang kali (npm run migrate)
-- =====================================================================

CREATE TABLE IF NOT EXISTS faculties (
  id SERIAL PRIMARY KEY,
  code VARCHAR(20) UNIQUE,
  name_id TEXT NOT NULL,
  name_en TEXT
);

CREATE TABLE IF NOT EXISTS prodi (
  id SERIAL PRIMARY KEY,
  faculty_id INT NOT NULL REFERENCES faculties(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  level TEXT NOT NULL DEFAULT 'S1',
  UNIQUE (faculty_id, name)
);

-- Jumlah lulusan resmi per prodi per tahun: penyebut untuk tingkat respons tracer study & IKU
CREATE TABLE IF NOT EXISTS graduate_counts (
  id SERIAL PRIMARY KEY,
  prodi_id INT NOT NULL REFERENCES prodi(id) ON DELETE CASCADE,
  grad_year INT NOT NULL,
  graduates INT NOT NULL CHECK (graduates >= 0),
  UNIQUE (prodi_id, grad_year)
);

CREATE TABLE IF NOT EXISTS companies (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  sector TEXT,
  size TEXT CHECK (size IN ('mikro','kecil','menengah','besar')),
  city TEXT,
  website TEXT,
  logo TEXT,
  description_id TEXT,
  description_en TEXT,
  contact_name TEXT,
  contact_email TEXT,
  contact_phone TEXT,
  nib TEXT,                                          -- nomor induk berusaha (identitas badan usaha)
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','verified','rejected','suspended')),
  trusted BOOLEAN NOT NULL DEFAULT false,            -- mitra tepercaya: lowongan langsung tayang
  verification_note TEXT,
  verified_at TIMESTAMPTZ,
  verified_by INT,
  show_in_directory BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin','pimpinan','fakultas','mitra','mahasiswa')),
  nim TEXT,
  phone TEXT,
  faculty_id INT REFERENCES faculties(id) ON DELETE SET NULL,
  prodi_id INT REFERENCES prodi(id) ON DELETE SET NULL,
  grad_year INT,
  is_alumni BOOLEAN NOT NULL DEFAULT false,
  company_id INT REFERENCES companies(id) ON DELETE SET NULL,
  active BOOLEAN NOT NULL DEFAULT true,
  last_login TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS users_email_lower_idx ON users (lower(email));

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value_id TEXT,
  value_en TEXT
);

CREATE TABLE IF NOT EXISTS pages (
  id SERIAL PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  section TEXT,
  title_id TEXT NOT NULL,
  title_en TEXT,
  summary_id TEXT,
  summary_en TEXT,
  body_id TEXT,
  body_en TEXT,
  image TEXT,
  sort INT NOT NULL DEFAULT 0,
  published BOOLEAN NOT NULL DEFAULT true,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS staff (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'konselor' CHECK (kind IN ('pimpinan','staf','konselor')),
  position_id TEXT,
  position_en TEXT,
  specialization TEXT,
  email TEXT,
  photo TEXT,
  bio_id TEXT,
  bio_en TEXT,
  sort INT NOT NULL DEFAULT 0,
  published BOOLEAN NOT NULL DEFAULT true
);

-- ---------------------------------------------------------------- Lowongan & magang
CREATE TABLE IF NOT EXISTS vacancies (
  id SERIAL PRIMARY KEY,
  company_id INT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'lowongan' CHECK (category IN ('lowongan','magang_semester','magang_riset','proyek_industri')),
  employment_type TEXT NOT NULL DEFAULT 'fulltime' CHECK (employment_type IN ('fulltime','parttime','contract','internship')),
  work_mode TEXT NOT NULL DEFAULT 'onsite' CHECK (work_mode IN ('onsite','hybrid','remote')),
  city TEXT,
  faculty_id INT REFERENCES faculties(id) ON DELETE SET NULL,
  target_prodi TEXT,
  skills TEXT,                                       -- dipisah koma
  description_id TEXT,
  description_en TEXT,
  requirements_id TEXT,
  requirements_en TEXT,
  benefits TEXT,
  salary_min NUMERIC,
  salary_max NUMERIC,
  show_salary BOOLEAN NOT NULL DEFAULT false,
  slots INT NOT NULL DEFAULT 1,
  deadline DATE,
  apply_url TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('draft','pending','published','closed','rejected')),
  review_note TEXT,
  published_at TIMESTAMPTZ,
  created_by INT REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS vacancies_status_idx ON vacancies (status, deadline);

CREATE TABLE IF NOT EXISTS applications (
  id SERIAL PRIMARY KEY,
  vacancy_id INT NOT NULL REFERENCES vacancies(id) ON DELETE CASCADE,
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'dikirim' CHECK (status IN ('dikirim','ditinjau','shortlist','wawancara','diterima','ditolak','ditarik')),
  cover_note TEXT,
  company_note TEXT,                                 -- catatan internal mitra (tidak tampil ke pelamar)
  feedback TEXT,                                     -- umpan balik yang boleh dilihat pelamar
  interview_at TIMESTAMPTZ,
  interview_mode TEXT,
  interview_location TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (vacancy_id, user_id)
);

CREATE TABLE IF NOT EXISTS vacancy_reports (
  id SERIAL PRIMARY KEY,
  ticket_code TEXT NOT NULL UNIQUE,
  vacancy_id INT REFERENCES vacancies(id) ON DELETE SET NULL,
  company_name TEXT,
  reason TEXT NOT NULL CHECK (reason IN ('fiktif','biaya','data_pribadi','diskriminasi','penipuan','lainnya')),
  details TEXT NOT NULL,
  evidence_url TEXT,
  reporter_name TEXT,
  reporter_email TEXT,
  status TEXT NOT NULL DEFAULT 'baru' CHECK (status IN ('baru','ditinjau','terbukti','tidak_terbukti','selesai')),
  admin_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS internships (
  id SERIAL PRIMARY KEY,
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  company_id INT REFERENCES companies(id) ON DELETE SET NULL,
  vacancy_id INT REFERENCES vacancies(id) ON DELETE SET NULL,
  company_name TEXT,
  scheme TEXT NOT NULL DEFAULT 'semester' CHECK (scheme IN ('mbkm','semester','riset','proyek')),
  start_date DATE,
  end_date DATE,
  status TEXT NOT NULL DEFAULT 'berjalan' CHECK (status IN ('diterima','berjalan','selesai','berhenti')),
  campus_supervisor TEXT,
  company_supervisor TEXT,
  final_score TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------- Mitra DUDI
CREATE TABLE IF NOT EXISTS company_hiring_history (
  id SERIAL PRIMARY KEY,
  company_id INT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  year INT NOT NULL,
  hired INT NOT NULL DEFAULT 0,
  interns INT NOT NULL DEFAULT 0,
  note TEXT,
  UNIQUE (company_id, year)
);

CREATE TABLE IF NOT EXISTS recruitment_packages (
  id SERIAL PRIMARY KEY,
  name_id TEXT NOT NULL,
  name_en TEXT,
  kind TEXT NOT NULL DEFAULT 'campus_hiring' CHECK (kind IN ('campus_hiring','job_talk','booth','branding','walk_in')),
  description_id TEXT,
  description_en TEXT,
  inclusions_id TEXT,
  inclusions_en TEXT,
  price_text TEXT,
  sort INT NOT NULL DEFAULT 0,
  published BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS hiring_requests (
  id SERIAL PRIMARY KEY,
  company_id INT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  package_id INT REFERENCES recruitment_packages(id) ON DELETE SET NULL,
  kind TEXT NOT NULL DEFAULT 'campus_hiring' CHECK (kind IN ('campus_hiring','job_talk','booth','walk_in')),
  preferred_date DATE,
  target_prodi TEXT,
  expected_participants INT,
  details TEXT,
  status TEXT NOT NULL DEFAULT 'diajukan' CHECK (status IN ('diajukan','disetujui','dijadwalkan','ditolak','selesai')),
  admin_note TEXT,
  event_id INT,
  created_by INT REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS talent_requests (
  id SERIAL PRIMARY KEY,
  ticket_code TEXT NOT NULL UNIQUE,
  company_id INT REFERENCES companies(id) ON DELETE SET NULL,
  company_name TEXT NOT NULL,
  contact_name TEXT NOT NULL,
  contact_email TEXT NOT NULL,
  contact_phone TEXT,
  prodi_target TEXT,
  competencies TEXT NOT NULL,
  headcount INT,
  needed_by DATE,
  details TEXT,
  status TEXT NOT NULL DEFAULT 'baru' CHECK (status IN ('baru','dikurasi','dikirim','selesai','ditolak')),
  admin_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS testimonials (
  id SERIAL PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('pengguna','alumni')),
  person_name TEXT NOT NULL,
  role_label TEXT,
  company_name TEXT,
  prodi_id INT REFERENCES prodi(id) ON DELETE SET NULL,
  photo TEXT,
  quote_id TEXT NOT NULL,
  quote_en TEXT,
  body_id TEXT,
  body_en TEXT,
  career_path TEXT,                                  -- jejak karier singkat: "Staf → Supervisor → Manajer"
  consent_given BOOLEAN NOT NULL DEFAULT false,
  published BOOLEAN NOT NULL DEFAULT true,
  sort INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------- Alumni & tracer study
CREATE TABLE IF NOT EXISTS alumni_profiles (
  user_id INT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  city TEXT,
  industry TEXT,
  employer TEXT,
  job_title TEXT,
  linkedin TEXT,
  consent_directory BOOLEAN NOT NULL DEFAULT false,  -- opt-in tampil di direktori publik
  mentor_available BOOLEAN NOT NULL DEFAULT false,
  mentor_topics TEXT,
  anonymize BOOLEAN NOT NULL DEFAULT true,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS mentoring_requests (
  id SERIAL PRIMARY KEY,
  mentee_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  mentor_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  topic TEXT NOT NULL,
  message TEXT,
  status TEXT NOT NULL DEFAULT 'diajukan' CHECK (status IN ('diajukan','diterima','ditolak','selesai')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS tracer_responses (
  id SERIAL PRIMARY KEY,
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  survey_year INT NOT NULL,
  prodi_id INT REFERENCES prodi(id) ON DELETE SET NULL,
  grad_year INT,
  work_status TEXT NOT NULL CHECK (work_status IN ('bekerja','wirausaha','studi_lanjut','mencari','belum_mencari')),
  months_to_job INT CHECK (months_to_job IS NULL OR months_to_job >= 0),
  employer TEXT,
  sector TEXT,
  job_title TEXT,
  city TEXT,
  salary_range TEXT,
  field_relevance INT CHECK (field_relevance BETWEEN 1 AND 5),
  level_match TEXT CHECK (level_match IN ('lebih_tinggi','sesuai','lebih_rendah')),
  satisfaction INT CHECK (satisfaction BETWEEN 1 AND 5),
  skills_gap TEXT,
  feedback TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, survey_year)
);

CREATE TABLE IF NOT EXISTS alumni_chapters (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  region TEXT,
  contact_name TEXT,
  contact_info TEXT,
  description_id TEXT,
  description_en TEXT,
  url TEXT,
  members_estimate INT,
  sort INT NOT NULL DEFAULT 0,
  published BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS alumni_enterprises (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  owner_name TEXT NOT NULL,
  sector TEXT,
  city TEXT,
  description_id TEXT,
  description_en TEXT,
  website TEXT,
  instagram TEXT,
  photo TEXT,
  consent_given BOOLEAN NOT NULL DEFAULT false,
  sort INT NOT NULL DEFAULT 0,
  published BOOLEAN NOT NULL DEFAULT true
);

-- ---------------------------------------------------------------- Pengembangan karier
CREATE TABLE IF NOT EXISTS cv_profiles (
  user_id INT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  headline TEXT,
  summary TEXT,
  skills TEXT,                                       -- dipisah koma
  education TEXT,
  experience TEXT,
  organizations TEXT,
  certifications TEXT,
  portfolio_url TEXT,
  preferred_city TEXT,
  preferred_types TEXT,                              -- mis. fulltime,internship
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS counseling_slots (
  id SERIAL PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('konseling','review_cv','simulasi_wawancara','asesmen')),
  counselor_id INT REFERENCES staff(id) ON DELETE SET NULL,
  starts_at TIMESTAMPTZ NOT NULL,
  duration_min INT NOT NULL DEFAULT 45,
  mode TEXT NOT NULL DEFAULT 'offline' CHECK (mode IN ('offline','online')),
  location TEXT,
  quota INT NOT NULL DEFAULT 1 CHECK (quota >= 1),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','closed','done')),
  notes TEXT
);

CREATE TABLE IF NOT EXISTS counseling_bookings (
  id SERIAL PRIMARY KEY,
  slot_id INT NOT NULL REFERENCES counseling_slots(id) ON DELETE CASCADE,
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  topic TEXT,
  status TEXT NOT NULL DEFAULT 'dipesan' CHECK (status IN ('dipesan','hadir','batal','tidak_hadir')),
  counselor_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (slot_id, user_id)
);

CREATE TABLE IF NOT EXISTS skill_modules (
  id SERIAL PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL CHECK (category IN ('soft_skills','literasi_digital','etika_kerja')),
  title_id TEXT NOT NULL,
  title_en TEXT,
  summary_id TEXT,
  summary_en TEXT,
  body_id TEXT,
  body_en TEXT,
  duration_min INT,
  video_url TEXT,
  sort INT NOT NULL DEFAULT 0,
  published BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS module_progress (
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  module_id INT NOT NULL REFERENCES skill_modules(id) ON DELETE CASCADE,
  done_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, module_id)
);

CREATE TABLE IF NOT EXISTS resources (
  id SERIAL PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('template','panduan')),
  category TEXT,
  title_id TEXT NOT NULL,
  title_en TEXT,
  description_id TEXT,
  description_en TEXT,
  file TEXT,
  url TEXT,
  sort INT NOT NULL DEFAULT 0,
  published BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS quiz_questions (
  id SERIAL PRIMARY KEY,
  quiz TEXT NOT NULL CHECK (quiz IN ('minat','kesiapan')),
  dimension TEXT NOT NULL,                           -- minat: R,I,A,S,E,C; kesiapan: kunci dimensi
  text_id TEXT NOT NULL,
  text_en TEXT,
  sort INT NOT NULL DEFAULT 0,
  published BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS quiz_results (
  id SERIAL PRIMARY KEY,
  user_id INT REFERENCES users(id) ON DELETE SET NULL,
  quiz TEXT NOT NULL,
  scores JSONB NOT NULL,
  summary TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS interview_questions (
  id SERIAL PRIMARY KEY,
  category TEXT NOT NULL,
  question_id TEXT NOT NULL,
  question_en TEXT,
  tips_id TEXT,
  tips_en TEXT,
  sort INT NOT NULL DEFAULT 0,
  published BOOLEAN NOT NULL DEFAULT true
);

-- ---------------------------------------------------------------- Agenda
CREATE TABLE IF NOT EXISTS events (
  id SERIAL PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  type TEXT NOT NULL CHECK (type IN ('career_expo','job_fair','campus_hiring','walk_in','webinar','alumni_talk','workshop')),
  title_id TEXT NOT NULL,
  title_en TEXT,
  description_id TEXT,
  description_en TEXT,
  start_at TIMESTAMPTZ NOT NULL,
  end_at TIMESTAMPTZ,
  location TEXT,
  mode TEXT NOT NULL DEFAULT 'offline' CHECK (mode IN ('offline','online','hybrid')),
  company_id INT REFERENCES companies(id) ON DELETE SET NULL,
  quota INT,
  image TEXT,
  recording_url TEXT,
  gallery_url TEXT,
  doc_url TEXT,
  published BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS event_registrations (
  id SERIAL PRIMARY KEY,
  event_id INT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  user_id INT REFERENCES users(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT,
  affiliation TEXT,
  status TEXT NOT NULL DEFAULT 'terdaftar' CHECK (status IN ('terdaftar','hadir','batal')),
  reg_code TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS event_reg_unique ON event_registrations (event_id, lower(email)) WHERE status <> 'batal';

-- ---------------------------------------------------------------- Penyaluran, publikasi & IKU
CREATE TABLE IF NOT EXISTS placement_records (
  id SERIAL PRIMARY KEY,
  user_id INT REFERENCES users(id) ON DELETE SET NULL,
  person_name TEXT NOT NULL,
  prodi_id INT REFERENCES prodi(id) ON DELETE SET NULL,
  faculty_id INT REFERENCES faculties(id) ON DELETE SET NULL,
  grad_year INT,
  placement_year INT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('kerja','magang','wirausaha','studi_lanjut')),
  company_id INT REFERENCES companies(id) ON DELETE SET NULL,
  company_name TEXT,
  position TEXT,
  source TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('platform','manual','tracer','event')),
  verified BOOLEAN NOT NULL DEFAULT false,
  evidence_id INT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS publications (
  id SERIAL PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('laporan_tracer','profil_pengguna','infografis','laporan_lain')),
  title_id TEXT NOT NULL,
  title_en TEXT,
  year INT,
  faculty_id INT REFERENCES faculties(id) ON DELETE SET NULL,
  summary_id TEXT,
  summary_en TEXT,
  file TEXT,
  image TEXT,
  published BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS evidence_documents (
  id SERIAL PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('berita_acara','mou_rekrutmen','rekap_magang','lainnya')),
  title TEXT NOT NULL,
  company_id INT REFERENCES companies(id) ON DELETE SET NULL,
  doc_date DATE,
  doc_number TEXT,
  file TEXT,
  notes TEXT,
  is_public BOOLEAN NOT NULL DEFAULT false,          -- hanya metadata/berkas publik yang tampil di situs
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS curriculum_notes (
  id SERIAL PRIMARY KEY,
  faculty_id INT NOT NULL REFERENCES faculties(id) ON DELETE CASCADE,
  prodi_id INT REFERENCES prodi(id) ON DELETE SET NULL,
  skill TEXT NOT NULL,
  coverage TEXT NOT NULL DEFAULT 'perlu_penguatan' CHECK (coverage IN ('sudah_ada','perlu_penguatan','belum_ada')),
  note TEXT,
  created_by INT REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------- Bantuan
CREATE TABLE IF NOT EXISTS faqs (
  id SERIAL PRIMARY KEY,
  audience TEXT NOT NULL DEFAULT 'mahasiswa' CHECK (audience IN ('mahasiswa','mitra')),
  category TEXT,
  q_id TEXT NOT NULL,
  q_en TEXT,
  a_id TEXT NOT NULL,
  a_en TEXT,
  sort INT NOT NULL DEFAULT 0,
  published BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS tickets (
  id SERIAL PRIMARY KEY,
  ticket_code TEXT NOT NULL UNIQUE,
  user_id INT REFERENCES users(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  audience TEXT NOT NULL DEFAULT 'mahasiswa' CHECK (audience IN ('mahasiswa','alumni','mitra','lainnya')),
  category TEXT,
  subject TEXT NOT NULL,
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'baru' CHECK (status IN ('baru','diproses','selesai')),
  reply TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS audit_log (
  id BIGSERIAL PRIMARY KEY,
  user_id INT REFERENCES users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  entity TEXT,
  entity_id TEXT,
  detail TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
