import { ROLE } from './helpers';

// Selectors point at real elements. A walkthrough only highlights; it never clicks or submits.
export const TOURS = {
  'utama-pengawal': { roles: [ROLE.guard], route: '/pengawal', steps: [
    ['a.workspace-metric[href="/jadual"]', 'Tugasan hari ini', 'Tekan kad ini untuk membuka jadual dan merekod kehadiran.'],
    ['a.workspace-metric[href="/laporan"]', 'Laporan hari ini', 'Tekan kad ini untuk menulis laporan harian.'],
    ['a[href="/jadual"].workspace-text-link', 'Jadual akan datang', 'Pautan ini memaparkan semua tugasan anda.'],
  ] },
  'ringkasan': { roles: [ROLE.admin, ROLE.chief], route: '/dashboard', steps: [
    ['[aria-label="Paparan ringkasan"]', 'Dua paparan', 'Pilih Operasi semasa atau Statistik & trend.'],
    ['.ops-dashboard-filters', 'Tempoh dan penapis', 'Buka bahagian ini untuk menukar tempoh, pos atau risiko.'],
    ['.ops-dashboard-latest', 'Laporan terkini', 'Buka bahagian ini untuk melihat laporan terbaharu.'],
  ] },
  'notifikasi': { roles: [ROLE.admin, ROLE.chief, ROLE.guard], route: '/notifikasi', steps: [
    ['[aria-label="Paparan notifikasi"]', 'Semua atau belum dibaca', 'Tukar senarai yang dipaparkan.'],
    ['[data-tour=notifikasi-semua]', 'Tanda semua dibaca', 'Butang ini aktif apabila ada makluman belum dibaca. Anda sendiri yang menekannya.'],
  ] },
  'kata-laluan': { roles: [ROLE.admin, ROLE.chief, ROLE.guard], route: '/kata-laluan', steps: [
    ['[data-tour=kata-laluan] input', 'Kata laluan semasa', 'Mula dengan kata laluan yang anda gunakan sekarang.'],
    ['[data-tour=kata-laluan]', 'Kata laluan baharu', 'Taip dan sahkan kata laluan baharu, kemudian anda sendiri menekan Tukar kata laluan.'],
  ] },
  'pos-kawalan': { roles: [ROLE.admin], route: '/pos', steps: [
    ['[data-tour=pos-baharu]', 'Pos baharu', 'Isi maklumat pos, kemudian anda sendiri menekan Simpan pos.'],
    ['[data-tour=pos-senarai]', 'Senarai pos', 'Butang status menukar Aktif atau Tidak Aktif.'],
  ] },
  'rekod-aktiviti': { roles: [ROLE.admin], route: '/audit', steps: [
    ['[data-tour=audit] details', 'Tapis rekod', 'Buka bahagian ini untuk menapis mengikut pengguna, peranan, pos, modul atau tarikh.'],
    ['[data-tour=audit]', 'Rekod aktiviti', 'Baca rekod di sini. Butang CSV memuat turun senarai.'],
  ] },
  'jadual-saya': { roles: [ROLE.guard], route: '/jadual', steps: [
    ['.schedule-own-duty', 'Tugasan anda', 'Semak pos, tarikh dan syif pada kad ini.'],
    ['.schedule-own-duty button', 'Rekod kehadiran', 'Tekan Check-in apabila mula bertugas, dan Check-out apabila tamat. Butang hanya muncul untuk tugasan yang layak.'],
    ['.schedule-own', 'Selesai', 'Status Hadir bermaksud sudah daftar masuk; Selesai bermaksud sudah daftar keluar.'],
  ] },
  'tulis-laporan': { roles: [ROLE.guard], route: '/laporan', steps: [
    ['[data-tour=laporan-pos]', 'Pos, syif dan masa', 'Semak nilai yang diisi daripada jadual anda.'],
    ['[data-tour=laporan-cerita]', 'Ceritakan kejadian', 'Tulis apa yang berlaku, di mana dan tindakan anda, kemudian beri tajuk.'],
    ['[data-tour=laporan-checklist]', 'Checklist', 'Pilih satu jawapan untuk setiap pemeriksaan.'],
    ['[data-tour=laporan-bukti]', 'Bukti', 'Tambah gambar atau PDF jika ada.'],
    ['[data-tour=laporan-hantar]', 'Semak dan hantar', 'Semak ringkasan. Anda sendiri menekan Hantar laporan apabila bersedia; laporan tidak boleh diubah selepas itu.'],
  ] },
  'semak-laporan': { roles: [ROLE.chief], route: '/semakan', steps: [
    ['[data-tour=semak-tab]', 'Laporan menunggu', 'Tab Menunggu memaparkan laporan yang belum diputuskan.'],
    ['[data-tour=semak-senarai]', 'Buka laporan', 'Tekan Detail pada satu laporan, kemudian tekan Seterusnya di sini.'],
    ['.workspace-review-decision', 'Keputusan', 'Tulis catatan, pilih keperluan tindakan susulan, kemudian Lulus atau Tolak. Keputusan adalah muktamad.'],
  ] },
  'tugasan': { roles: [ROLE.admin, ROLE.chief], route: '/jadual', steps: [
    ['.schedule-week-picker', 'Pilih minggu', 'Pilih minggu yang mahu disusun.'],
    ['.schedule-day-strip', 'Pilih hari', 'Angka "kosong" menunjukkan tempat yang belum diisi.'],
    ['[data-tour=jadual-pos]', 'Pos kawalan', 'Buka pos, kemudian tekan Tugaskan pengawal atau Tambah pengawal.'],
    ['.schedule-tabs', 'Tetapan', 'Keperluan pos berada dalam Tetapan & import.'],
  ] },
  'sahkan-kunci': { roles: [ROLE.admin], route: '/jadual', steps: [
    ['.schedule-week-picker', 'Pilih minggu', 'Pastikan minggu yang betul dipilih.'],
    ['.schedule-tabs', 'Buka tetapan', 'Tekan Tetapan & import, kemudian Seterusnya.'],
    ['[data-tour=jadual-status]', 'Sahkan dan kunci', 'Sahkan menerbitkan jadual. Kunci menghalang perubahan Ketua. Buka Kunci mengembalikan kepada Draf.'],
  ] },
  'tindakan-admin': { roles: [ROLE.admin], route: '/tindakan', steps: [
    ['[data-tour=tindakan-baharu]', 'Tindakan baharu', 'Buka bahagian ini untuk memilih laporan diluluskan dan mengisi tindakan.'],
    ['[data-tour=tindakan-senarai]', 'Pantau tindakan', 'Buka satu tindakan untuk meminta kemaskini atau menukar status.'],
  ] },
  'pengguna': { roles: [ROLE.admin], route: '/pengguna', steps: [
    ['[data-tour=pengguna-baharu]', 'Akaun baharu', 'Pilih peranan, isi maklumat dan kata laluan sementara. Anda sendiri menekan Tambah pengguna.'],
    ['[data-tour=pengguna-senarai]', 'Akaun sedia ada', 'Tukar peranan atau status di sini; sistem meminta pengesahan.'],
  ] },
};

const ALIASES = { 'tutorial-syif': 'jadual-saya', 'tutorial-semakan': 'semak-laporan', 'tutorial-jadual': 'tugasan', 'tutorial-tindakan': 'tindakan-admin', 'tutorial-pengawal-baharu': 'pengguna' };

export function tourFor(slug, role) {
  const id = ALIASES[slug] || slug;
  return TOURS[id]?.roles.includes(role) ? id : null;
}
