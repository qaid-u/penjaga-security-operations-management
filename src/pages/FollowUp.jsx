import { riskLabel } from '../utils/riskLabel.js';
import { useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Eye, X, ClipboardCheck, ChevronDown, Plus, CheckCircle2, Clock, CircleDot } from 'lucide-react';
import api from '../api/axios';
import { ROLE, notifyAction, notifyError, notifySuccess } from '../utils/helpers';
import { PageHeader, Card, AlertMessage, Field, Input, Select, Textarea, Button, Badge, EmptyState, AttachmentLinks, Pagination, LoadingState } from '../components/ui';
import { HelpTip } from '../components/Help';
import { ReportDetailContent } from '../components/ReportDetailContent';
import { klToday } from '../utils/periodRange';

const newForm = () => ({ status_tindakan: 'Baru', tahap_keutamaan: 'High', tarikh_mula: klToday() });
const reportWhen = (r) => `${r.tarikh_laporan?.slice(0, 10) || '-'} ${r.masa_laporan?.slice(0, 5) || ''}`.trim();
const statusIcons = { Baru: CircleDot, 'Dalam Tindakan': Clock, Selesai: CheckCircle2 };
const priorityFor = (risk) => (risk === 'Critical' || risk === 'High' ? risk : 'Medium');

export function FollowUp({ auth }) {
  const canManageFollowUp = auth.user?.nama_peranan === ROLE.admin;
  const [actionPage,setActionPage] = useState(1);
  const [candidatePage, setCandidatePage] = useState(1);
  const [creating, setCreating] = useState(false);
  const queryClient = useQueryClient();
  const [form, setForm] = useState(newForm);
  const [filters, setFilters] = useState({ status: '', priority: '', search: '' });
  const [reportSearch, setReportSearch] = useState('');
  const [notes, setNotes] = useState({});
  const [progressNotes, setProgressNotes] = useState({});
  const [requestNotes, setRequestNotes] = useState({});
  const [progressFiles, setProgressFiles] = useState({});
  const [requestFiles, setRequestFiles] = useState({});
  const [reportDetail, setReportDetail] = useState(null);
  const createPanel = useRef(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const linkedId = Number(searchParams.get('tindakan')) || null;

  const actionsQuery = useQuery({ queryKey: ['actions'], refetchInterval: 30000, queryFn: async ({ signal }) => (await api.get('/actions', { signal })).data });
  const candidatesQuery = useQuery({ queryKey: ['follow-up-reports', reportSearch, candidatePage], queryFn: async ({ signal }) => (await api.get('/reports', { signal, params: { follow_up: 'pending', search: reportSearch, page: candidatePage, limit: 50 } })).data, refetchInterval: 30000 });
  const chiefsQuery = useQuery({ queryKey: ['users'], queryFn: async ({ signal }) => (await api.get('/users', { signal })).data, enabled: canManageFollowUp });
  const chiefs = (chiefsQuery.data || []).filter((u) => u.nama_peranan === ROLE.chief && u.status_akaun === 'Aktif');
  const actions = actionsQuery.data || [];
  const filteredReportsForAction = candidatesQuery.data?.data || [];
  const candidateTotal = candidatesQuery.data?.meta?.total ?? filteredReportsForAction.length;
  const changeCandidatePage = page => { setCandidatePage(page); setForm(current => ({ ...current, id_laporan: '' })); };
  const load = () => Promise.all([queryClient.invalidateQueries({ queryKey: ['actions'] }), queryClient.invalidateQueries({ queryKey: ['follow-up-reports'] }), queryClient.invalidateQueries({ queryKey: ['dashboard'] })]);

  const startAction = report => {
    setForm(current => ({ ...current, id_laporan: String(report.id_laporan), tahap_keutamaan: priorityFor(report.tahap_risiko) }));
    createPanel.current.open = true;
    createPanel.current.scrollIntoView({ block: 'start' });
  };

  const loadReportDetail = async (id) => {
    try {
      const { data } = await api.get(`/reports/${id}`);
      setReportDetail(data);
      notifyAction('Laporan asal dibuka');
    } catch (error) {
      notifyError(error, 'Laporan asal gagal dibuka');
    }
  };

  const create = async (e) => {
    e.preventDefault();
    if (creating) return;
    setCreating(true);
    try {
      await api.post('/actions', { ...form, id_laporan: Number(form.id_laporan) });
      setForm(newForm());
      setCandidatePage(1);
      notifySuccess('Tindakan susulan disimpan');
      load();
    } catch (error) {
      notifyError(error, 'Tindakan gagal disimpan');
    } finally { setCreating(false); }
  };

  const update = async (id, status_tindakan) => {
    try {
      await api.patch(`/actions/${id}`, { status_tindakan, catatan_tindakan: notes[id] || undefined });
      setNotes((prev) => ({ ...prev, [id]: '' }));
      notifySuccess(`Status tindakan: ${status_tindakan}`);
      load();
    } catch (error) {
      notifyError(error, 'Status tindakan gagal dikemas kini');
    }
  };

  const markSeen = async (action) => {
    const unseen = (action.progress_notes || []).filter((note) => note.jenis_progress === 'Kemaskini Ketua' && !note.dilihat_admin);
    if (!unseen.length) return;
    try {
      await api.post(`/actions/${action.id_tindakan}/progress/seen`, { upToId: Math.max(...unseen.map((note) => note.id_progress)) });
      queryClient.invalidateQueries({ queryKey: ['actions'] });
    } catch {
      // The notes stay marked as unseen and are sent again the next time the history is opened.
    }
  };

  const submitProgress = async (id) => {
    try {
      const body = new FormData();
      body.append('catatan_progress', progressNotes[id] || '');
      Array.from(progressFiles[id] || []).forEach((file) => body.append('lampiran_fail', file));
      await api.post(`/actions/${id}/progress`, body, { headers: { 'Content-Type': 'multipart/form-data' } });
      setProgressNotes((prev) => ({ ...prev, [id]: '' }));
      setProgressFiles((prev) => ({ ...prev, [id]: [] }));
      notifySuccess('Progress dihantar kepada Admin untuk semakan');
      load();
    } catch (error) {
      notifyError(error, 'Progress gagal dihantar');
    }
  };

  const requestChiefUpdate = async (id) => {
    try {
      const body = new FormData();
      body.append('catatan_progress', requestNotes[id] || '');
      Array.from(requestFiles[id] || []).forEach((file) => body.append('lampiran_fail', file));
      await api.post(`/actions/${id}/request-update`, body, { headers: { 'Content-Type': 'multipart/form-data' } });
      setRequestNotes((prev) => ({ ...prev, [id]: '' }));
      setRequestFiles((prev) => ({ ...prev, [id]: [] }));
      notifySuccess('Permintaan kemaskini dihantar kepada Ketua');
      load();
    } catch (error) {
      notifyError(error, 'Permintaan kemaskini gagal dihantar');
    }
  };

  // Who the thread is waiting on, shown on the closed record so nobody has to open each one.
  const threadState = action => {
    const notes = action.progress_notes || [];
    if (notes.some(note => note.perlu_respon_ketua)) return canManageFollowUp ? { label: 'Menunggu balasan Ketua', tone: 'Medium' } : { label: 'Perlu balasan anda', tone: 'High' };
    if (canManageFollowUp && notes.some(note => note.jenis_progress === 'Kemaskini Ketua' && !note.dilihat_admin)) return { label: 'Balasan baharu Ketua', tone: 'High' };
    return null;
  };

  const filteredActions = actions.filter((action) => {
    if (linkedId) return action.id_tindakan === linkedId;
    const search = filters.search.toLowerCase();
    const matchesSearch = !search || [action.tajuk_laporan, action.pegawai_bertanggungjawab, action.nama_pos, action.nama_penuh, action.tindakan_diambil].some((value) => String(value || '').toLowerCase().includes(search));
    const matchesStatus = !filters.status || action.status_tindakan === filters.status;
    return matchesSearch && matchesStatus;
  });

  const actionPages=Math.max(1,Math.ceil(filteredActions.length/6));
  const shownPage=Math.min(actionPage,actionPages);
  const visibleActions=filteredActions.slice((shownPage-1)*6,shownPage*6);

  return (
    <div className="desktop-ops space-y-5">
      <PageHeader
        title="Tindakan Susulan"
        description={canManageFollowUp ? 'Admin mengurus, mengemas kini dan menutup tindakan untuk insiden berisiko.' : 'Ketua boleh memantau tindakan susulan selepas laporan diluluskan.'}
      />
      {candidatesQuery.isError && <AlertMessage>Laporan menunggu tindakan belum dapat dimuatkan. <button type="button" className="underline" onClick={() => candidatesQuery.refetch()}>Cuba lagi</button></AlertMessage>}
      {/* Approved reports have no action row yet, so without this list they appear nowhere on the page. */}
      {candidateTotal > 0 && (
        <Card title={`Menunggu tindakan (${candidateTotal})`}>
          <p className="mb-3 text-sm text-secondary-token">Laporan diluluskan yang belum ada tindakan susulan. {canManageFollowUp ? 'Cipta tindakan untuk setiap laporan.' : 'Admin perlu cipta tindakan.'}</p>
          <ul className="space-y-2">
            {filteredReportsForAction.map(r => <li key={r.id_laporan} className="app-row flex flex-wrap items-center gap-2 rounded-md border p-3 text-sm">
              <span className="min-w-0 basis-full break-words sm:basis-0 sm:flex-1"><strong className="block text-primary-token">#{r.id_laporan} {r.tajuk_laporan}</strong>{r.nama_pos || '-'} · {reportWhen(r)}</span>
              <Badge tone={r.tahap_risiko}>{r.tahap_risiko}</Badge>
              <Button variant="ghost" aria-label={`Lihat laporan ${r.id_laporan}`} onClick={() => loadReportDetail(r.id_laporan)}><Eye size={16} /> Lihat</Button>
              {canManageFollowUp && <Button aria-label={`Cipta tindakan untuk laporan ${r.id_laporan}`} onClick={() => startAction(r)}>Cipta tindakan</Button>}
            </li>)}
          </ul>
          <Pagination page={candidatePage} totalPages={candidatesQuery.data?.meta?.totalPages || 1} onPageChange={changeCandidatePage} />
        </Card>
      )}
      <div className="space-y-5">
        <HelpTip slug={canManageFollowUp ? 'tindakan-admin' : 'tindakan-ketua'} label="Maksud status tindakan">Baru: belum dimulakan. Dalam Tindakan: sedang dibuat. Selesai: ditutup. Hanya Admin boleh menukar status.</HelpTip>
        {canManageFollowUp && <details ref={createPanel} data-tour="tindakan-baharu" className="workspace-disclosure"><summary><Plus size={16} className="inline mr-2"/>Tambah tindakan baharu <small>{candidateTotal} laporan menunggu tindakan</small></summary><div className="max-w-3xl">
          <form onSubmit={create} className="space-y-3">
            <Field label="Cari laporan">
              <Input placeholder="Cari tajuk, pengawal atau pos" value={reportSearch} onChange={e => { setReportSearch(e.target.value); changeCandidatePage(1); }} />
            </Field>
            {candidatesQuery.isError && <AlertMessage>Pilihan laporan belum dapat dimuatkan. <button type="button" className="underline" onClick={() => candidatesQuery.refetch()}>Cuba lagi</button></AlertMessage>}
            {candidatesQuery.isLoading && <p role="status">Memuatkan pilihan laporan...</p>}
            <Field label="Laporan">
              <Select required value={form.id_laporan || ''} onChange={(e) => setForm({ ...form, id_laporan: e.target.value, tahap_keutamaan: priorityFor(filteredReportsForAction.find((r) => String(r.id_laporan) === e.target.value)?.tahap_risiko) })}>
                <option value="">Pilih laporan diluluskan</option>
                {filteredReportsForAction.map((r) => <option key={r.id_laporan} value={r.id_laporan}>{r.tajuk_laporan} - {r.nama_pos} - {reportWhen(r)} - {riskLabel(r.tahap_risiko)}</option>)}
              </Select>
            </Field>
            {!candidatesQuery.isPending && !candidatesQuery.isError && !filteredReportsForAction.length && <AlertMessage type="success">Tiada laporan diluluskan yang sepadan dan memerlukan tindakan susulan.</AlertMessage>}
            <Field label="Pegawai bertanggungjawab"><Select required value={form.pegawai_bertanggungjawab || ''} onChange={(e) => setForm({ ...form, pegawai_bertanggungjawab: e.target.value })}><option value="">Pilih pegawai</option>{chiefs.map((u) => <option key={u.id_pengguna} value={u.nama_penuh}>{u.nama_penuh}</option>)}</Select></Field>
            {chiefsQuery.isError && <AlertMessage>Senarai pegawai belum dapat dimuatkan. <button type="button" className="underline" onClick={() => chiefsQuery.refetch()}>Cuba lagi</button></AlertMessage>}
            <Field label="Tindakan diambil"><Textarea required rows={4} value={form.tindakan_diambil || ''} onChange={(e) => setForm({ ...form, tindakan_diambil: e.target.value })} /></Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Keutamaan"><Select value={form.tahap_keutamaan} onChange={(e) => setForm({ ...form, tahap_keutamaan: e.target.value })}>{['Medium', 'High', 'Critical'].map(value => <option key={value} value={value}>{riskLabel(value)}</option>)}</Select></Field>
              <Field label="Tarikh mula"><Input type="date" value={form.tarikh_mula || ''} onChange={(e) => setForm({ ...form, tarikh_mula: e.target.value })} /></Field>
            </div>
            <Field label="Catatan awal"><Textarea rows={3} value={form.catatan_tindakan || ''} onChange={(e) => setForm({ ...form, catatan_tindakan: e.target.value })} /></Field>
            <Button className="w-full sm:w-auto" disabled={creating || candidatesQuery.isPending || candidatesQuery.isError}>{creating ? 'Menyimpan...' : 'Simpan tindakan'}</Button>
          </form>
        </div></details>}
        <div className="space-y-5">
          <div className="ops-action-filter"><div className="ops-status-chips" aria-label="Status tindakan pantas">{[['','Semua'],['Baru','Baru'],['Dalam Tindakan','Dalam tindakan'],['Selesai','Selesai']].map(([value,label])=><button key={value} data-status={value} aria-pressed={filters.status===value} onClick={()=>{setFilters({...filters,status:value});setActionPage(1);}}>{value==='Selesai'?<CheckCircle2 size={15}/>:value==='Baru'?<CircleDot size={15}/>:<Clock size={15}/>}<span>{label}</span><strong>{actions.filter(a=>!value||a.status_tindakan===value).length}</strong></button>)}</div>
            <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-[minmax(260px,1fr)_220px]">
              <Input aria-label="Cari tindakan" placeholder="Cari laporan, pegawai, pos" value={filters.search} onChange={(e) => {setFilters({ ...filters, search: e.target.value });setActionPage(1);}} />
              <Select aria-label="Status tindakan" value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })}><option value="">Semua status</option><option>Baru</option><option>Dalam Tindakan</option><option>Selesai</option></Select>
            </div>
          </div>
          <div data-tour="tindakan-senarai"><Card title="Senarai Tindakan">
            {linkedId && <Button variant="ghost" className="mb-3" onClick={() => setSearchParams({})}>Lihat semua tindakan</Button>}
            <p className="mb-3 text-sm text-secondary-token">{filteredActions.length} daripada {actions.length} tindakan dipaparkan.</p>
            {actionsQuery.isError && <AlertMessage>Tindakan belum dapat dimuatkan. <button type="button" className="underline" onClick={() => actionsQuery.refetch()}>Cuba lagi</button></AlertMessage>}
            {actionsQuery.isPending ? <LoadingState message="Memuatkan tindakan..." /> : actionsQuery.isError ? null : filteredActions.length ? visibleActions.map((a) => (
              <details key={a.id_tindakan} open={linkedId === a.id_tindakan || undefined} className="ops-post-record ops-action-record">
                <summary><ClipboardCheck size={19}/><span className="ops-record-heading"><strong>{a.tajuk_laporan}</strong><small>{a.nama_pos||'-'} · {a.pegawai_bertanggungjawab||'-'}</small></span><span className="ops-action-badges">{threadState(a) && <Badge tone={threadState(a).tone}>{threadState(a).label}</Badge>}<span className="ops-status-badge" data-status={a.status_tindakan}>{a.status_tindakan}</span><Badge tone={a.tahap_keutamaan}>{a.tahap_keutamaan}</Badge></span><ChevronDown size={17} className="ops-chevron"/></summary>
                <div className="ops-record-body">
                <p className="mt-2">{a.tindakan_diambil}</p>
                <p className="mt-1">Pegawai: {a.pegawai_bertanggungjawab}</p>
                <Button className="mt-3 w-full justify-center sm:w-auto" variant="ghost" onClick={() => loadReportDetail(a.id_laporan)}><Eye size={16} /> Lihat laporan asal</Button>
                <details className="workspace-disclosure mt-4" open={linkedId === a.id_tindakan || undefined} onToggle={(e) => { if (canManageFollowUp && e.currentTarget.open) markSeen(a); }}><summary>Kemas kini & sejarah <small>{a.progress_notes?.length || 0} catatan</small></summary>
                {a.catatan_tindakan && <p className="mt-1">Catatan: {a.catatan_tindakan}</p>}
                {a.progress_notes?.length > 0 && (
                  <div className="mt-3 space-y-2">
                    <p className="label-caps">Perbualan Admin dan Ketua</p>
                    {a.progress_notes.map((progress) => (
                      <div key={progress.id_progress} className={`rounded-lg border p-3 ${progress.id_pengguna === auth.user?.id_pengguna ? 'ml-6 bg-slate-50' : 'mr-6 bg-white'} ${progress.perlu_respon_ketua ? 'border-amber-300' : ''}`}>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <strong className="text-sm text-primary-token">{progress.nama_penuh} · {progress.nama_peranan}</strong>
                          {progress.perlu_respon_ketua && <Badge tone="Medium">Belum dibalas</Badge>}
                        </div>
                        <p className="mt-2">{progress.catatan_progress}</p>
                        <AttachmentLinks value={progress.lampiran_fail} label="Bukti" />
                        <p className="text-data">{new Date(progress.tarikh_progress).toLocaleString()}{progress.jenis_progress !== 'Permintaan Admin' && ` - ${progress.dilihat_admin ? 'Dilihat Admin' : 'Belum dilihat Admin'}`}</p>
                      </div>
                    ))}
                  </div>
                )}
                {a.status_tindakan === 'Selesai' ? <p className="workspace-note mt-3">Tindakan ditutup. {canManageFollowUp ? 'Tukar status untuk menyambung perbualan.' : 'Hubungi Admin jika perlu dibuka semula.'}</p>
                : canManageFollowUp ? <div className="mt-3 grid gap-2">
                  <Textarea rows={2} aria-label="Mesej kepada Ketua" placeholder="Mesej kepada Ketua, contoh: Sila lampirkan gambar pintu terkini." value={requestNotes[a.id_tindakan] || ''} onChange={(e) => setRequestNotes({ ...requestNotes, [a.id_tindakan]: e.target.value })} />
                  <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
                    <Input type="file" aria-label="Lampiran" multiple accept="image/png,image/jpeg,image/webp,application/pdf" onChange={(e) => setRequestFiles({ ...requestFiles, [a.id_tindakan]: Array.from(e.target.files || []) })} />
                    <Button type="button" disabled={!requestNotes[a.id_tindakan]?.trim()} onClick={() => requestChiefUpdate(a.id_tindakan)}>Minta kemaskini</Button>
                  </div>
                  {(requestFiles[a.id_tindakan] || []).length > 0 && <p className="text-data">{requestFiles[a.id_tindakan].length} lampiran dipilih.</p>}
                </div> : <div className="mt-3 grid gap-2">
                  <Textarea rows={2} aria-label="Mesej kepada Admin" placeholder="Mesej kepada Admin" value={progressNotes[a.id_tindakan] || ''} onChange={(e) => setProgressNotes({ ...progressNotes, [a.id_tindakan]: e.target.value })} />
                  <Input type="file" aria-label="Lampiran" multiple accept="image/png,image/jpeg,image/webp,application/pdf" onChange={(e) => setProgressFiles({ ...progressFiles, [a.id_tindakan]: Array.from(e.target.files || []) })} />
                  {(progressFiles[a.id_tindakan] || []).length > 0 && <p className="text-data">{progressFiles[a.id_tindakan].length} lampiran bukti dipilih.</p>}
                  <Button disabled={!progressNotes[a.id_tindakan]?.trim()} onClick={() => submitProgress(a.id_tindakan)}>Hantar progress kepada Admin</Button>
                  <p className="text-xs text-secondary-token">Hanya Pentadbir Sistem boleh menukar status.</p>
                </div>}
                {canManageFollowUp && <div className="mt-4 grid gap-2 border-t pt-3">
                  <p className="label-caps">Status tindakan</p>
                  <Textarea rows={1} aria-label="Catatan status" placeholder="Catatan status (pilihan)" value={notes[a.id_tindakan] || ''} onChange={(e) => setNotes({ ...notes, [a.id_tindakan]: e.target.value })} />
                  <div className="ops-status-actions">
                    {Object.entries(statusIcons).map(([status, Icon]) => <button type="button" key={status} data-status={status} aria-pressed={a.status_tindakan === status} disabled={a.status_tindakan === status} onClick={() => update(a.id_tindakan, status)}><Icon size={16} />{status}</button>)}
                  </div>
                </div>}
                </details>
                </div>
              </details>
            )) : <EmptyState title="Tiada tindakan" description="Tiada tindakan susulan sepadan dengan tapisan semasa." />}
            <Pagination page={shownPage} totalPages={actionPages} onPageChange={setActionPage}/>
          </Card></div>
        </div>
      </div>
      {reportDetail && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-[rgba(0,0,0,0.55)] p-0 sm:items-center sm:p-4">
          <div className="app-elevated motion-sheet max-h-[94vh] w-full overflow-y-auto rounded-t-lg border p-4 shadow-xl sm:max-w-5xl sm:rounded-lg lg:p-6">
            <div className="sticky top-0 z-10 -mx-4 -mt-4 mb-4 flex items-start justify-between gap-3 border-b bg-white px-4 py-4 lg:-mx-6 lg:-mt-6 lg:px-6">
              <div>
                <h2>Laporan Asal #{reportDetail.report.id_laporan}</h2>
                <p className="text-sm">Rujukan penuh laporan yang menjadi asas tindakan susulan.</p>
              </div>
              <Button variant="ghost" onClick={() => setReportDetail(null)}><X size={16} /> Tutup</Button>
            </div>
            <ReportDetailContent detail={reportDetail} />
          </div>
        </div>
      )}
    </div>
  );
}
