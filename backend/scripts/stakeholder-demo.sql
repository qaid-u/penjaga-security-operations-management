-- Stakeholder demo rows layered on seed.sql. Every date is relative to current_date (Asia/Kuala_Lumpur).
-- NLP results, risk levels and High/Critical alerts are produced afterwards by the real pipeline.
begin;

-- Daily reports by the demo guards over the last two weeks, ending today.
insert into tbl_laporan_harian(id_pengguna,id_pos,id_kategori_insiden,tajuk_laporan,syif,tarikh_laporan,masa_laporan,kandungan_laporan,status_laporan,perlu_tindakan_susulan,lampiran_fail)
select u,p,k,t,s,current_date-d,m::time,txt,st,fu,'[]' from (values
 (0,20,9,2,'Malam','01:40','Asap dari panel elektrik BDMSP','Dihantar',false,'Pada pukul 01:40, bau terbakar dan asap tebal dikesan keluar dari panel elektrik di koridor aras bawah BDMSP. Saya memutuskan suis utama, menggunakan alat pemadam api dan menghubungi bomba. Kawasan dikosongkan sementara menunggu juruteknik.'),
 (0,7,16,1,'Malam','03:15','Lelaki memanjat pagar belakang Rumah VIP','Dihantar',false,'Pada pukul 03:15, seorang lelaki tidak dikenali dilihat memanjat pagar belakang Rumah VIP dan cuba masuk tanpa izin. Apabila disergah, individu itu melarikan diri ke arah jalan utama. Polis dihubungi dan rakaman CCTV disimpan.'),
 (0,3,1,8,'Pagi','07:45','Rondaan awal pagi Lobi Utama','Dihantar',false,'Rondaan selesai di Lobi Utama dan laluan masuk pejabat. Keadaan terkawal, semua pintu berkunci dengan baik dan tiada insiden dilaporkan semasa serahan syif.'),
 (0,4,2,7,'Pagi','08:20','Dua kamera parkir B tiada paparan','Dihantar',false,'Semasa pemeriksaan skrin pada pukul 08:20, CCTV rosak di parkir B. Dua kamera tidak berfungsi dan tiada paparan. Pemantauan manual dibuat dan unit fasiliti dimaklumkan untuk pembaikan.'),
 (1,17,2,3,'Petang','17:30','Pertengkaran di kaunter pas pelawat','Dihantar',false,'Pada pukul 17:30, pergaduhan berlaku antara dua pelawat di kaunter pas kerana giliran. Seorang pelawat menolak meja kaunter. Pengawal meleraikan pergaduhan dan mengiringi kedua-dua pelawat keluar dari lobi.'),
 (1,12,4,6,'Malam','23:50','Pintu kecemasan tingkat 4 terbuka','Dihantar',false,'Semasa rondaan pukul 23:50, pintu kecemasan tingkat 4 hadapan pejabat Menteri Besar didapati terbuka dan tidak berkunci. Tiada individu ditemui di kawasan itu. Pintu dikunci semula dan perkara dicatat dalam buku laporan.'),
 (2,13,1,1,'Pagi','10:05','Beg tanpa pemilik di Lobi Utama','Diluluskan',true,'Pada pukul 10:05, sebuah beg galas hitam ditemui tanpa pemilik di lobi dan dianggap mencurigakan. Kawasan dikepung sementara. Pemilik beg, seorang pelawat, kembali selepas 15 minit dan identitinya disahkan.'),
 (3,4,10,4,'Petang','16:40','Kabel tembaga hilang dari stor BDMIM','Diluluskan',true,'Pada pukul 16:40, didapati gulungan kabel tembaga hilang dari stor penyelenggaraan BDMIM. Kunci stor tidak rosak. Rekod pinjaman kunci dan rakaman CCTV sedang disemak bersama penyelia fasiliti.'),
 (4,5,13,8,'Malam','02:10','Rondaan malam Kabin C1S','Diluluskan',false,'Rondaan malam di sekitar Kabin C1S selesai pada pukul 02:10. Keadaan terkawal, lampu perimeter berfungsi dan tiada pergerakan mencurigakan.'),
 (5,6,12,2,'Pagi','09:30','Latihan kebakaran berjadual di DUN','Diluluskan',false,'Latihan kebakaran berjadual dijalankan di bangunan Dewan Undangan Negeri pada pukul 09:30. Ini adalah latihan sahaja, tiada kebakaran sebenar. Semua penghuni berkumpul di tempat berhimpun dalam masa 6 minit.'),
 (6,4,17,7,'Pagi','11:15','Lampu laluan pejalan kaki UTC rosak','Diluluskan',true,'Pada pukul 11:15, lampu rosak di laluan pejalan kaki UTC menyebabkan kawasan gelap. Unit fasiliti dimaklumkan dan pengawal menambah rondaan di laluan tersebut.'),
 (7,8,14,1,'Malam','00:30','Kereta mencurigakan berlegar di BSI','Diluluskan',true,'Pada pukul 00:30, sebuah kereta tanpa pelekat kenderaan berlegar tiga kali di hadapan pintu pagar BSI Johor Bahru. Nombor pendaftaran direkodkan dan rondaan perimeter ditingkatkan. Kereta beredar selepas 10 minit.'),
 (8,5,8,5,'Petang','19:20','Dinding tandas BDARA diconteng','Diluluskan',true,'Pada pukul 19:20, dinding tandas awam aras bawah BDARA didapati diconteng dengan cat semburan dan cermin dipecahkan dengan sengaja. Gambar diambil sebagai bukti vandalisme dan kawasan ditutup.'),
 (9,3,3,7,'Pagi','08:05','Lif tersekat dengan dua penumpang','Diluluskan',true,'Pada pukul 08:05, lif di aras 3 tersekat di antara tingkat dengan dua penumpang di dalam. Juruteknik lif dihubungi dan penumpang dikeluarkan dengan selamat selepas 25 minit. Lif ditutup untuk pemeriksaan.'),
 (11,4,15,1,'Malam','22:45','Motosikal masuk tanpa kebenaran','Ditolak',false,'Motosikal masuk ke kawasan Rumah SS tanpa kebenaran.'),
 (12,3,1,8,'Pagi','07:30','Rondaan pagi Lobi Utama','Diluluskan',false,'Rondaan pagi selesai di Lobi Utama. Keadaan terkawal dan tiada insiden.'),
 (13,5,9,2,'Petang','20:10','Percikan api di suis lampu koridor BDMSP','Diluluskan',true,'Pada pukul 20:10, percikan api dan bau terbakar dikesan pada suis lampu koridor BDMSP. Bekalan elektrik ke litar tersebut diputuskan dan juruelektrik dipanggil. Tiada kecederaan.'),
 (15,6,2,8,'Pagi','08:10','Rondaan pagi Bilik Kawalan CCTV','Diluluskan',false,'Rondaan selesai di bilik kawalan CCTV. Semua skrin berfungsi, keadaan terkawal dan tiada insiden.'),
 (16,9,8,7,'Malam','22:30','Lampu perimeter BDARA rosak','Diluluskan',false,'Pada pukul 22:30, lampu rosak di perimeter belakang BDARA menyebabkan kawasan gelap. Unit fasiliti dimaklumkan dan rondaan ditambah.'),
 (17,10,16,6,'Pagi','07:20','Pagar sisi Rumah VIP tidak berkunci','Diluluskan',false,'Semasa rondaan pukul 07:20, pagar sisi Rumah VIP didapati tidak berkunci. Pagar dikunci semula dan perkara dimaklumkan kepada penyelia.'),
 (19,12,12,5,'Petang','18:40','Cermin tingkap DUN dipecahkan','Diluluskan',false,'Pada pukul 18:40, cermin tingkap aras bawah DUN didapati dipecahkan dengan sengaja. Gambar diambil sebagai bukti vandalisme dan kawasan ditanda.'),
 (20,13,17,8,'Office Hour','12:00','Rondaan tengah hari UTC','Diluluskan',false,'Rondaan tengah hari di UTC selesai. Keadaan terkawal, pelawat beratur dengan teratur di kaunter dan tiada insiden dilaporkan.'),
 (22,8,14,1,'Malam','23:40','Individu tanpa pas di pintu sisi BSI','Diluluskan',false,'Pada pukul 23:40, seorang individu tanpa pas cuba masuk tanpa izin melalui pintu sisi BSI. Pengawal menghalang dan individu itu beredar. Rakaman CCTV disimpan.'),
 (24,11,11,4,'Petang','16:15','Komputer riba hilang di Pejabat Jurutulis','Diluluskan',true,'Pada pukul 16:15, staf melaporkan komputer riba hilang dari meja di Pejabat Jurutulis. Rekod pelawat dan rakaman CCTV disemak bersama penyelia.'),
 (26,14,9,8,'Malam','02:30','Rondaan malam BDMSP','Diluluskan',false,'Rondaan malam di BDMSP selesai pada pukul 02:30. Keadaan terkawal dan semua pintu berkunci.')
) v(d,u,p,k,s,m,t,st,fu,txt);

-- Reports carry their own timestamps, not the time this script ran.
update tbl_laporan_harian set tarikh_dicipta=tarikh_laporan+masa_laporan, tarikh_kemaskini=tarikh_laporan+masa_laporan;

-- Chief reviews for the decided reports.
insert into tbl_pengesahan_laporan(id_laporan,id_pengguna_pengesah,status_pengesahan,catatan_pengesahan,tarikh_pengesahan)
select l.id_laporan,2,l.status_laporan,n.note,l.tarikh_laporan+l.masa_laporan+interval '3 hour'
from tbl_laporan_harian l join (values
 ('Beg tanpa pemilik di Lobi Utama','Tindakan awal tepat. Admin diminta semak prosedur barang tanpa pemilik.'),
 ('Kabel tembaga hilang dari stor BDMIM','Kehilangan aset disahkan. Perlu siasatan rekod kunci stor.'),
 ('Rondaan malam Kabin C1S','Laporan rondaan lengkap.'),
 ('Latihan kebakaran berjadual di DUN','Latihan direkodkan dengan baik.'),
 ('Lampu laluan pejalan kaki UTC rosak','Unit fasiliti telah dimaklumkan; pantau sehingga dibaiki.'),
 ('Kereta mencurigakan berlegar di BSI','Nombor pendaftaran perlu disemak dengan polis.'),
 ('Dinding tandas BDARA diconteng','Vandalisme disahkan; pembaikan diperlukan.'),
 ('Lif tersekat dengan dua penumpang','Insiden kemudahan; pastikan laporan juruteknik diterima.'),
 ('Motosikal masuk tanpa kebenaran','Sila nyatakan masa, nombor pendaftaran dan tindakan yang diambil.'),
 ('Rondaan pagi Lobi Utama','Laporan rondaan lengkap.'),
 ('Percikan api di suis lampu koridor BDMSP','Risiko kebakaran; tindakan susulan elektrik diperlukan.')
) n(t,note) on n.t=l.tajuk_laporan;
insert into tbl_pengesahan_laporan(id_laporan,id_pengguna_pengesah,status_pengesahan,catatan_pengesahan,tarikh_pengesahan)
select id_laporan,2,status_laporan,'Laporan disemak dan lengkap.',tarikh_laporan+masa_laporan+interval '4 hour'
from tbl_laporan_harian l where status_laporan<>'Dihantar' and not exists(select 1 from tbl_pengesahan_laporan p where p.id_laporan=l.id_laporan);

-- seed.sql leaves review dates at load time; tie every review to its report.
update tbl_pengesahan_laporan p set tarikh_pengesahan=l.tarikh_laporan+l.masa_laporan+interval '3 hour' from tbl_laporan_harian l where l.id_laporan=p.id_laporan;

-- Follow-up actions in every state, with progress notes from the chief and admin.
insert into tbl_tindakan_susulan(id_laporan,pegawai_bertanggungjawab,tindakan_diambil,status_tindakan,tahap_keutamaan,tarikh_mula,tarikh_selesai,catatan_tindakan)
select l.id_laporan,a.who,a.what,a.st,a.pri,l.tarikh_laporan,case when a.st='Selesai' then l.tarikh_laporan+a.days end,a.note
from tbl_laporan_harian l join (values
 ('Beg tanpa pemilik di Lobi Utama','Pentadbir Sistem','Kemas kini prosedur barang tanpa pemilik dan taklimat kepada pengawal lobi.','Selesai','Medium',2,'Taklimat diberikan kepada semua syif.'),
 ('Kabel tembaga hilang dari stor BDMIM','Unit Keselamatan dan Fasiliti','Semak rekod kunci stor, rakaman CCTV dan laporkan kepada polis.','Dalam Tindakan','High',null,'Menunggu salinan rakaman CCTV daripada bilik kawalan.'),
 ('Kereta mencurigakan berlegar di BSI','Pentadbir Sistem','Serahkan nombor pendaftaran kepada polis dan tingkatkan rondaan perimeter malam.','Selesai','High',3,'Polis mengesahkan kenderaan milik kontraktor; rondaan kekal.'),
 ('Dinding tandas BDARA diconteng','Unit Keselamatan dan Fasiliti','Cat semula dinding, ganti cermin dan pasang papan amaran CCTV.','Selesai','Medium',4,'Pembaikan selesai.'),
 ('Lif tersekat dengan dua penumpang','Unit Keselamatan dan Fasiliti','Dapatkan laporan juruteknik dan jadualkan servis lif.','Selesai','Medium',2,'Lif diservis dan dibuka semula.'),
 ('Percikan api di suis lampu koridor BDMSP','Pentadbir Sistem','Pemeriksaan pendawaian koridor oleh juruelektrik bertauliah.','Selesai','Critical',1,'Suis dan pendawaian diganti.'),
 ('Komputer riba hilang di Pejabat Jurutulis','Pentadbir Sistem','Semak rakaman CCTV dan rekod pelawat; maklumkan pemilik aset.','Selesai','High',5,'Komputer riba ditemui di bilik mesyuarat; kes ditutup.')
) a(t,who,what,st,pri,days,note) on a.t=l.tajuk_laporan;

insert into tbl_progress_tindakan(id_tindakan,id_pengguna,catatan_progress,tarikh_progress,dilihat_admin)
select t.id_tindakan,p.who,p.note,l.tarikh_laporan+l.masa_laporan+p.after,true
from tbl_tindakan_susulan t join tbl_laporan_harian l using(id_laporan) join (values
 ('Kabel tembaga hilang dari stor BDMIM',2,'Ketua menyemak buku kunci stor: tiga pinjaman kunci dalam minggu yang sama.',interval '1 day'),
 ('Kabel tembaga hilang dari stor BDMIM',1,'Admin memohon rakaman CCTV stor daripada bilik kawalan.',interval '2 day'),
 ('Kereta mencurigakan berlegar di BSI',2,'Nombor pendaftaran diserahkan kepada balai polis berhampiran.',interval '1 day'),
 ('Dinding tandas BDARA diconteng',1,'Kontraktor cat dilantik dan kerja dijadualkan.',interval '2 day'),
 ('Percikan api di suis lampu koridor BDMSP',2,'Juruelektrik mengesahkan pendawaian lama perlu diganti.',interval '12 hour')
) p(t,who,note,after) on p.t=l.tajuk_laporan;

-- Monday-based weeks: four past weeks locked, this week confirmed, next week still a draft.
update tbl_jadual_mingguan set tarikh_mula=date_trunc('week',current_date)::date,tarikh_tamat=date_trunc('week',current_date)::date+6 where id_jadual_mingguan=1;
insert into tbl_jadual_mingguan(tarikh_mula,tarikh_tamat,tajuk_jadual,status_jadual,dicipta_oleh,disahkan_oleh,tarikh_disahkan,catatan) values
 (date_trunc('week',current_date)::date-28,date_trunc('week',current_date)::date-22,'Jadual Mingguan Operasi Keselamatan','Dikunci',2,1,date_trunc('week',current_date)-interval '30 day','Dikunci selepas semakan kehadiran.'),
 (date_trunc('week',current_date)::date-21,date_trunc('week',current_date)::date-15,'Jadual Mingguan Operasi Keselamatan','Dikunci',2,1,date_trunc('week',current_date)-interval '23 day','Dikunci selepas semakan kehadiran.'),
 (date_trunc('week',current_date)::date-14,date_trunc('week',current_date)::date-8,'Jadual Mingguan Operasi Keselamatan','Dikunci',2,1,date_trunc('week',current_date)-interval '16 day','Dikunci selepas semakan kehadiran.'),
 (date_trunc('week',current_date)::date-7,date_trunc('week',current_date)::date-1,'Jadual Mingguan Operasi Keselamatan','Dikunci',2,1,date_trunc('week',current_date)-interval '9 day','Minggu lepas; dikunci selepas semakan kehadiran.'),
 (date_trunc('week',current_date)::date+7,date_trunc('week',current_date)::date+13,'Jadual Mingguan Operasi Keselamatan','Draf',2,null,null,'Draf minggu hadapan; belum disahkan oleh Pentadbir.');
update tbl_jadual_bertugas s set id_jadual_mingguan=w.id_jadual_mingguan from tbl_jadual_mingguan w where s.tarikh_tugas between w.tarikh_mula and w.tarikh_tamat;

-- Every report author was rostered at that post on the report date (the review screen checks this).
insert into tbl_jadual_bertugas(id_jadual_mingguan,id_pengguna,id_pos,tarikh_tugas,syif,masa_mula,masa_tamat,status_bertugas,dicipta_oleh)
select distinct on (l.id_pengguna,l.tarikh_laporan) w.id_jadual_mingguan,l.id_pengguna,l.id_pos,l.tarikh_laporan,l.syif,
  case l.syif when 'Pagi' then time '07:00' when 'Petang' then time '14:45' when 'Malam' then time '23:00' else time '07:00' end,
  case l.syif when 'Pagi' then time '16:00' when 'Petang' then time '23:45' when 'Malam' then time '08:00' else time '17:00' end,
  'Dijadualkan',2
from tbl_laporan_harian l join tbl_jadual_mingguan w on l.tarikh_laporan between w.tarikh_mula and w.tarikh_tamat
where not exists(select 1 from tbl_jadual_bertugas x where x.id_pengguna=l.id_pengguna and x.tarikh_tugas=l.tarikh_laporan)
order by l.id_pengguna,l.tarikh_laporan,l.id_laporan;

-- Fill every post requirement with a rotation: slot k on day i goes to guard (k+3i) mod guards.
-- Night slots are ordered last, so a guard never moves from a night shift straight to a morning shift.
insert into tbl_jadual_bertugas(id_jadual_mingguan,id_pengguna,id_pos,tarikh_tugas,syif,masa_mula,masa_tamat,status_bertugas,dicipta_oleh)
with slots as (
  select row_number() over (order by case k.syif when 'Pagi' then 1 when 'Office Hour' then 2 when 'Petang' then 3 else 4 end,k.id_pos,n)-1 as k,k.id_pos,k.syif,n
  from tbl_keperluan_pos k cross join generate_series(1,k.bilangan_diperlukan) n where k.status_aktif
), guards as (
  select row_number() over (order by id_pengguna)-1 as g,id_pengguna from tbl_pengguna join tbl_peranan using(id_peranan)
  where nama_peranan='Pengawal Keselamatan' and status_akaun='Aktif'
), days as (
  select d::date as tarikh,(d::date-(date_trunc('week',current_date)::date-28)) as i
  from generate_series(date_trunc('week',current_date)-interval '28 day',date_trunc('week',current_date)+interval '13 day','1 day') d
)
select w.id_jadual_mingguan,g.id_pengguna,s.id_pos,d.tarikh,s.syif,
  case s.syif when 'Pagi' then time '07:00' when 'Petang' then time '14:45' when 'Malam' then time '23:00' else time '07:00' end,
  case s.syif when 'Pagi' then time '16:00' when 'Petang' then time '23:45' when 'Malam' then time '08:00' else time '17:00' end,
  'Dijadualkan',2
from days d cross join slots s
join guards g on g.g=(s.k+3*d.i)%(select count(*) from guards)
join tbl_jadual_mingguan w on d.tarikh between w.tarikh_mula and w.tarikh_tamat
where not exists(select 1 from tbl_jadual_bertugas x where x.id_pengguna=g.id_pengguna and x.tarikh_tugas between d.tarikh-1 and d.tarikh+1)
  and s.n>(select count(*) from tbl_jadual_bertugas x where x.id_pos=s.id_pos and x.syif=s.syif and x.tarikh_tugas=d.tarikh);

-- Attendance for generated shifts: finished shifts checked out, a few absences, running shifts checked in.
insert into tbl_kehadiran_tugas(id_jadual,id_pengguna,masa_check_in,masa_check_out,status_kehadiran,catatan)
select id_jadual,id_pengguna,
  case when absent then null else start_at+((id_jadual*7)%15-8)*interval '1 minute' end,
  case when absent or end_at>localtimestamp then null else end_at+((id_jadual*5)%10)*interval '1 minute' end,
  case when absent then 'Tidak Hadir' when end_at>localtimestamp then 'Hadir' else 'Selesai' end,
  case when absent then 'Tidak hadir tanpa notis; pengganti dipanggil.' end
from (select s.*,s.tarikh_tugas+s.masa_mula as start_at,
        s.tarikh_tugas+s.masa_tamat+case when s.masa_tamat<s.masa_mula then interval '1 day' else interval '0' end as end_at,
        s.id_jadual%23=0 as absent
      from tbl_jadual_bertugas s) s
where start_at<=localtimestamp and not exists(select 1 from tbl_kehadiran_tugas k where k.id_jadual=s.id_jadual);
update tbl_jadual_bertugas s set status_bertugas=k.status_kehadiran from tbl_kehadiran_tugas k where k.id_jadual=s.id_jadual and k.status_kehadiran in ('Hadir','Selesai','Tidak Hadir');

-- Notifications for each role (High/Critical alerts for chiefs come from the NLP pipeline).
insert into tbl_notifikasi(id_pengguna,tajuk_notifikasi,mesej_notifikasi,jenis_notifikasi,tahap_keutamaan,status_bacaan,tarikh_hantar)
select g.id_pengguna,'Jadual bertugas tersedia','Semak tugasan anda bagi minggu '||to_char(date_trunc('week',current_date),'DD/MM/YYYY')||'.','Jadual Bertugas','Medium',
  case when g.id_pengguna in (3,4,5) then 'Belum Dibaca' else 'Dibaca' end,date_trunc('week',current_date)-interval '2 day'+interval '10 hour'
from tbl_pengguna g join tbl_peranan r using(id_peranan) where r.nama_peranan='Pengawal Keselamatan' and g.status_akaun='Aktif';

insert into tbl_notifikasi(id_pengguna,id_laporan,tajuk_notifikasi,mesej_notifikasi,jenis_notifikasi,tahap_keutamaan,status_bacaan,tarikh_hantar)
select l.id_pengguna,l.id_laporan,
  case when l.status_laporan='Diluluskan' then 'Laporan diluluskan' else 'Laporan ditolak' end,
  'Laporan '||l.tajuk_laporan||case when l.status_laporan='Diluluskan' then ' telah diluluskan oleh Ketua Pengawal.' else ' memerlukan maklumat tambahan.' end,
  'Semakan Laporan',case when l.status_laporan='Ditolak' then 'Medium' else 'Low' end,
  case when l.tarikh_laporan<current_date-5 then 'Dibaca' else 'Belum Dibaca' end,p.tarikh_pengesahan
from tbl_laporan_harian l join tbl_pengesahan_laporan p using(id_laporan) where l.id_pengguna in (3,4,5);

insert into tbl_notifikasi(id_pengguna,id_laporan,id_tindakan,tajuk_notifikasi,mesej_notifikasi,jenis_notifikasi,tahap_keutamaan,status_bacaan,tarikh_hantar)
select 1,l.id_laporan,t.id_tindakan,'Tindakan susulan diperlukan','Laporan '||l.tajuk_laporan||' diluluskan dan memerlukan tindakan susulan.','Tindakan Susulan',coalesce(t.tahap_keutamaan,'Medium'),
  case when t.status_tindakan='Selesai' then 'Dibaca' else 'Belum Dibaca' end,l.tarikh_laporan+l.masa_laporan+interval '3 hour'
from tbl_laporan_harian l left join tbl_tindakan_susulan t using(id_laporan)
where (t.id_tindakan is not null or l.perlu_tindakan_susulan) and l.tarikh_laporan>=current_date-14;

insert into tbl_notifikasi(id_pengguna,tajuk_notifikasi,mesej_notifikasi,jenis_notifikasi,tahap_keutamaan,tarikh_hantar) values
 (2,'Draf jadual minggu hadapan','Draf jadual minggu '||to_char(date_trunc('week',current_date)+interval '7 day','DD/MM/YYYY')||' sedia untuk disemak.','Jadual Bertugas','Medium',localtimestamp-interval '5 hour'),
 (1,'Draf jadual menunggu pengesahan','Ketua Pengawal telah menyediakan draf jadual minggu hadapan.','Jadual Bertugas','Medium',localtimestamp-interval '4 hour');

-- Audit trail covering logins, reports, reviews, follow-up, scheduling and administration.
insert into tbl_audit_trail(id_pengguna,modul_sistem,jenis_aktiviti,penerangan_aktiviti,rekod_terlibat,alamat_ip,peranti_pengguna,status_aktiviti,tarikh_masa_aktiviti)
select l.id_pengguna,'Operasi','SUBMIT_REPORT','Laporan harian dihantar','Laporan #'||l.id_laporan,'10.10.2.'||(20+l.id_pengguna),'Mozilla/5.0 (Android 14; Mobile)','Berjaya',l.tarikh_laporan+l.masa_laporan
from tbl_laporan_harian l
union all
select p.id_pengguna_pengesah,'Operasi','REVIEW_REPORT','Laporan '||lower(p.status_pengesahan),'Laporan #'||p.id_laporan,'10.10.1.12','Mozilla/5.0 (Windows NT 10.0; Win64; x64)','Berjaya',p.tarikh_pengesahan
from tbl_pengesahan_laporan p
union all
select 1,'Operasi',case when t.status_tindakan='Selesai' then 'UPDATE_ACTION' else 'CREATE_ACTION' end,'Tindakan susulan '||lower(t.status_tindakan),'Tindakan #'||t.id_tindakan,'10.10.1.10','Mozilla/5.0 (Windows NT 10.0; Win64; x64)','Berjaya',t.tarikh_mula+time '14:00'
from tbl_tindakan_susulan t
union all
select u,'Operasi','LOGIN_SUCCESS','Log masuk berjaya','Pengguna #'||u,ip,dev,'Berjaya',current_date-d+t::time
from (values (1,0,'08:02','10.10.1.10','Mozilla/5.0 (Windows NT 10.0; Win64; x64)'),(2,0,'07:55','10.10.1.12','Mozilla/5.0 (Windows NT 10.0; Win64; x64)'),
             (3,0,'06:58','10.10.2.23','Mozilla/5.0 (Android 14; Mobile)'),(4,0,'06:55','10.10.2.24','Mozilla/5.0 (Android 14; Mobile)'),
             (5,1,'22:52','10.10.2.25','Mozilla/5.0 (Android 14; Mobile)'),(1,1,'08:10','10.10.1.10','Mozilla/5.0 (Windows NT 10.0; Win64; x64)'),
             (2,1,'08:01','10.10.1.12','Mozilla/5.0 (Windows NT 10.0; Win64; x64)'),(1,2,'08:15','10.10.1.10','Mozilla/5.0 (Windows NT 10.0; Win64; x64)')) v(u,d,t,ip,dev)
union all
select null,'Operasi','LOGIN_FAILED','Kata laluan tidak sah','nama_pengguna: kumar','10.10.2.25','Mozilla/5.0 (Android 14; Mobile)','Gagal',current_date-1+time '22:50'
union all
select 2,'Operasi','CREATE_SCHEDULE_WEEK','Minggu jadual dicipta','Jadual #'||id_jadual_mingguan,'10.10.1.12','Mozilla/5.0 (Windows NT 10.0; Win64; x64)','Berjaya',tarikh_mula-interval '4 day'+interval '9 hour'
from tbl_jadual_mingguan
union all
select 1,'Operasi','UPDATE_WEEK_STATUS','Status jadual: '||status_jadual,'Jadual #'||id_jadual_mingguan,'10.10.1.10','Mozilla/5.0 (Windows NT 10.0; Win64; x64)','Berjaya',tarikh_mula-interval '2 day'+interval '10 hour'
from tbl_jadual_mingguan where status_jadual<>'Draf'
union all
select 1,'Operasi','UPDATE_POST_REQUIREMENT','Keperluan pos Lobi Utama syif Pagi: 2 pengawal','Pos #1','10.10.1.10','Mozilla/5.0 (Windows NT 10.0; Win64; x64)','Berjaya',current_date-6+time '11:20'
union all
select 1,'Operasi','UPDATE_USER','Status akaun dikemas kini','Pengguna #27','10.10.1.10','Mozilla/5.0 (Windows NT 10.0; Win64; x64)','Berjaya',current_date-4+time '15:05';

commit;
