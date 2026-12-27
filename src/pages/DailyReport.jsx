import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, Eye, RotateCcw, X } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { ReportDetailContent } from '../components/ReportDetailContent';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../api/axios';
import { readStoredUser } from '../utils/sessionStorage';
import { maxEvidenceFiles, shiftForTime, shiftTimeLabel, notifyError, notifyAction, notifySuccess, statusTone } from '../utils/helpers';

import { HelpTip } from '../components/Help';
import { ClassificationSummary } from '../components/ClassificationSummary';
import '../components/nlp.css';
import { PageHeader, Card, Field, Select, Input, Textarea, ChecklistChoice, Button, AlertMessage, Badge, EmptyState, AttachmentLinks, LoadingState, Pagination } from '../components/ui';

const freshForm = () => {
  const masa_laporan = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kuala_Lumpur', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date());
  return { tarikh_laporan: new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kuala_Lumpur', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()), masa_laporan, checklist: [] };
};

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
    const { lampiran_fail, tarikh_laporan, masa_laporan, ...draft } = form; // eslint-disable-line no-unused-vars
    localStorage.setItem(draftKey, JSON.stringify(draft));
  }, [form, draftKey]);
  const [fileKey, setFileKey] = useState(0);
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
    queryFn: async () => {
      const res = await api.get('/reports', { params: { page: historyPage, limit: 10 } });
      return res.data;
    }
  });

  const scheduleQuery = useQuery({
    queryKey: ['my-schedule'],
    queryFn: async () => (await api.get('/jadual/my-schedule')).data,
    retry: false,
  });
  const todayDuty = (Array.isArray(scheduleQuery.data) ? scheduleQuery.data : []).find((row) => row.tarikh_tugas === form.tarikh_laporan);
  const idPos = form.id_pos ?? (todayDuty ? String(todayDuty.id_pos) : '');
  const syif = form.syif || todayDuty?.syif || shiftForTime(form.masa_laporan);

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
      else if (!['lampiran_fail', 'tarikh_laporan', 'masa_laporan'].includes(key) && value !== undefined && value !== null) body.append(key, value);
    });
    (form.lampiran_fail || []).forEach((file) => body.append('lampiran_fail', file));

    
    // isPending updates only on the next render, which a double tap can beat.
    sendingRef.current = true;
    submitMutation.mutate(body, { onSettled: () => { sendingRef.current = false; } });
  };
  


  return (
    <div className="workspace-daily-form space-y-6">
      <PageHeader title="Laporan harian" description="Rekodkan pemeriksaan dan kejadian semasa bertugas." />
      <div className="workspace-tabs" aria-label="Paparan laporan harian"><button aria-pressed={view === 'write'} onClick={() => setView('write')}>Tulis laporan</button><button aria-pressed={view === 'history'} onClick={() => { stopCamera(); setView('history'); }}>Laporan saya</button></div>
      <Card title="Laporan baharu" className={view === 'write' ? '' : 'hidden'}>
        {metaPending ? <LoadingState message="Memuatkan borang laporan..." /> : metaError ? <AlertMessage>Borang laporan belum dapat dimuatkan. <button type="button" className="underline" onClick={() => retryMeta()}>Cuba lagi</button></AlertMessage> : <form onSubmit={submit} className="space-y-4">
          <p className="nlp-step-label"><span>1</span> Tugasan dan pos</p>
          <div data-tour="laporan-pos" className="grid gap-3 sm:grid-cols-2">
            <Field label="Pos kawalan"><Select required value={idPos} onChange={(e) => { setForm({ ...form, id_pos: e.target.value }); }}><option value="">Pilih pos</option>{meta.posts.map((p) => <option key={p.id_pos} value={p.id_pos}>{p.nama_pos}</option>)}</Select></Field>
            <Field label="Syif"><Select value={syif} onChange={(e) => { setForm({ ...form, syif: e.target.value }); }}><option>Pagi</option><option>Petang</option><option>Malam</option><option>Office Hour</option></Select></Field>
            <p className="text-data sm:col-span-2" data-testid="masa-automatik">Tarikh dan masa direkodkan automatik oleh sistem apabila laporan dihantar.</p>
          </div>
          {idPos && todayDuty && String(todayDuty.id_pos) !== String(idPos) && <AlertMessage>Anda ditugaskan di pos lain pada tarikh ini. Pastikan pos ini betul.</AlertMessage>}
          {idPos && !todayDuty && scheduleQuery.isSuccess && <AlertMessage>Tiada tugasan direkod untuk anda pada tarikh ini. Ketua akan melihat amaran ini.</AlertMessage>}
          {syif !== 'Office Hour' && syif !== shiftForTime(form.masa_laporan) && <AlertMessage>Syif {syif} tidak sepadan dengan masa {form.masa_laporan}. Semak syif dan masa.</AlertMessage>}
          <p className="nlp-step-label"><span>2</span> Ceritakan apa yang berlaku</p>
          <div data-tour="laporan-cerita"><Field label="Kandungan laporan (wajib)"><Textarea required maxLength={20000} placeholder="Nyatakan apa yang berlaku, lokasi dan tindakan yang telah diambil." rows={7} value={form.kandungan_laporan || ''} onChange={(e) => { setForm({ ...form, kandungan_laporan: e.target.value }); }} /></Field></div>
          <p className="workspace-note">Kategori dan tahap risiko akan dicadangkan secara automatik selepas laporan dihantar.</p>
          <Field label="Tajuk laporan (wajib)"><Input maxLength={160} required value={form.tajuk_laporan || ''} onChange={(e) => setForm({ ...form, tajuk_laporan: e.target.value })} /></Field>
          <details className="nlp-disclosure"><summary>Nyatakan kategori sendiri (pilihan)</summary><p className="nlp-helper-hint mb-2">Sistem akan menganalisis kandungan secara automatik. Pilih kategori jika anda sudah mengenal pasti jenis laporan.</p><Field label="Kategori insiden pilihan"><Select value={form.id_kategori_insiden || ''} onChange={(e) => setForm({ ...form, id_kategori_insiden: e.target.value })}><option value="">Analisis secara automatik</option>{meta.categories.map((c) => <option key={c.id_kategori_insiden} value={c.id_kategori_insiden}>{c.nama_kategori}</option>)}</Select></Field></details>
          <div data-tour="laporan-checklist" className="space-y-2">
            <p className="nlp-step-label"><span>3</span> Checklist pemeriksaan</p>
            <p className="text-sm">Tekan satu pilihan untuk setiap pemeriksaan. Checklist bermula kosong supaya setiap jawapan dibuat secara sengaja.</p>
            {meta.checklist.map((item) => {
              const current = getChecklistValue(item.id_checklist)?.jawapan || '';
              return (
                <div key={item.id_checklist} className="app-row grid gap-3 rounded-md border p-3">
                  <span className="text-sm font-medium text-primary-token">{item.nama_checklist}</span>
                  <div className="grid gap-2 sm:grid-cols-3">
                    {['Ya', 'Tidak', 'Tidak Berkaitan'].map((answer) => <ChecklistChoice key={answer} active={current === answer} aria-label={`${item.nama_checklist}: ${answer}`} onClick={() => setChecklist(item.id_checklist, 'jawapan', answer)}>{answer}</ChecklistChoice>)}
                  </div>
                  <Input aria-label={`Catatan: ${item.nama_checklist}`} placeholder="Catatan jika perlu" value={getChecklistValue(item.id_checklist)?.catatan || ''} onChange={(e) => setChecklist(item.id_checklist, 'catatan', e.target.value)} />
                </div>
              );
            })}
          </div>
          <div data-tour="laporan-bukti" className="gov-upload-panel space-y-3 rounded-2xl p-4">
            <p className="nlp-step-label"><span>4</span> Lampiran bukti</p>
            <p className="text-sm">Muat naik sehingga {maxEvidenceFiles} gambar/PDF, atau gunakan kamera beberapa kali jika terdapat lebih daripada satu isu.</p>
            <div className="grid gap-2 sm:grid-cols-2">
              <Button type="button" variant="ghost" onClick={openCamera}><Camera size={16} /> Guna kamera</Button>
              <div className="flex flex-wrap items-center gap-3">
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
          <dl className="app-row grid gap-x-4 gap-y-1 rounded-md border p-3 text-sm sm:grid-cols-2">
            <div><dt className="inline font-medium">Pos: </dt><dd className="inline">{meta.posts.find((p) => String(p.id_pos) === String(idPos))?.nama_pos || 'Belum dipilih'}</dd></div>
            <div><dt className="inline font-medium">Syif: </dt><dd className="inline">{syif} ({shiftTimeLabel(syif)})</dd></div>
            <div><dt className="inline font-medium">Tarikh / masa: </dt><dd className="inline">Direkod automatik semasa dihantar</dd></div>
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

        <Card title="Laporan Saya" className={view === 'history' ? '' : 'hidden'}>{reportsPending ? <LoadingState message="Memuatkan sejarah laporan..." /> : reportsError ? <AlertMessage>Sejarah laporan belum dapat dimuatkan. <button type="button" className="underline" onClick={() => retryReports()}>Cuba lagi</button></AlertMessage> : reports.length ? reports.map((report) => <div key={report.id_laporan} className="app-row mb-2 rounded-md border p-3 text-sm"><div className="flex justify-between gap-2"><span className="font-medium text-primary-token">{report.tajuk_laporan}</span><Badge tone={report.tahap_risiko}>{report.tahap_risiko}</Badge></div><div className="mt-2 flex flex-wrap gap-2"><Badge tone={statusTone(report.status_laporan)}>{report.status_laporan}</Badge><span>{report.nama_pos}</span></div>{report.status_laporan === 'Ditolak' && <AlertMessage>Laporan ditolak. Semak catatan Ketua dan hantar laporan baharu jika pembetulan diperlukan.</AlertMessage>}{report.status_laporan === 'Diluluskan' && <AlertMessage type="success">Laporan telah diluluskan.</AlertMessage>}<div className="mt-3"><Button type="button" variant="ghost" onClick={() => setSearchParams({ report: report.id_laporan })}><Eye size={15} /> Buka laporan</Button></div><AttachmentLinks value={report.lampiran_fail} label="Lampiran" /></div>) : <EmptyState title="Tiada laporan" description="Laporan yang anda hantar akan dipaparkan di sini." />}<Pagination page={historyPage} totalPages={reportsData?.meta?.totalPages || 1} onPageChange={setHistoryPage} /></Card>
      </div>
      {selectedReportId && <div role="dialog" aria-modal="true" aria-labelledby="own-report-title" className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-0 sm:items-center sm:p-4"><div className="app-elevated max-h-[94vh] w-full overflow-y-auto rounded-t-2xl border p-4 shadow-xl sm:max-w-5xl sm:rounded-2xl lg:p-6"><div className="mb-5 flex items-start justify-between gap-3"><div><p className="label-caps">Laporan saya</p><h2 id="own-report-title">Dokumen Laporan #{selectedReportId}</h2></div><Button type="button" variant="ghost" onClick={closeDetail}><X size={16} /> Tutup</Button></div>{detailQuery.isPending ? <LoadingState message="Memuatkan laporan..." /> : detailQuery.isError ? <AlertMessage>Laporan ini belum dapat dibuka. Sila pastikan laporan tersebut milik akaun anda dan cuba sekali lagi.</AlertMessage> : detailQuery.data && <ReportDetailContent detail={detailQuery.data} />}</div></div>}
    </div>
  );
}
