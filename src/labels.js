// Label dua bahasa untuk nilai enumerasi: lbl('emp','fulltime') -> ['Full-time','Full-time']
const M = {
  emp: { fulltime: ['Full-time', 'Full-time'], parttime: ['Part-time', 'Part-time'], contract: ['Kontrak', 'Contract'], internship: ['Magang', 'Internship'] },
  mode: { onsite: ['Di lokasi', 'On-site'], hybrid: ['Hybrid', 'Hybrid'], remote: ['Remote', 'Remote'] },
  cat: { lowongan: ['Lowongan kerja', 'Job'], magang_semester: ['Magang semester / MBKM', 'Semester / MBKM internship'], magang_riset: ['Magang riset', 'Research internship'], proyek_industri: ['Proyek industri', 'Industry project'] },
  size: { mikro: ['Mikro', 'Micro'], kecil: ['Kecil', 'Small'], menengah: ['Menengah', 'Medium'], besar: ['Besar', 'Large'] },
  app: { dikirim: ['Dikirim', 'Submitted'], ditinjau: ['Ditinjau', 'Under review'], shortlist: ['Shortlist', 'Shortlisted'], wawancara: ['Wawancara', 'Interview'], diterima: ['Diterima', 'Accepted'], ditolak: ['Ditolak', 'Declined'], ditarik: ['Ditarik', 'Withdrawn'] },
  evt: { career_expo: ['Career Expo', 'Career Expo'], job_fair: ['Job Fair', 'Job Fair'], campus_hiring: ['Campus Hiring', 'Campus Hiring'], walk_in: ['Walk-in Interview', 'Walk-in Interview'], webinar: ['Webinar Industri', 'Industry Webinar'], alumni_talk: ['Alumni Talk', 'Alumni Talk'], workshop: ['Workshop', 'Workshop'] },
  work: { bekerja: ['Bekerja', 'Employed'], wirausaha: ['Wirausaha', 'Self-employed'], studi_lanjut: ['Studi lanjut', 'Further study'], mencari: ['Sedang mencari kerja', 'Job seeking'], belum_mencari: ['Belum mencari kerja', 'Not yet seeking'] },
  place: { kerja: ['Bekerja', 'Employed'], magang: ['Magang', 'Internship'], wirausaha: ['Wirausaha', 'Entrepreneur'], studi_lanjut: ['Studi lanjut', 'Further study'] },
  slot: { konseling: ['Konseling karier', 'Career counselling'], review_cv: ['Review CV & portofolio', 'CV & portfolio review'], simulasi_wawancara: ['Simulasi wawancara', 'Interview simulation'], asesmen: ['Asesmen', 'Assessment'] },
  skillcat: { soft_skills: ['Soft skills', 'Soft skills'], literasi_digital: ['Literasi digital', 'Digital literacy'], etika_kerja: ['Etika kerja', 'Work ethics'] },
  coverage: { sudah_ada: ['Sudah ada di kurikulum', 'Already covered'], perlu_penguatan: ['Perlu penguatan', 'Needs strengthening'], belum_ada: ['Belum ada', 'Not covered'] },
  reason: { fiktif: ['Lowongan fiktif', 'Fake vacancy'], biaya: ['Meminta biaya/uang muka', 'Asks for fees/deposit'], data_pribadi: ['Meminta data pribadi berlebihan', 'Excessive personal data request'], diskriminasi: ['Diskriminasi', 'Discrimination'], penipuan: ['Dugaan penipuan', 'Suspected fraud'], lainnya: ['Lainnya', 'Other'] },
  ev: { career_expo: ['Career Expo', 'Career Expo'] },
  scheme: { mbkm: ['MBKM', 'MBKM'], semester: ['Magang semester', 'Semester internship'], riset: ['Riset', 'Research'], proyek: ['Proyek industri', 'Industry project'] },
  istat: { diterima: ['Diterima', 'Accepted'], berjalan: ['Berjalan', 'Ongoing'], selesai: ['Selesai', 'Completed'], berhenti: ['Berhenti', 'Stopped'] },
  cstat: { pending: ['Menunggu verifikasi', 'Pending verification'], verified: ['Terverifikasi', 'Verified'], rejected: ['Ditolak', 'Rejected'], suspended: ['Ditangguhkan', 'Suspended'] },
  vstat: { draft: ['Draf', 'Draft'], pending: ['Menunggu kurasi', 'Awaiting review'], published: ['Tayang', 'Live'], closed: ['Ditutup', 'Closed'], rejected: ['Ditolak', 'Rejected'] },
  kind: { campus_hiring: ['Campus hiring', 'Campus hiring'], job_talk: ['Job talk', 'Job talk'], booth: ['Booth career fair', 'Career fair booth'], branding: ['Branding', 'Branding'], walk_in: ['Walk-in interview', 'Walk-in interview'] },
  rstat: { diajukan: ['Diajukan', 'Submitted'], disetujui: ['Disetujui', 'Approved'], dijadwalkan: ['Dijadwalkan', 'Scheduled'], ditolak: ['Ditolak', 'Declined'], selesai: ['Selesai', 'Done'] },
  salary: { '<3': ['< Rp 3 juta', '< IDR 3 million'], '3-5': ['Rp 3–5 juta', 'IDR 3–5 million'], '5-8': ['Rp 5–8 juta', 'IDR 5–8 million'], '8-12': ['Rp 8–12 juta', 'IDR 8–12 million'], '>12': ['> Rp 12 juta', '> IDR 12 million'] },
  match: { lebih_tinggi: ['Lebih tinggi dari jenjang S/D saya', 'Higher than my qualification'], sesuai: ['Sesuai jenjang pendidikan', 'Matches my qualification'], lebih_rendah: ['Lebih rendah dari jenjang pendidikan', 'Lower than my qualification'] },
};
const lbl = (group, key, lang) => {
  const v = (M[group] || {})[key];
  if (!v) return key == null ? '' : String(key);
  return v[lang === 'en' ? 1 : 0];
};
module.exports = { M, lbl };
