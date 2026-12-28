import { useEffect } from 'react';
import { Printer } from 'lucide-react';
import { Badge, Button, AttachmentLinks, EvidencePreview } from './ui';
import { ReportLifecycle } from './ReportLifecycle';
import { statusTone } from '../utils/helpers';
import { ClassificationSummary } from './ClassificationSummary';
import './report-summary.css';

export function ReportDetailContent({ detail, classificationValidation }) {
  const id = detail?.report.id_laporan;
  // The browser names the saved PDF after the title; the events also cover Ctrl+P.
  useEffect(() => {
    if (!id) return undefined;
    let title;
    const before = () => { title = document.title; document.title = `Laporan-${id}`; };
    const after = () => { if (title !== undefined) document.title = title; };
    window.addEventListener('beforeprint', before);
    window.addEventListener('afterprint', after);
    return () => { after(); window.removeEventListener('beforeprint', before); window.removeEventListener('afterprint', after); };
  }, [id]);
  if (!detail) return null;

  const renderHighlightedContent = (text, keywords = []) => {
    if (!text || !keywords || !keywords.length) return text;
    const regex = new RegExp(`(${keywords.map(k => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'gi');
    const parts = text.split(regex);
    return parts.map((part, i) =>
      keywords.some(k => k.toLowerCase() === part.toLowerCase()) ? (
        <mark key={i} className="rounded bg-amber-100 px-1 py-0.5 font-semibold text-amber-900 border border-amber-300">
          {part}
        </mark>
      ) : part
    );
  };

  return (
    <div className="report-document text-sm">
      <div className="report-actions">
        <Button type="button" onClick={() => window.print()}><Printer size={15} /> Simpan PDF / Cetak</Button>
      </div>

      <article className="report-paper" aria-label={`Laporan harian ${id}`}>
        <header className="report-letterhead">
          <img src={`${import.meta.env.BASE_URL}favicon.svg`} width="48" height="48" alt="" />
          <div>
            <strong>PENJAGA</strong>
            <span>Sistem Pengurusan Operasi Keselamatan</span>
          </div>
        </header>
        <div className="report-heading">
          <h3>LAPORAN HARIAN KESELAMATAN</h3>
          <p>{detail.report.tajuk_laporan}</p>
          <div>
            <span>No. Laporan: {id}</span>
            <Badge tone={statusTone(detail.report.status_laporan)}>{detail.report.status_laporan}</Badge>
            {detail.report.lewat && <Badge tone="Medium">Lewat</Badge>}
          </div>
        </div>

        {detail.report.ada_tugasan === false && <p className="status-error rounded-md border px-3 py-2"><strong>Tiada tugasan direkod.</strong> Pengawal tiada tugasan di pos ini pada tarikh laporan.</p>}

        <table className="report-table report-meta" aria-label="Butiran laporan">
          <tbody>
            <tr><th scope="row">Pengawal</th><td>{detail.report.nama_penuh || '-'}</td></tr>
            <tr><th scope="row">Pos Kawalan</th><td>{detail.report.nama_pos || '-'}</td></tr>
            <tr><th scope="row">Syif</th><td>{detail.report.syif || '-'}</td></tr>
            <tr><th scope="row">Tarikh / Masa</th><td>{detail.report.tarikh_laporan?.slice(0, 10) || '-'} {detail.report.masa_laporan || ''}</td></tr>
            {detail.report.tarikh_akhir_hantar && <tr><th scope="row">Tarikh akhir hantar</th><td>{new Date(`${detail.report.tarikh_akhir_hantar}+08:00`).toLocaleString('ms-MY', { timeZone: 'Asia/Kuala_Lumpur', dateStyle: 'long', timeStyle: 'short' })}</td></tr>}
          </tbody>
        </table>

        <section>
          <h4 className="document-section-title">1. Kandungan Laporan</h4>
          <div className="document-box whitespace-pre-wrap">
            {renderHighlightedContent(detail.report.kandungan_laporan, detail.report.kata_kunci_dikesan)}
          </div>
          <AttachmentLinks value={detail.report.lampiran_fail} label="Buka lampiran bukti" />
          <EvidencePreview value={detail.report.lampiran_fail} />
        </section>

        <section>
          <h4 className="document-section-title">2. Analisis</h4>
          <ClassificationSummary key={id} report={detail.report} analysis={detail.analysis} job={detail.analysisJob}/>
          {detail.confirmedCategory?.category && <p className="workspace-note">
            Kategori disahkan Ketua Pengawal: <strong>{detail.confirmedCategory.category}</strong>
            {detail.confirmedCategory.reviewer && <> · {detail.confirmedCategory.reviewer}</>}
          </p>}
        </section>

        <section>
          <h4 className="document-section-title">3. Checklist Pemeriksaan</h4>
          {detail.checklist.length ? (
            <table className="report-table">
              <thead><tr><th scope="col">Item</th><th scope="col">Jawapan</th><th scope="col">Catatan</th></tr></thead>
              <tbody>{detail.checklist.map((item) => <tr key={item.id_jawapan}><td>{item.nama_checklist}</td><td>{item.jawapan}</td><td>{item.catatan || '-'}</td></tr>)}</tbody>
            </table>
          ) : <p>Tiada checklist direkodkan.</p>}
        </section>

        <section>
          <h4 className="document-section-title">4. Sejarah Semakan</h4>
          {detail.reviews.length ? detail.reviews.map((item) => <div key={item.id_pengesahan} className="document-box mb-2"><strong>{item.status_pengesahan}</strong><p>{item.catatan_pengesahan || '-'}</p><p className="text-data">{item.nama_penuh} - {new Date(item.tarikh_pengesahan).toLocaleString()}</p></div>) : <p>Belum disemak.</p>}
        </section>

        <section>
          <h4 className="document-section-title">5. Tindakan Susulan</h4>
          {detail.actions.length ? detail.actions.map((item) => <div key={item.id_tindakan} className="document-box mb-2"><div className="flex flex-wrap gap-2"><Badge tone={item.tahap_keutamaan}>{item.tahap_keutamaan}</Badge><Badge tone={statusTone(item.status_tindakan)}>{item.status_tindakan}</Badge></div><p className="mt-2">{item.tindakan_diambil}</p><p className="text-data">{item.pegawai_bertanggungjawab}</p></div>) : <p>Tiada tindakan susulan.</p>}
        </section>

        <footer className="report-footer">PENJAGA · No. Laporan: {id}</footer>
      </article>

      {classificationValidation}
      <ReportLifecycle report={detail.report} actions={detail.actions} />
    </div>
  );
}
