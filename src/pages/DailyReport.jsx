import { useCallback, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Camera, Eye, RotateCcw, TriangleAlert, X } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { ReportDetailContent } from '../components/ReportDetailContent';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../api/axios';
import { readStoredUser } from '../utils/sessionStorage';
import { maxEvidenceFiles, shiftForTime, shiftTimeLabel, notifyError, notifyAction, notifySuccess, statusTone } from '../utils/helpers';
import { dateDay, klDay, klTime, longDay, malayTime, pickDuty, reportForDuty, timeLeft } from '../utils/dutyReport';

import { HelpTip } from '../components/Help';
import { ClassificationSummary } from '../components/ClassificationSummary';
import '../components/nlp.css';
import { PageHeader, Card, Field, Select, Input, Textarea, ChecklistChoice, Button, AlertMessage, Badge, EmptyState, AttachmentLinks, LoadingState, Pagination } from '../components/ui';

const freshForm = () => ({ checklist: [] });
const fetchReports = (page) => async () => (await api.get('/reports', { params: { page, limit: 10 } })).data;

export function DailyReport() {
  const [view, setView] = useState('write');
  const [historyPage, setHistoryPage] = useState(1);
  const [analysis, setAnalysis] = useState(null);
  const [analysisJob, setAnalysisJob] = useState(null);
  const [submitted, setSubmitted] = useState(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedReport = searchParams.get('report');
  const selectedReportId = /^[1-9]\d*$/.test(requestedReport || '') ? Number(requestedReport) : null;
  const draftKey = `penjaga-draf-laporan-${readStoredUser()?.id_pengguna ?? ''}`;
  const [form, setForm] = useState(() => {
    try { return { ...freshForm(), ...JSON.parse(localStorage.getItem(draftKey) || '{}') }; } catch { return freshForm(); }
  });
  // shortcut: draft keeps text fields only (no evidence files), so a lost signal does not lose the narrative.
  useEffect(() => {
    const { lampiran_fail, ...draft } = form; // eslint-disable-line no-unused-vars
    localStorage.setItem(draftKey, JSON.stringify(draft));
  }, [form, draftKey]);
  const [fileKey, setFileKey] = useState(0);
  // Phones hide an empty note field until asked for.
  const [openNotes, setOpenNotes] = useState([]);
  const openNote = (id) => setOpenNotes((current) => current.includes(id) ? current : [...current, id]);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [previewUrls, setPreviewUrls] = useState([]);
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const previewUrlsRef = useRef([]);
  const queryClient = useQueryClient();
  // The confirmation renders under the long form, off screen on a phone.
  const savedRef = useRef(null);
  const sendingRef = useRef(false);
  useEffect(() => { savedRef.current?.scrollIntoView({ block: 'center' }); }, [submitted]);
  
  const { data: metaData, isPending: metaPending, isError: metaError, refetch: retryMeta } = useQuery({
    queryKey: ['meta'],
    queryFn: async () => {
      const res = await api.get('/meta');
      return res.data;
    }
  });

  const { data: reportsData, isPending: reportsPending, isError: reportsError, refetch: retryReports } = useQuery({
    queryKey: ['myReports', historyPage],
    queryFn: fetchReports(historyPage),
  });
  // The newest page (newest first) says whether this duty's report is already in.
  const latestQuery = useQuery({ queryKey: ['myReports', 1], queryFn: fetchReports(1) });

  const scheduleQuery = useQuery({
    queryKey: ['my-schedule'],
    queryFn: async () => (await api.get('/jadual/my-schedule')).data,
    retry: false,
  });
  // Ticks so the day, the current duty and the time left stay right while the page is open.
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const timer = setInterval(() => setNow(new Date()), 30000); return () => clearInterval(timer); }, []);
  const today = klDay(now);
  const clock = klTime(now);
  const schedule = Array.isArray(scheduleQuery.data) ? scheduleQuery.data : [];
  const { duty, next } = pickDuty(schedule, now);
  const idPos = form.id_pos ?? (duty ? String(duty.id_pos) : '');
  const syif = form.syif || duty?.syif || shiftForTime(clock);
  const latest = latestQuery.data?.data;
  const sent = latest && (duty ? reportForDuty(latest, duty) : latest.find((report) => report.tarikh_laporan === today));
  const remaining = duty ? duty.end - now : 0;
  const deadline = duty && `${longDay(duty.end)}, ${malayTime(duty.end)}`;
  const urgent = duty && !sent && remaining <= 3600000;
  const dutyMessage = scheduleQuery.isPending ? 'Memuatkan jadual anda...'
    : scheduleQuery.isError ? 'Jadual anda tidak dapat dimuatkan, jadi tempoh hantar tidak dapat dipaparkan.'
    : sent ? `Laporan ${duty ? 'untuk tugasan ini' : 'hari ini'} sudah dihantar pada ${dateDay(sent.tarikh_laporan)}, jam ${String(sent.masa_laporan).slice(0, 5)}.`
    : !duty ? `Tiada tugasan direkod untuk anda hari ini.${latest ? ' Laporan hari ini belum dihantar.' : ''}`
    : remaining <= 0 ? 'Tempoh hantar telah tamat. Hantar laporan sekarang juga; laporan akan ditanda lewat.'
    : remaining <= 3600000 ? 'Amaran: kurang 1 jam lagi. Hantar laporan sebelum tugasan tamat.'
    : latest ? 'Laporan untuk tugasan ini belum dihantar.' : 'Status penghantaran belum dapat disemak.';
  // The server dates a report by the day it is sent, so a night duty that began yesterday is not matched to it.
  const unlinkedNight = duty && duty.tarikh_tugas < today && !schedule.some((row) => row.tarikh_tugas === today && String(row.id_pos) === String(idPos));

  const detailQuery = useQuery({
    queryKey: ['ownReportDetail', selectedReportId],
    queryFn: async () => (await api.get(`/reports/${selectedReportId}`)).data,
    enabled: Boolean(selectedReportId),
    retry: false,
  });
  const closeDetail = useCallback(() => setSearchParams((current) => { const next = new URLSearchParams(current); next.delete('report'); return next; }), [setSearchParams]);
  useEffect(() => {
    if (!selectedReportId) return undefined;
    const closeOnEscape = (event) => { if (event.key === 'Escape') closeDetail(); };
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [selectedReportId, closeDetail]);

  const submitMutation = useMutation({
    mutationFn: async (body) => {
      const res = await api.post('/reports', body, { headers: { 'Content-Type': 'multipart/form-data' } });
      return res.data;
    },
    onSuccess: (data) => {
      setAnalysis(data.analysis || data.nlp || null);
      setAnalysisJob(data.analysisJob || null);
      setSubmitted(data.report);
      setHistoryPage(1);
      localStorage.removeItem(draftKey);
      setForm(freshForm());
      setOpenNotes([]);
      clearEvidenceFiles();
      setFileKey((prev) => prev + 1);
      notifySuccess('Laporan berjaya dihantar');
      queryClient.invalidateQueries({ queryKey: ['myReports'] });
    },
    onError: (error) => notifyError(error, 'Laporan gagal dihantar'),
  });

  const meta = metaData || { posts: [], categories: [], checklist: [] };
  const reports = reportsData?.data || [];
  
  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setCameraOpen(false);
  }, []);
  
  useEffect(() => { previewUrlsRef.current = previewUrls; }, [previewUrls]);
  useEffect(() => () => {
    stopCamera();
    previewUrlsRef.current.forEach((item) => { if (item.url) URL.revokeObjectURL(item.url); });
  }, [stopCamera]);
  
  const addEvidenceFiles = (files = []) => {
    const selectedFiles = Array.from(files).filter(Boolean);
    if (!selectedFiles.length) return;
    setForm((prev) => {
      const currentFiles = prev.lampiran_fail || [];
      const nextFiles = [...currentFiles, ...selectedFiles].slice(0, maxEvidenceFiles);
      if (currentFiles.length + selectedFiles.length > maxEvidenceFiles) notifyError({ message: `Maksimum ${maxEvidenceFiles} lampiran sahaja untuk satu laporan` });
      return { ...prev, lampiran_fail: nextFiles };
    });
    const nextPreviews = selectedFiles.map((file) => ({ name: file.name, url: file.type?.startsWith('image/') ? URL.createObjectURL(file) : '' }));
    setPreviewUrls((current) => [...current, ...nextPreviews].slice(0, maxEvidenceFiles));
  };
  
  const removeEvidenceFile = (index) => {
    setForm((prev) => ({ ...prev, lampiran_fail: (prev.lampiran_fail || []).filter((_, fileIndex) => fileIndex !== index) }));
    setPreviewUrls((current) => {
      const preview = current[index];
      if (preview?.url) URL.revokeObjectURL(preview.url);
      return current.filter((_, previewIndex) => previewIndex !== index);
    });
  };
  
  const clearEvidenceFiles = () => {
    previewUrls.forEach((item) => { if (item.url) URL.revokeObjectURL(item.url); });
    setPreviewUrls([]);
    setForm((prev) => ({ ...prev, lampiran_fail: [] }));
  };
  
  const openCamera = async () => {
    setCameraError('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Kamera tidak disokong oleh pelayar ini');
      notifyError({ message: 'Kamera tidak disokong oleh pelayar ini' });
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
      streamRef.current = stream;
      setCameraReady(false);
      setCameraOpen(true);
      notifyAction('Kamera dibuka');
      setTimeout(() => {
        if (videoRef.current) videoRef.current.srcObject = stream;
      }, 0);
    } catch {
      setCameraError('Kamera tidak dapat dibuka. Sila benarkan akses kamera atau guna lampiran fail.');
      notifyError({ message: 'Kamera tidak dapat dibuka' });
    }
  };
  
  const capturePhoto = async () => {
    const video = videoRef.current;
    // Without a decoded frame, drawImage leaves the canvas empty and the JPEG saves as solid black.
    if (!video?.videoWidth) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob((blob) => {
      if (!blob) return setCameraError('Gambar gagal ditangkap. Cuba sekali lagi.');
      const file = new File([blob], `bukti-laporan-${Date.now()}.jpg`, { type: 'image/jpeg' });
      addEvidenceFiles([file]);
      stopCamera();
      notifySuccess('Gambar bukti ditangkap');
    }, 'image/jpeg', 0.9);
  };
  
  const evidenceCount = (form.lampiran_fail || []).length;
  const getChecklistValue = (id) => form.checklist.find((item) => item.id_checklist === id);
  const setChecklist = (id, key, value) => setForm((prev) => ({ ...prev, checklist: [...prev.checklist.filter((i) => i.id_checklist !== id), { ...(prev.checklist.find((i) => i.id_checklist === id) || { id_checklist: id, jawapan: '' }), [key]: value }] }));
  
  const submit = (event) => {
    event.preventDefault();
    if (sendingRef.current) return;
    const unansweredChecklist = meta.checklist.filter((item) => !getChecklistValue(item.id_checklist)?.jawapan);
    if (unansweredChecklist.length) {
      notifyError({ message: `Sila jawab semua checklist. ${unansweredChecklist.length} item belum ditanda.` });
      return;
    }
    
    const body = new FormData();
    Object.entries({ ...form, syif, id_pos: Number(idPos), id_kategori_insiden: form.id_kategori_insiden ? Number(form.id_kategori_insiden) : '' }).forEach(([key, value]) => {
      if (key === 'checklist') body.append(key, JSON.stringify(value));
      else if (key !== 'lampiran_fail' && value !== undefined && value !== null) body.append(key, value);
    });
    (form.lampiran_fail || []).forEach((file) => body.append('lampiran_fail', file));

    
    // isPending updates only on the next render, which a double tap can beat.
    sendingRef.current = true;
    submitMutation.mutate(body, { onSettled: () => { sendingRef.current = false; } });
  };
  


  return (
    <div className="workspace-daily-form space-y-6 max-sm:space-y-3">
      <PageHeader title="Laporan harian" description="Rekodkan pemeriksaan dan kejadian semasa bertugas." />
      <div className="workspace-tabs" aria-label="Paparan laporan harian"><button aria-pressed={view === 'write'} onClick={() => setView('write')}>Tulis laporan</button><button aria-pressed={view === 'history'} onClick={() => { stopCamera(); setView('history'); }}>Laporan saya</button></div>
      <Card title="Laporan baharu" className={view === 'write' ? '' : 'hidden'}>
        {metaPending ? <LoadingState message="Memuatkan borang laporan..." /> : metaError ? <AlertMessage>Borang laporan belum dapat dimuatkan. <button type="button" className="underline" onClick={() => retryMeta()}>Cuba lagi</button></AlertMessage> : <form onSubmit={submit} className="space-y-4 max-sm:space-y-2">
          <section aria-label="Hari dan tempoh laporan" className="app-row space-y-2 rounded-md border p-3 text-sm max-sm:space-y-0.5 max-sm:p-2 max-sm:[&_p]:leading-snug">
            <p className="text-base font-semibold text-primary-token">Hari ini: {longDay(now)}</p>
            {duty ? <p>Tugas anda: {duty.nama_pos} · Syif {duty.syif} · {duty.masa_mula.slice(0, 5)}–{duty.masa_tamat.slice(0, 5)}{duty.tarikh_tugas !== today && ` (bermula ${dateDay(duty.tarikh_tugas)})`}</p> : null}
            {duty && !sent && <p className="text-base"><strong>Hantar sebelum: {deadline}</strong>{remaining > 0 && <span className="block text-sm max-sm:font-normal">Baki masa: {timeLeft(remaining)}</span>}</p>}
            <p role="status" className={urgent ? 'status-error flex items-start gap-2 rounded-md border px-3 py-2 font-semibold' : sent ? 'status-success rounded-md border px-3 py-2' : ''}>{urgent && <TriangleAlert size={18} aria-hidden="true" className="shrink-0" />}<span>{dutyMessage}</span></p>
            {unlinkedNight && !sent && <p>Laporan yang dihantar sekarang bertarikh hari ini, bukan tarikh tugasan bermula, jadi ia mungkin dipaparkan sebagai “Tiada tugasan direkod”.</p>}
            {next && <p>Tugasan seterusnya: {dateDay(next.tarikh_tugas)} · {next.nama_pos} · Syif {next.syif}</p>}
            <p className="text-data max-sm:!leading-snug" data-testid="masa-automatik">Laporan ini untuk hari ini. Tarikh dan masa direkodkan automatik<span className="max-sm:hidden"> oleh sistem apabila dihantar</span>.</p>
          </section>
          <p className="nlp-step-label"><span>1</span> Tugasan dan pos</p>
          <div data-tour="laporan-pos" className="grid gap-3 sm:grid-cols-2">
            <Field label="Pos kawalan"><Select required value={idPos} onChange={(e) => { setForm({ ...form, id_pos: e.target.value }); }}><option value="">Pilih pos</option>{meta.posts.map((p) => <option key={p.id_pos} value={p.id_pos}>{p.nama_pos}</option>)}</Select></Field>
            <div className="max-sm:[&>label]:flex max-sm:[&>label]:items-center max-sm:[&>label]:gap-3 max-sm:[&>label>span]:mb-0"><Field label="Syif"><Select value={syif} onChange={(e) => { setForm({ ...form, syif: e.target.value }); }}><option>Pagi</option><option>Petang</option><option>Malam</option><option>Office Hour</option></Select></Field></div>
          </div>
          {idPos && duty && String(duty.id_pos) !== String(idPos) && <AlertMessage>Anda ditugaskan di pos lain pada tarikh ini. Pastikan pos ini betul.</AlertMessage>}
          {idPos && !duty && scheduleQuery.isSuccess && <AlertMessage>Tiada tugasan direkod untuk anda pada tarikh ini. Ketua akan melihat amaran ini.</AlertMessage>}
          {syif !== 'Office Hour' && syif !== duty?.syif && syif !== shiftForTime(clock) && <AlertMessage>Syif {syif} tidak sepadan dengan masa {clock}. Semak syif dan masa.</AlertMessage>}
          <p className="nlp-step-label"><span>2</span> Ceritakan apa yang berlaku</p>
          <div data-tour="laporan-cerita"><Field label="Kandungan laporan (wajib)"><Textarea required maxLength={20000} placeholder="Nyatakan apa yang berlaku, lokasi dan tindakan yang telah diambil." rows={7} className="max-sm:h-24" value={form.kandungan_laporan || ''} onChange={(e) => { setForm({ ...form, kandungan_laporan: e.target.value }); }} /></Field></div>
          <p className="workspace-note">Kategori dan tahap risiko akan dicadangkan secara automatik selepas laporan dihantar.</p>
          <Field label="Tajuk laporan (wajib)"><Input maxLength={160} required value={form.tajuk_laporan || ''} onChange={(e) => setForm({ ...form, tajuk_laporan: e.target.value })} /></Field>
          <details className="nlp-disclosure"><summary>Nyatakan kategori sendiri (pilihan)</summary><p className="nlp-helper-hint mb-2">Sistem akan menganalisis kandungan secara automatik. Pilih kategori jika anda sudah mengenal pasti jenis laporan.</p><Field label="Kategori insiden pilihan"><Select value={form.id_kategori_insiden || ''} onChange={(e) => setForm({ ...form, id_kategori_insiden: e.target.value })}><option value="">Analisis secara automatik</option>{meta.categories.map((c) => <option key={c.id_kategori_insiden} value={c.id_kategori_insiden}>{c.nama_kategori}</option>)}</Select></Field></details>
          <div data-tour="laporan-checklist" className="space-y-2 max-sm:space-y-1.5">
            <p className="nlp-step-label"><span>3</span> Checklist pemeriksaan</p>
            <p className="text-sm">Tekan satu pilihan untuk setiap pemeriksaan. Checklist bermula kosong supaya setiap jawapan dibuat secara sengaja.</p>
            {meta.checklist.map((item) => {
              const current = getChecklistValue(item.id_checklist)?.jawapan || '';
              const note = getChecklistValue(item.id_checklist)?.catatan || '';
              const noteShown = Boolean(note) || current === 'Tidak' || openNotes.includes(item.id_checklist);
              const noteId = `catatan-${item.id_checklist}`;
              return (
                <div key={item.id_checklist} className="app-row grid gap-3 rounded-md border p-3 max-sm:gap-1.5 max-sm:px-2 max-sm:py-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="min-w-0 text-sm font-medium text-primary-token max-sm:leading-snug">{item.nama_checklist}</span>
                    {!noteShown && <Button type="button" variant="ghost" className="shrink-0 underline underline-offset-4 sm:hidden max-sm:-my-2 max-sm:!border-0 max-sm:!bg-transparent max-sm:px-1" aria-label={`Tambah catatan: ${item.nama_checklist}`} aria-expanded={false} aria-controls={noteId} onClick={() => { flushSync(() => openNote(item.id_checklist)); document.getElementById(noteId).focus(); }}>Tambah catatan</Button>}
                  </div>
                  <div className="grid grid-cols-3 gap-2 max-sm:grid-cols-[1fr_1fr_1.8fr] max-sm:gap-1.5 max-sm:[&>button]:px-1 max-sm:[&>button]:leading-tight">
                    {['Ya', 'Tidak', 'Tidak Berkaitan'].map((answer) => <ChecklistChoice key={answer} active={current === answer} aria-label={`${item.nama_checklist}: ${answer}`} onClick={() => setChecklist(item.id_checklist, 'jawapan', answer)}>{answer}</ChecklistChoice>)}
                  </div>
                  <Input id={noteId} className={noteShown ? '' : 'max-sm:hidden'} aria-label={`Catatan: ${item.nama_checklist}`} placeholder="Catatan jika perlu" value={note} onFocus={() => openNote(item.id_checklist)} onChange={(e) => setChecklist(item.id_checklist, 'catatan', e.target.value)} />
                </div>
              );
            })}
          </div>
          <div data-tour="laporan-bukti" className="gov-upload-panel space-y-3 rounded-2xl p-4 max-sm:space-y-2 max-sm:p-2.5">
            <p className="nlp-step-label"><span>4</span> Lampiran bukti</p>
            <p className="text-sm">Muat naik sehingga {maxEvidenceFiles} gambar/PDF, atau gunakan kamera beberapa kali jika terdapat lebih daripada satu isu.</p>
            <div className="grid grid-cols-2 items-start gap-2">
              <Button type="button" variant="ghost" onClick={openCamera}><Camera size={16} /> Guna kamera</Button>
              <div className="flex flex-wrap items-center gap-3 max-sm:flex-col max-sm:items-stretch max-sm:gap-1 max-sm:text-center">
                <label className="app-button-ghost inline-flex min-h-11 cursor-pointer items-center justify-center rounded-lg border px-4 py-2 text-sm font-medium focus-within:ring-2">
                  Pilih fail
                  <input key={fileKey} className="sr-only" type="file" multiple accept="image/png,image/jpeg,image/webp,application/pdf" onChange={(e) => { addEvidenceFiles(e.target.files || []); setFileKey((prev) => prev + 1); }} />
                </label>
                <span className="text-sm text-secondary-token">{evidenceCount ? `${evidenceCount} fail dipilih` : 'Tiada fail dipilih'}</span>
              </div>
            </div>
            {cameraError && <AlertMessage>{cameraError}</AlertMessage>}
            {cameraOpen && (
              <div className="app-row motion-pop space-y-3 rounded-md border p-3">
                <video ref={videoRef} onLoadedData={() => setCameraReady(true)} autoPlay playsInline muted className="aspect-video w-full rounded-md object-cover" />
                <div className="grid gap-2 sm:grid-cols-2">
                  <Button type="button" onClick={capturePhoto} disabled={!cameraReady}><Camera size={16} /> {cameraReady ? 'Tangkap gambar' : 'Menunggu kamera...'}</Button>
                  <Button type="button" variant="ghost" onClick={stopCamera}>Tutup kamera</Button>
                </div>
              </div>
            )}
            {previewUrls.length > 0 && (
              <div className="app-row motion-pop rounded-md border p-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  {previewUrls.map((file, index) => (
                    <div key={`${file.name}-${index}`} className="rounded-md border bg-white p-2">
                      {file.url ? <img src={file.url} alt={`Pratonton bukti ${index + 1}`} className="max-h-44 w-full rounded-md object-contain" /> : <div className="flex min-h-28 items-center justify-center rounded-md border border-dashed text-sm text-secondary-token">Fail PDF / dokumen</div>}
                      <p className="mt-2 truncate text-sm font-medium text-primary-token">{file.name}</p>
                      <Button type="button" variant="ghost" className="mt-2 w-full" onClick={() => removeEvidenceFile(index)}><RotateCcw size={16} /> Buang lampiran</Button>
                    </div>
                  ))}
                </div>
                <Button type="button" variant="ghost" className="mt-3 w-full sm:w-auto" onClick={() => { clearEvidenceFiles(); setFileKey((prev) => prev + 1); }}><RotateCcw size={16} /> Buang semua lampiran</Button>
              </div>
            )}
            {(form.lampiran_fail || []).length > 0 && <p className="text-data">{form.lampiran_fail.length} lampiran dipilih.</p>}
          </div>
          <p className="nlp-step-label"><span>5</span> Semak dan hantar</p>
          <dl className="app-row grid gap-x-4 gap-y-1 max-sm:gap-y-0 rounded-md border p-3 text-sm max-sm:grid-cols-2 sm:grid-cols-2">
            <div className="max-sm:col-span-2"><dt className="inline font-medium">Pos: </dt><dd className="inline">{meta.posts.find((p) => String(p.id_pos) === String(idPos))?.nama_pos || 'Belum dipilih'}</dd></div>
            <div className="max-sm:col-span-2"><dt className="inline font-medium">Syif: </dt><dd className="inline">{syif} ({shiftTimeLabel(syif)})</dd></div>
            <div className="max-sm:hidden"><dt className="inline font-medium">Tarikh / masa: </dt><dd className="inline">{longDay(now)} · direkod automatik semasa dihantar</dd></div>
            {duty && <div className="col-span-full sm:col-span-2"><dt className="inline font-medium">Hantar sebelum: </dt><dd className="inline">{sent ? 'Sudah dihantar untuk tugasan ini' : deadline}</dd></div>}
            <div><dt className="inline font-medium">Checklist: </dt><dd className="inline">{form.checklist.filter((item) => item.jawapan).length} / {meta.checklist.length} dijawab</dd></div>
            <div><dt className="inline font-medium">Lampiran: </dt><dd className="inline">{evidenceCount}</dd></div>
          </dl>
          <div>
            <HelpTip slug="tulis-laporan" label="Sebelum menghantar">Laporan yang dihantar tidak boleh diubah atau dipadam. Semak pos, tarikh dan kandungan dahulu.</HelpTip>
            <Button data-tour="laporan-hantar" className="w-full sm:w-auto" disabled={submitMutation.isPending}>{submitMutation.isPending ? 'Menghantar...' : 'Hantar laporan'}</Button>
          </div>
        </form>}
      </Card>
      <div className="space-y-5">
        {submitted && <div ref={savedRef} role="status"><AlertMessage type="success">Laporan berjaya disimpan. Analisis automatik diproses berasingan dan keputusan rasmi dibuat oleh Ketua Pengawal.</AlertMessage></div>}
        {submitted && <ClassificationSummary key={submitted.id_laporan} report={submitted} analysis={analysis} job={analysisJob} />}

        <Card title="Laporan Saya" className={view === 'history' ? '' : 'hidden'}>{reportsPending ? <LoadingState message="Memuatkan sejarah laporan..." /> : reportsError ? <AlertMessage>Sejarah laporan belum dapat dimuatkan. <button type="button" className="underline" onClick={() => retryReports()}>Cuba lagi</button></AlertMessage> : reports.length ? reports.map((report) => <div key={report.id_laporan} className="app-row mb-2 rounded-md border p-3 text-sm"><div className="flex justify-between gap-2"><span className="font-medium text-primary-token">{report.tajuk_laporan}</span><Badge tone={report.tahap_risiko}>{report.tahap_risiko}</Badge></div><div className="mt-2 flex flex-wrap gap-2"><Badge tone={statusTone(report.status_laporan)}>{report.status_laporan}</Badge>{report.lewat === true && <Badge tone="High">Lewat</Badge>}<span>{report.nama_pos}</span>{report.tarikh_laporan && <span>{dateDay(report.tarikh_laporan)}</span>}</div>{report.status_laporan === 'Ditolak' && <AlertMessage>Laporan ditolak. Semak catatan Ketua dan hantar laporan baharu jika pembetulan diperlukan.</AlertMessage>}{report.status_laporan === 'Diluluskan' && <AlertMessage type="success">Laporan telah diluluskan.</AlertMessage>}<div className="mt-3"><Button type="button" variant="ghost" onClick={() => setSearchParams({ report: report.id_laporan })}><Eye size={15} /> Buka laporan</Button></div><AttachmentLinks value={report.lampiran_fail} label="Lampiran" /></div>) : <EmptyState title="Tiada laporan" description="Laporan yang anda hantar akan dipaparkan di sini." />}<Pagination page={historyPage} totalPages={reportsData?.meta?.totalPages || 1} onPageChange={setHistoryPage} /></Card>
      </div>
      {selectedReportId && <div role="dialog" aria-modal="true" aria-labelledby="own-report-title" className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-0 sm:items-center sm:p-4"><div className="app-elevated max-h-[94vh] w-full overflow-y-auto rounded-t-2xl border p-4 shadow-xl sm:max-w-5xl sm:rounded-2xl lg:p-6"><div className="mb-5 flex items-start justify-between gap-3"><div><p className="label-caps">Laporan saya</p><h2 id="own-report-title">Dokumen Laporan #{selectedReportId}</h2></div><Button type="button" variant="ghost" onClick={closeDetail}><X size={16} /> Tutup</Button></div>{detailQuery.isPending ? <LoadingState message="Memuatkan laporan..." /> : detailQuery.isError ? <AlertMessage>Laporan ini belum dapat dibuka. Sila pastikan laporan tersebut milik akaun anda dan cuba sekali lagi.</AlertMessage> : detailQuery.data && <ReportDetailContent detail={detailQuery.data} />}</div></div>}
    </div>
  );
}
