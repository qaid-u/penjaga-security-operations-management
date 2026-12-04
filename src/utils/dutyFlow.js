import { ROLE } from './helpers';

// Each role's own duties in working order. `guide` is a guide slug (also the walkthrough id when one exists).
// `handoff` says who acts next, so the user sees where their work goes.
export const DUTY_FLOWS = {
  [ROLE.guard]: [
    { phase: 'Sebelum bertugas', steps: [
      { title: 'Log masuk dan semak tugasan', text: 'Lihat pos, tarikh dan syif anda.', guide: 'utama-pengawal', to: '/pengawal' },
      { title: 'Check-in', text: 'Daftar masuk apabila mula bertugas.', guide: 'jadual-saya', to: '/jadual' },
    ] },
    { phase: 'Semasa bertugas', steps: [
      { title: 'Tulis laporan harian', text: 'Ceritakan kejadian, jawab checklist, tambah bukti dan hantar.', guide: 'tulis-laporan', to: '/laporan', handoff: 'Ketua Pengawal menyemak laporan anda' },
    ] },
    { phase: 'Selepas bertugas', steps: [
      { title: 'Check-out', text: 'Daftar keluar apabila syif tamat.', guide: 'jadual-saya', to: '/jadual' },
      { title: 'Semak keputusan laporan', text: 'Lihat sama ada laporan diluluskan atau ditolak, dan baca catatan.', guide: 'laporan-saya' },
    ] },
  ],
  [ROLE.chief]: [
    { phase: 'Setiap minggu', steps: [
      { title: 'Susun jadual mingguan', text: 'Cipta minggu, tugaskan pengawal dan isi kekosongan.', guide: 'tugasan', to: '/jadual', handoff: 'Sahkan jadual supaya pengawal melihat tugasan' },
    ] },
    { phase: 'Setiap hari', steps: [
      { title: 'Semak ringkasan operasi', text: 'Lihat kerja yang menunggu dan notifikasi risiko tinggi.', guide: 'ringkasan', to: '/dashboard' },
      { title: 'Lulus atau tolak laporan', text: 'Baca laporan, sahkan kategori, tulis catatan dan buat keputusan.', guide: 'semak-laporan', to: '/semakan', handoff: 'Jika perlu tindakan susulan, Pentadbir Sistem mencipta tindakan' },
    ] },
    { phase: 'Apabila ada tindakan susulan', steps: [
      { title: 'Hantar kemajuan tindakan', text: 'Tulis catatan dan lampirkan bukti.', guide: 'tindakan-ketua', to: '/tindakan', handoff: 'Pentadbir Sistem menyemak dan menutup tindakan' },
    ] },
  ],
  [ROLE.admin]: [
    { phase: 'Persediaan', steps: [
      { title: 'Daftarkan pengguna', text: 'Cipta akaun dengan peranan yang betul.', guide: 'pengguna', to: '/pengguna' },
      { title: 'Sediakan pos kawalan', text: 'Tambah pos dan tetapkan status aktif.', guide: 'pos-kawalan', to: '/pos', handoff: 'Ketua Pengawal menyusun jadual' },
    ] },
    { phase: 'Setiap minggu', steps: [
      { title: 'Sahkan dan kunci jadual', text: 'Semak kekosongan, kemudian terbitkan jadual.', guide: 'sahkan-kunci', to: '/jadual', handoff: 'Pengawal melihat tugasan dan merekod kehadiran' },
    ] },
    { phase: 'Setiap hari', steps: [
      { title: 'Pantau operasi', text: 'Lihat ringkasan dan laporan terkini.', guide: 'ringkasan', to: '/dashboard' },
      { title: 'Urus tindakan susulan', text: 'Cipta, pantau dan tutup tindakan.', guide: 'tindakan-admin', to: '/tindakan', handoff: 'Ketua Pengawal menghantar kemajuan' },
    ] },
    { phase: 'Kawalan sistem', steps: [
      { title: 'Semak rekod aktiviti', text: 'Pantau siapa melakukan apa.', guide: 'rekod-aktiviti', to: '/audit' },
    ] },
  ],
};
