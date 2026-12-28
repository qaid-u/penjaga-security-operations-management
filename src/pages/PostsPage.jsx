import { useCallback, useEffect, useState } from 'react';
import api from '../api/axios';
import { notifyError, notifySuccess } from '../utils/helpers';
import { Card, Button, Field, Input } from '../components/ui';

export function PostsPage() {
  const [posts, setPosts] = useState([]);
  const [form, setForm] = useState({ status_pos: 'Aktif' });
  // Phones only: the add form and each row's controls start closed.
  const [addOpen, setAddOpen] = useState(false);
  const [managing, setManaging] = useState(null);
  
  const load = useCallback(() => api.get('/posts').then((res) => setPosts(res.data)), []);
  useEffect(() => { load(); }, [load]);
  
  const create = async (e) => { 
    e.preventDefault(); 
    try { 
      await api.post('/posts', form); 
      setForm({ status_pos: 'Aktif' }); 
      notifySuccess('Pos kawalan disimpan'); 
      load(); 
    } catch (error) { 
      setAddOpen(true);
      notifyError(error, 'Pos kawalan gagal disimpan'); 
    } 
  };
  
  const update = async (id, patch) => { 
    try { 
      await api.patch(`/posts/${id}`, patch); 
      notifySuccess('Pos kawalan dikemas kini'); 
      load(); 
    } catch (error) { 
      notifyError(error, 'Pos kawalan gagal dikemas kini'); 
    } 
  };
  
  return (
    <div className="grid gap-5 lg:grid-cols-[0.8fr_1.2fr]">
      <div data-tour="pos-baharu"><Card title="Tambah Pos Kawalan" className={addOpen ? '' : 'max-sm:[&>div]:mb-0 max-sm:[&>div]:flex-nowrap'} action={<Button type="button" variant="ghost" className="sm:hidden" aria-expanded={addOpen} aria-controls="borang-pos" onClick={() => setAddOpen((open) => !open)}>{addOpen ? 'Tutup borang' : 'Buka borang'}</Button>}>
        <form id="borang-pos" onSubmit={create} className={`space-y-3 ${addOpen ? '' : 'max-sm:hidden'}`}>
          <Field label="Nama pos"><Input required value={form.nama_pos || ''} onChange={(e) => setForm({ ...form, nama_pos: e.target.value })} /></Field>
          <Field label="Bangunan"><Input value={form.nama_bangunan || ''} onChange={(e) => setForm({ ...form, nama_bangunan: e.target.value })} /></Field>
          <Field label="Lokasi"><Input value={form.lokasi || ''} onChange={(e) => setForm({ ...form, lokasi: e.target.value })} /></Field>
          <Field label="Waktu operasi"><Input value={form.waktu_operasi || ''} onChange={(e) => setForm({ ...form, waktu_operasi: e.target.value })} /></Field>
          <Button>Simpan pos</Button>
        </form>
      </Card></div>
      <div data-tour="pos-senarai"><Card title="Senarai Pos">
        {posts.map((p) => (
          <div key={p.id_pos} className="app-row mb-2 grid gap-2 rounded-md border p-3 text-sm md:grid-cols-[1fr_auto] max-sm:mb-1.5 max-sm:grid-cols-[minmax(0,1fr)_auto] max-sm:items-center max-sm:gap-x-1.5 max-sm:px-2 max-sm:py-1 max-sm:text-[14px] max-sm:[&_p]:text-[14px] max-sm:[&_p]:leading-tight">
            <span>
              <span className="font-medium text-primary-token max-sm:block max-sm:leading-tight">{p.nama_pos}</span>
              <p>{p.nama_bangunan} - {p.lokasi} - {p.waktu_operasi}<span className="font-medium text-primary-token sm:hidden"> · {p.status_pos}</span></p>
            </span>
            <Button type="button" variant="ghost" className="sm:hidden max-sm:px-3" aria-label={`Urus ${p.nama_pos}`} aria-expanded={managing === p.id_pos} aria-controls={`urus-pos-${p.id_pos}`} onClick={() => setManaging(managing === p.id_pos ? null : p.id_pos)}>Urus</Button>
            <Button id={`urus-pos-${p.id_pos}`} variant="ghost" className={managing === p.id_pos ? 'max-sm:col-span-2' : 'max-sm:hidden'} onClick={() => update(p.id_pos, { status_pos: p.status_pos === 'Aktif' ? 'Tidak Aktif' : 'Aktif' })}>{p.status_pos}</Button>
          </div>
        ))}
      </Card></div>
    </div>
  );
}
