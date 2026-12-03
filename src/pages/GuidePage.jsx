import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowLeft, ArrowRight, CalendarCheck, CalendarDays, ClipboardCheck, FileCheck, FileText, MapPin, Play, Search, Settings, Star } from 'lucide-react';
import api from '../api/axios';
import { Badge, Button, Card, EmptyState, Input, LoadingState, PageHeader, Textarea } from '../components/ui';
import { useStartTour } from '../context/tourContext';
import { notifyError, notifySuccess, ROLE } from '../utils/helpers';
import { TOURS, tourFor } from '../utils/tours';
import { DutyFlow } from '../components/DutyFlow';
import { searchGuides } from '../utils/guideSearch';

const flow = [
  [ROLE.admin, 'Sediakan akaun, pos dan keperluan pos', MapPin],
  [ROLE.chief, 'Tugaskan pengawal dalam jadual mingguan', CalendarDays],
  [ROLE.admin, 'Sahkan jadual supaya pengawal dapat melihatnya', CalendarCheck],
  [ROLE.guard, 'Check-in, bertugas dan hantar laporan harian', FileText],
  [ROLE.chief, 'Semak laporan: Lulus atau Tolak', FileCheck],
  [ROLE.admin, 'Urus tindakan susulan sehingga selesai (jika perlu)', ClipboardCheck],
];

// Colour only reinforces the role name printed on every node.
const tones = {
  [ROLE.admin]: 'border-violet-600 bg-violet-50 text-violet-900',
  [ROLE.chief]: 'border-amber-600 bg-amber-50 text-amber-900',
  [ROLE.guard]: 'border-teal-600 bg-teal-50 text-teal-900',
};

function Flow({ role }) {
  return <ol className="mx-auto max-w-xl">
    {flow.map(([owner, text, Icon], index) => <li key={text}>
      {index > 0 && <ArrowDown size={22} aria-hidden="true" className="mx-auto my-1 text-secondary-token" />}
      <div className={`flex items-center gap-3 rounded-xl p-3 ${tones[owner]} ${owner === role ? 'border-2 shadow-md' : 'border border-dashed'}`}>
        <Icon size={24} aria-hidden="true" className="shrink-0" />
        <p className="flex-1 text-sm"><strong className="block text-xs">{index + 1}. {owner}</strong>{text}</p>
        {owner === role && <Badge>Anda</Badge>}
      </div>
    </li>)}
  </ol>;
}

const GuideLink = ({ guide, note }) => <Link to={`/panduan/${guide.slug}`} className="app-row flex min-h-11 items-center gap-3 rounded-xl border p-4 transition hover:shadow-md">
  <span className="min-w-0 flex-1"><strong className="block text-primary-token">{guide.tajuk}</strong><span className="block text-sm text-secondary-token">{note || guide.kandungan.penerangan}</span></span>
  <ArrowRight size={18} aria-hidden="true" className="shrink-0" />
</Link>;

function Home({ guides, role }) {
  const startTour = useStartTour();
  const tours = guides.filter(guide => TOURS[guide.slug]?.roles.includes(role));
  const [query, setQuery] = useState('');
  const results = searchGuides(guides, query);
  const featured = guides.filter(guide => guide.diutamakan);
  const updated = guides.filter(guide => new Date(guide.tarikh_kemaskini) > new Date(guide.tarikh_dicipta))
    .sort((a, b) => new Date(b.tarikh_kemaskini) - new Date(a.tarikh_kemaskini)).slice(0, 4);
  const categories = [...new Set(guides.map(guide => guide.kategori))];

  return <div className="space-y-6">
    <PageHeader title="Pusat Bantuan" description={`Belajar menggunakan PENJAGA sebagai ${role}. Cari topik atau pilih kategori.`}
      action={role === ROLE.admin && <Link to="/panduan/urus" className="app-button-ghost inline-flex min-h-11 items-center gap-2 rounded-lg border px-4 text-sm font-medium"><Settings size={16} aria-hidden="true" />Urus panduan</Link>} />
    <div className="relative">
      <Search size={18} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-secondary-token" />
      <Input type="search" aria-label="Cari panduan" placeholder="Cari fungsi, tugas atau masalah, cth. check-in" value={query} onChange={event => setQuery(event.target.value)} className="pl-10" />
    </div>
    {query.trim() ? <Card title="Hasil carian">
      <p role="status" className="mb-3 text-sm">{results.length} panduan ditemui.</p>
      {results.length ? <div className="grid gap-3">{results.map(({ guide, snippet }) => <GuideLink key={guide.slug} guide={guide} note={`${guide.kategori} · ${snippet}`} />)}</div>
        : <EmptyState title="Tiada padanan" description="Cuba perkataan yang lebih pendek atau nama butang." />}
    </Card> : !guides.length ? <EmptyState title="Belum ada panduan" description="Kandungan panduan belum diterbitkan untuk peranan anda." /> : <>
      <DutyFlow role={role} guides={guides} />
      {tours.length > 0 && <Card title="Panduan interaktif">
        <p className="mb-3 text-sm text-secondary-token">Sistem membawa anda ke halaman sebenar dan menyerlahkan setiap bahagian. Tiada data dihantar atau diubah.</p>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{tours.map(guide => <button key={guide.slug} type="button" onClick={() => startTour(guide.slug)} className="app-row flex min-h-11 items-center gap-3 rounded-xl border p-3 text-left transition hover:shadow-md">
          <Play size={18} aria-hidden="true" className="shrink-0" /><span><strong className="block text-sm text-primary-token">{guide.tajuk}</strong><span className="text-xs text-secondary-token">{TOURS[guide.slug].steps.length} langkah</span></span>
        </button>)}</div>
      </Card>}
      {featured.length > 0 && <Card title="Mula di sini" action={<Star size={18} aria-hidden="true" />}>
        <div className="grid gap-3 md:grid-cols-2">{featured.map(guide => <GuideLink key={guide.slug} guide={guide} />)}</div>
      </Card>}
      {updated.length > 0 && <Card title="Baru dikemas kini">
        <div className="grid gap-3 md:grid-cols-2">{updated.map(guide => <GuideLink key={guide.slug} guide={guide} note={`Dikemas kini ${new Date(guide.tarikh_kemaskini).toLocaleDateString('ms-MY')}`} />)}</div>
      </Card>}
      <Card title="Kategori panduan">
        <div className="space-y-3">{categories.map(category => {
          const items = guides.filter(guide => guide.kategori === category);
          return <details key={category} className="workspace-disclosure"><summary>{category}<small>{items.length} panduan</small></summary>
            <div className="grid gap-3 md:grid-cols-2">{items.map(guide => <GuideLink key={guide.slug} guide={guide} />)}</div>
          </details>;
        })}</div>
      </Card>
      <details className="workspace-disclosure"><summary>Aliran kerja keseluruhan <small>siapa buat apa</small></summary><Flow role={role} /></details>
    </>}
  </div>;
}

function GuideImage({ slug, image }) {
  const [url, setUrl] = useState('');
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let current = '';
    const controller = new AbortController();
    api.get(`/panduan/${slug}/imej/${encodeURIComponent(image.fail)}`, { responseType: 'blob', signal: controller.signal })
      .then(({ data }) => { current = URL.createObjectURL(data); setUrl(current); })
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => { controller.abort(); if (current) URL.revokeObjectURL(current); };
  }, [slug, image.fail]);
  return <figure className="app-row rounded-xl border p-3">
    {failed ? <p className="text-sm">Gambar tidak dapat dimuatkan.</p>
      : url ? <a href={url} target="_blank" rel="noreferrer" aria-label={`Buka gambar penuh: ${image.kapsyen}`}><img src={url} alt={image.kapsyen} className="mx-auto max-h-[560px] max-w-full rounded-lg border object-contain" /></a>
        : <p className="text-sm" role="status">Memuatkan gambar...</p>}
    <figcaption className="mt-2 text-sm"><strong>{image.kapsyen}</strong>
      {image.petunjuk?.length > 0 && <ol className="mt-1 list-decimal pl-5">{image.petunjuk.map((text, index) => <li key={index}>{text}</li>)}</ol>}
    </figcaption>
  </figure>;
}

// "Tajuk :: penjelasan" puts the part before :: in bold.
const Line = ({ text }) => {
  const [head, ...rest] = text.split(' :: ');
  return rest.length ? <><strong className="text-primary-token">{head}</strong>: {rest.join(' :: ')}</> : text;
};

function Feedback({ guide }) {
  const queryClient = useQueryClient();
  const [choice, setChoice] = useState(guide.maklum_balas);
  const [comment, setComment] = useState('');
  const [sent, setSent] = useState(false);
  const send = useMutation({
    mutationFn: body => api.post(`/panduan/${guide.slug}/maklum-balas`, body),
    onSuccess: () => { setSent(true); notifySuccess('Maklum balas disimpan'); queryClient.invalidateQueries({ queryKey: ['panduan'] }); },
    onError: error => notifyError(error, 'Maklum balas gagal disimpan'),
  });
  return <Card title="Adakah panduan ini membantu?">
    <div className="flex gap-2">
      <Button variant={choice === true ? 'primary' : 'ghost'} aria-pressed={choice === true} disabled={send.isPending} onClick={() => { setChoice(true); send.mutate({ membantu: true }); }}>Ya</Button>
      <Button variant={choice === false ? 'primary' : 'ghost'} aria-pressed={choice === false} disabled={send.isPending} onClick={() => { setChoice(false); setSent(false); }}>Tidak</Button>
    </div>
    {choice === false && !sent && <form className="mt-3 space-y-2" onSubmit={event => { event.preventDefault(); send.mutate({ membantu: false, komen: comment }); }}>
      <label className="block text-sm">Apa yang kurang jelas? (pilihan)<Textarea rows={3} maxLength={1000} value={comment} onChange={event => setComment(event.target.value)} /></label>
      <Button disabled={send.isPending}>Hantar maklum balas</Button>
    </form>}
    {sent && <p role="status" className="mt-2 text-sm">Terima kasih. Maklum balas anda direkodkan.</p>}
  </Card>;
}

function Guide({ guide, guides, role }) {
  const startTour = useStartTour();
  const content = guide.kandungan;
  const tour = tourFor(guide.slug, role);
  const related = (content.berkaitan || []).map(slug => guides.find(item => item.slug === slug)).filter(Boolean);
  const canOpen = content.laluan && guide.peranan.includes(role);
  const facts = [['Tujuan', content.tujuan], ['Di mana', content.lokasi], ['Sebelum mula', content.prasyarat]].filter(([, value]) => value);

  return <article className="space-y-5">
    <Link to="/panduan" className="workspace-text-link inline-flex min-h-11 items-center gap-2"><ArrowLeft size={16} aria-hidden="true" />Pusat Bantuan</Link>
    <PageHeader title={guide.tajuk} description={content.penerangan} />
    <div className="flex flex-wrap gap-2">
      {tour && <Button onClick={() => startTour(tour)}><Play size={16} aria-hidden="true" />Mulakan panduan interaktif</Button>}
      {canOpen && <Link to={content.laluan} className="app-button-ghost inline-flex min-h-11 items-center gap-2 rounded-lg border px-4 text-sm font-medium">Buka halaman<ArrowRight size={16} aria-hidden="true" /></Link>}
    </div>
    {facts.length > 0 && <Card><dl className="grid gap-x-4 gap-y-2 text-sm sm:grid-cols-[140px_1fr]">{facts.map(([label, value]) => <div key={label} className="contents"><dt className="font-semibold">{label}</dt><dd>{value}</dd></div>)}</dl></Card>}
    {content.langkah?.length > 0 && <Card title="Langkah demi langkah"><ol className="space-y-3">{content.langkah.map((text, index) => <li key={index} className="flex gap-3">
      <span aria-hidden="true" className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[var(--color-brand-navy)] text-xs font-semibold text-white">{index + 1}</span>
      <p className="pt-1 text-sm leading-relaxed"><Line text={text} /></p>
    </li>)}</ol></Card>}
    {content.hasil && <Card title="Hasil yang dijangka"><p className="text-sm">{content.hasil}</p></Card>}
    {content.amaran?.length > 0 && <aside aria-label="Amaran" className="rounded-xl border-l-4 border-[#c0362c] bg-[#fdf0ee] p-4 text-sm"><strong>⚠ Amaran</strong><ul className="mt-1 list-disc space-y-1 pl-5">{content.amaran.map((text, index) => <li key={index}><Line text={text} /></li>)}</ul></aside>}
    {content.tip?.length > 0 && <aside aria-label="Tip" className="rounded-xl border-l-4 border-[#267c88] bg-[#eef7f8] p-4 text-sm"><strong>Tip</strong><ul className="mt-1 list-disc space-y-1 pl-5">{content.tip.map((text, index) => <li key={index}><Line text={text} /></li>)}</ul></aside>}
    {content.imej?.length > 0 && <Card title="Gambar skrin"><p className="mb-3 text-sm text-secondary-token">Gambar diambil daripada data contoh. Tekan gambar untuk saiz penuh.</p><div className="grid items-start gap-4 lg:grid-cols-2">{content.imej.map(image => <GuideImage key={image.fail} slug={guide.slug} image={image} />)}</div></Card>}
    {related.length > 0 && <Card title="Panduan berkaitan"><div className="grid gap-3 md:grid-cols-2">{related.map(item => <GuideLink key={item.slug} guide={item} />)}</div></Card>}
    <Feedback key={guide.slug} guide={guide} />
  </article>;
}

export function GuidePage({ auth }) {
  const role = auth.user?.nama_peranan;
  const { slug } = useParams();
  const { data, isPending, isError, error, refetch } = useQuery({ queryKey: ['panduan'], queryFn: async () => (await api.get('/panduan')).data, staleTime: 60000 });
  useEffect(() => { window.scrollTo(0, 0); }, [slug]);

  if (isPending) return <LoadingState message="Memuatkan panduan..." />;
  if (isError) return <Card title="Panduan belum dapat dimuatkan"><p role="alert" className="text-sm">{error.response?.data?.message || 'Semak sambungan, kemudian cuba lagi.'}</p><Button className="mt-3" variant="ghost" onClick={() => refetch()}>Cuba lagi</Button></Card>;
  if (!slug) return <Home guides={data} role={role} />;
  const guide = data.find(item => item.slug === slug);
  return guide ? <Guide guide={guide} guides={data} role={role} />
    : <Card title="Panduan tidak ditemui"><p className="text-sm">Panduan ini tiada, belum diterbitkan, atau bukan untuk peranan anda.</p><Link to="/panduan" className="workspace-text-link mt-3 inline-block">Kembali ke Pusat Bantuan</Link></Card>;
}
