import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ArrowUp, Plus, Trash2 } from 'lucide-react';
import api from '../api/axios';
import { Badge, Button, Card, ConfirmModal, EmptyState, Field, Input, LoadingState, PageHeader, Textarea } from '../components/ui';
import { notifyError, notifySuccess, ROLE } from '../utils/helpers';

const TEXT_FIELDS = [['penerangan', 'Penerangan ringkas'], ['tujuan', 'Tujuan'], ['lokasi', 'Di mana'], ['laluan', 'Alamat halaman (cth. /jadual)'], ['prasyarat', 'Sebelum mula'], ['hasil', 'Hasil yang dijangka']];
const LIST_FIELDS = [['langkah', 'Langkah (satu baris setiap langkah)'], ['amaran', 'Amaran (satu baris setiap amaran)'], ['tip', 'Tip (satu baris setiap tip)'], ['berkaitan', 'Panduan berkaitan (satu pengenal setiap baris)']];
const lines = value => value.split('\n').map(line => line.trim()).filter(Boolean);

// List fields are edited as multi-line text and split only when saved.
const toForm = guide => ({
  id_panduan: guide?.id_panduan, slug: guide?.slug || '', tajuk: guide?.tajuk || '', kategori: guide?.kategori || '',
  peranan: guide?.peranan || [], diterbitkan: guide?.diterbitkan ?? false, diutamakan: guide?.diutamakan ?? false, susunan: guide?.susunan ?? 100,
  ...Object.fromEntries(TEXT_FIELDS.map(([key]) => [key, guide?.kandungan[key] || ''])),
  ...Object.fromEntries(LIST_FIELDS.map(([key]) => [key, (guide?.kandungan[key] || []).join('\n')])),
  imej: (guide?.kandungan.imej || []).map(image => ({ fail: image.fail, kapsyen: image.kapsyen || '', petunjuk: (image.petunjuk || []).join('\n') })),
});
const toBody = form => ({
  slug: form.slug, tajuk: form.tajuk, kategori: form.kategori, peranan: form.peranan,
  diterbitkan: form.diterbitkan, diutamakan: form.diutamakan, susunan: Number(form.susunan),
  kandungan: {
    ...Object.fromEntries(TEXT_FIELDS.map(([key]) => [key, form[key]])),
    ...Object.fromEntries(LIST_FIELDS.map(([key]) => [key, lines(form[key])])),
    imej: form.imej.map(image => ({ fail: image.fail, kapsyen: image.kapsyen, petunjuk: lines(image.petunjuk) })),
  },
});

function Editor({ initial, categories, onDone }) {
  const [form, setForm] = useState(() => toForm(initial));
  const [uploading, setUploading] = useState(false);
  const set = (key, value) => setForm(current => ({ ...current, [key]: value }));
  const setImage = (index, key, value) => setForm(current => ({ ...current, imej: current.imej.map((image, i) => i === index ? { ...image, [key]: value } : image) }));
  const save = useMutation({
    mutationFn: () => form.id_panduan ? api.put(`/panduan/${form.id_panduan}`, toBody(form)) : api.post('/panduan', toBody(form)),
    onSuccess: () => { notifySuccess('Panduan disimpan'); onDone(true); },
    onError: error => notifyError(error, 'Panduan gagal disimpan'),
  });
  const upload = async event => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setUploading(true);
    try {
      const body = new FormData();
      body.append('imej', file);
      const { data } = await api.post('/panduan/imej', body, { headers: { 'Content-Type': 'multipart/form-data' } });
      setForm(current => ({ ...current, imej: [...current.imej, { fail: data.fail, kapsyen: file.name.replace(/\.[^.]+$/, ''), petunjuk: '' }] }));
    } catch (error) {
      notifyError(error, 'Gambar gagal dimuat naik');
    } finally { setUploading(false); }
  };

  return <Card title={form.id_panduan ? 'Ubah panduan' : 'Panduan baharu'}>
    <form className="space-y-4" onSubmit={event => { event.preventDefault(); if (!form.peranan.length) return notifyError({ message: 'Pilih sekurang-kurangnya satu peranan.' }); save.mutate(); }}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Tajuk"><Input required maxLength={160} value={form.tajuk} onChange={e => set('tajuk', e.target.value)} /></Field>
        <Field label="Pengenal (huruf kecil, nombor, sengkang)"><Input required maxLength={80} pattern="[a-z0-9\-]+" value={form.slug} onChange={e => set('slug', e.target.value)} /></Field>
        <Field label="Kategori"><Input required maxLength={80} list="kategori-panduan" value={form.kategori} onChange={e => set('kategori', e.target.value)} /></Field>
        <Field label="Susunan (nombor kecil dahulu)"><Input type="number" min="0" max="100000" required value={form.susunan} onChange={e => set('susunan', e.target.value)} /></Field>
        <datalist id="kategori-panduan">{categories.map(category => <option key={category} value={category} />)}</datalist>
      </div>
      <fieldset><legend className="text-sm font-medium">Dilihat oleh</legend>
        <div className="flex flex-wrap gap-4">{Object.values(ROLE).map(role => <label key={role} className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={form.peranan.includes(role)} onChange={e => set('peranan', e.target.checked ? [...form.peranan, role] : form.peranan.filter(item => item !== role))} />{role}</label>)}</div>
      </fieldset>
      <div className="flex flex-wrap gap-4">
        <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={form.diterbitkan} onChange={e => set('diterbitkan', e.target.checked)} />Diterbitkan</label>
        <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={form.diutamakan} onChange={e => set('diutamakan', e.target.checked)} />Diutamakan (Mula di sini)</label>
      </div>
      {TEXT_FIELDS.map(([key, label]) => <Field key={key} label={label}><Input maxLength={{ laluan: 80, lokasi: 200 }[key] || 2000} value={form[key]} onChange={e => set(key, e.target.value)} /></Field>)}
      <p className="text-sm text-secondary-token">Dalam senarai, tulis "Tajuk :: penjelasan" untuk menebalkan tajuk.</p>
      {LIST_FIELDS.map(([key, label]) => <Field key={key} label={label}><Textarea rows={key === 'langkah' ? 8 : 3} value={form[key]} onChange={e => set(key, e.target.value)} /></Field>)}
      <fieldset className="space-y-3"><legend className="text-sm font-medium">Gambar skrin</legend>
        {form.imej.map((image, index) => <div key={image.fail} className="app-row space-y-2 rounded-xl border p-3">
          <p className="break-all text-xs text-secondary-token">{image.fail}</p>
          <Field label="Kapsyen"><Input maxLength={160} value={image.kapsyen} onChange={e => setImage(index, 'kapsyen', e.target.value)} /></Field>
          <Field label="Petunjuk bernombor (satu baris setiap satu)"><Textarea rows={2} value={image.petunjuk} onChange={e => setImage(index, 'petunjuk', e.target.value)} /></Field>
          <div className="flex gap-2">
            <Button type="button" variant="ghost" disabled={index === 0} onClick={() => setForm(current => { const next = [...current.imej]; [next[index - 1], next[index]] = [next[index], next[index - 1]]; return { ...current, imej: next }; })}><ArrowUp size={15} aria-hidden="true" />Naik</Button>
            <Button type="button" variant="ghost" onClick={() => set('imej', form.imej.filter((_, i) => i !== index))}><Trash2 size={15} aria-hidden="true" />Buang</Button>
          </div>
        </div>)}
        <label className="app-button-ghost inline-flex min-h-11 cursor-pointer items-center rounded-lg border px-4 text-sm font-medium focus-within:ring-2">{uploading ? 'Memuat naik...' : 'Muat naik gambar'}<input type="file" className="sr-only" accept="image/png,image/jpeg,image/webp" disabled={uploading} onChange={upload} /></label>
        <p className="text-sm text-secondary-token">Jangan muat naik gambar yang mengandungi kata laluan atau data sulit.</p>
      </fieldset>
      <div className="flex gap-2"><Button disabled={save.isPending || uploading}>{save.isPending ? 'Menyimpan...' : 'Simpan'}</Button><Button type="button" variant="ghost" onClick={() => onDone(false)}>Batal</Button></div>
    </form>
  </Card>;
}

export function GuideAdmin() {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(null); // null = list, {} = new, guide = edit
  const [removing, setRemoving] = useState(null);
  const [search, setSearch] = useState('');
  const guides = useQuery({ queryKey: ['panduan-urus'], queryFn: async () => (await api.get('/panduan', { params: { semua: 1 } })).data });
  const feedback = useQuery({ queryKey: ['panduan-maklum-balas'], queryFn: async () => (await api.get('/panduan/maklum-balas')).data });
  const reload = () => { queryClient.invalidateQueries({ queryKey: ['panduan-urus'] }); queryClient.invalidateQueries({ queryKey: ['panduan'] }); queryClient.invalidateQueries({ queryKey: ['panduan-maklum-balas'] }); };
  const remove = useMutation({
    mutationFn: id => api.delete(`/panduan/${id}`),
    onSuccess: () => { notifySuccess('Panduan dipadam'); setRemoving(null); reload(); },
    onError: error => { setRemoving(null); notifyError(error, 'Panduan gagal dipadam'); },
  });

  const list = (guides.data || []).filter(guide => `${guide.tajuk} ${guide.kategori} ${guide.slug}`.toLowerCase().includes(search.trim().toLowerCase()));

  return <div className="space-y-5">
    <Link to="/panduan" className="workspace-text-link inline-flex min-h-11 items-center gap-2"><ArrowLeft size={16} aria-hidden="true" />Pusat Bantuan</Link>
    <PageHeader title="Urus panduan" description="Tambah, ubah, terbitkan dan padam kandungan Pusat Bantuan." />
    {editing ? <Editor key={editing.id_panduan || 'baharu'} initial={editing.id_panduan ? editing : null} categories={[...new Set((guides.data || []).map(guide => guide.kategori))]} onDone={saved => { setEditing(null); if (saved) reload(); }} />
      : guides.isPending ? <LoadingState message="Memuatkan panduan..." /> : guides.isError ? <Card><p role="alert" className="text-sm">{guides.error.response?.data?.message || 'Panduan belum dapat dimuatkan.'}</p><Button className="mt-3" variant="ghost" onClick={() => guides.refetch()}>Cuba lagi</Button></Card> : <>
        <Card title="Senarai panduan" action={<Button onClick={() => setEditing({})}><Plus size={16} aria-hidden="true" />Panduan baharu</Button>}>
          <Input type="search" aria-label="Cari panduan untuk diurus" placeholder="Cari tajuk atau kategori" value={search} onChange={e => setSearch(e.target.value)} />
          {list.length ? <ul className="mt-3 space-y-2">{list.map(guide => <li key={guide.id_panduan} className="app-row flex flex-wrap items-center gap-3 rounded-xl border p-3">
            <div className="min-w-0 basis-full sm:basis-0 sm:flex-1"><strong className="block text-primary-token">{guide.tajuk}</strong><span className="text-sm text-secondary-token">{guide.kategori} · {guide.peranan.join(', ')}</span></div>
            <Badge tone={guide.diterbitkan ? 'Low' : 'Medium'}>{guide.diterbitkan ? 'Diterbitkan' : 'Draf'}</Badge>
            <Button variant="ghost" aria-label={`Ubah ${guide.tajuk}`} onClick={() => { setEditing(guide); window.scrollTo(0, 0); }}>Ubah</Button>
            <Button variant="ghost" aria-label={`Padam ${guide.tajuk}`} onClick={() => setRemoving(guide)}>Padam</Button>
          </li>)}</ul> : <EmptyState title="Tiada panduan" description="Tiada panduan sepadan." />}
        </Card>
        <Card title="Maklum balas pengguna">
          {feedback.isError ? <p role="alert" className="text-sm">Maklum balas belum dapat dimuatkan.</p> : !feedback.data?.length ? <p className="text-sm">Belum ada maklum balas.</p>
            : <ul className="space-y-2">{[...feedback.data].sort((a, b) => b.tidak - a.tidak).map(item => <li key={item.id_panduan} className="app-row rounded-xl border p-3 text-sm">
              <strong className="text-primary-token">{item.tajuk}</strong> · Membantu: {item.ya} · Tidak membantu: {item.tidak}
              {item.komen?.length > 0 && <ul className="mt-1 list-disc pl-5">{item.komen.map((entry, index) => <li key={index}>{entry.komen} <span className="text-secondary-token">({entry.peranan})</span></li>)}</ul>}
            </li>)}</ul>}
        </Card>
      </>}
    <ConfirmModal open={!!removing} danger pending={remove.isPending} title="Padam panduan?" message={`Panduan "${removing?.tajuk}" dan maklum balasnya akan dipadam secara kekal.`} confirmLabel="Padam" onCancel={() => setRemoving(null)} onConfirm={() => remove.mutate(removing.id_panduan)} />
  </div>;
}
