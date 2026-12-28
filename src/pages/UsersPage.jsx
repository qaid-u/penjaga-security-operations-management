import { useCallback, useEffect, useState } from 'react';
import api from '../api/axios';
import { notifyError, notifySuccess } from '../utils/helpers';
import { Card, Button, AlertMessage, Field, Input, Select, EmptyState, PasswordInput, ConfirmModal, Pagination } from '../components/ui';

export function UsersPage({ auth }) {
  const [meta, setMeta] = useState({ roles: [] });
  const [users, setUsers] = useState([]);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [form, setForm] = useState({});
  const [error, setError] = useState('');
  const [confirmUser, setConfirmUser] = useState(null);
  const [roleChange, setRoleChange] = useState(null);
  const [reset, setReset] = useState(null);
  // Phones only: the add form and each row's controls start closed.
  const [addOpen, setAddOpen] = useState(false);
  const [managing, setManaging] = useState(null);
  const roleName = (id) => meta.roles.find((r) => r.id_peranan === Number(id))?.nama_peranan || '-';
  
  const load = useCallback(() => Promise.all([api.get('/meta'), api.get('/users')]).then(([m, u]) => { setMeta(m.data); setUsers(u.data); }), []);
  useEffect(() => { load(); }, [load]);
  
  const create = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await api.post('/users', form);
      setForm({});
      notifySuccess('Pengguna berjaya ditambah');
      load();
    } catch (err) {
      setError(err.response?.data?.message || 'Pengguna gagal ditambah');
      setAddOpen(true);
      notifyError(err, 'Pengguna gagal ditambah');
    }
  };
  
  const update = async (id, patch) => { 
    try { 
      await api.patch(`/users/${id}`, patch); 
      notifySuccess('Pengguna dikemas kini'); 
      load(); 
    } catch (error) { 
      notifyError(error, 'Pengguna gagal dikemas kini'); 
    } 
  };
  
  const resetPassword = async (e) => {
    e.preventDefault();
    try {
      await api.post(`/users/${reset.id}/password`, { kata_laluan: reset.password });
      setReset(null);
      notifySuccess('Kata laluan ditetapkan semula');
    } catch (error) {
      notifyError(error, 'Kata laluan gagal ditetapkan semula');
    }
  };

  const query = search.trim().toLowerCase();
  const filteredUsers = users.filter((user) => !query || [user.nama_penuh, user.nama_pengguna, user.emel, user.nama_peranan].some((value) => String(value || '').toLowerCase().includes(query)));
  const totalPages = Math.max(1, Math.ceil(filteredUsers.length / 10));
  const currentPage = Math.min(page, totalPages);
  
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5 xl:grid-cols-[0.8fr_1.2fr]">
      <div data-tour="pengguna-baharu"><Card title="Tambah Pengguna" className={addOpen ? '' : 'max-sm:[&>div]:mb-0 max-sm:[&>div]:flex-nowrap'} action={<Button type="button" variant="ghost" className="sm:hidden" aria-expanded={addOpen} aria-controls="borang-pengguna" onClick={() => setAddOpen((open) => !open)}>{addOpen ? 'Tutup borang' : 'Buka borang'}</Button>}>
        <form id="borang-pengguna" onSubmit={create} className={`space-y-3 ${addOpen ? '' : 'max-sm:hidden'}`}>
          <Field label="Peranan">
            <Select required value={form.id_peranan || ''} onChange={(e) => setForm({ ...form, id_peranan: Number(e.target.value) })}>
              <option value="">Pilih peranan</option>
              {meta.roles.map((r) => <option key={r.id_peranan} value={r.id_peranan}>{r.nama_peranan}</option>)}
            </Select>
          </Field>
          <Field label="Nama penuh"><Input required value={form.nama_penuh || ''} onChange={(e) => setForm({ ...form, nama_penuh: e.target.value })} /></Field>
          <Field label="Nama pengguna"><Input required value={form.nama_pengguna || ''} onChange={(e) => setForm({ ...form, nama_pengguna: e.target.value })} /></Field>
          <Field label="Emel"><Input type="email" required value={form.emel || ''} onChange={(e) => setForm({ ...form, emel: e.target.value })} /></Field>
          <Field label="No telefon"><Input value={form.no_telefon || ''} onChange={(e) => setForm({ ...form, no_telefon: e.target.value })} /></Field>
          <Field label="Kata laluan sementara"><PasswordInput required value={form.kata_laluan || ''} onChange={(e) => setForm({ ...form, kata_laluan: e.target.value })} /></Field>
          {error && <AlertMessage>{error}</AlertMessage>}
          <Button className="w-full sm:w-auto">Tambah pengguna</Button>
        </form>
      </Card></div>
      
      <div data-tour="pengguna-senarai"><Card title="Senarai Pengguna" action={<Input aria-label="Cari pengguna" placeholder="Cari nama / username" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} className="sm:min-w-64" />}>
        {filteredUsers.length ? filteredUsers.slice((currentPage - 1) * 10, currentPage * 10).map((u) => { 
          const isSelf = Number(u.id_pengguna) === Number(auth.user?.id_pengguna); 
          const open = managing === u.id_pengguna || reset?.id === u.id_pengguna;
          return (
            <div key={u.id_pengguna} className="app-row mb-2 grid gap-2 rounded-md border p-3 text-sm max-sm:mb-1.5 max-sm:p-2 max-sm:text-[14px] max-sm:leading-snug">
              <div className="flex min-w-0 items-center gap-2">
              <span className="min-w-0 flex-1 break-words max-sm:[overflow-wrap:anywhere]">
                <span className="font-medium text-primary-token">{u.nama_penuh}</span>
                {isSelf && <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-[0.6875rem] font-semibold text-amber-800">Akaun saya</span>}<br />
                {u.nama_pengguna} - {u.emel}
                <span className="block font-medium text-primary-token sm:hidden">{u.nama_peranan || roleName(u.id_peranan)} · {u.status_akaun}</span>
              </span>
              <Button type="button" variant="ghost" className="shrink-0 sm:hidden max-sm:px-3" aria-label={`Urus ${u.nama_penuh}`} aria-expanded={open} aria-controls={`urus-pengguna-${u.id_pengguna}`} onClick={() => { setManaging(open ? null : u.id_pengguna); if (open) setReset(null); }}>Urus</Button>
              </div>
              <div id={`urus-pengguna-${u.id_pengguna}`} className={`grid gap-2 ${open ? '' : 'max-sm:hidden'}`}>
              <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start">
                <div className="min-w-0">
                <Select aria-label={`Peranan ${u.nama_penuh}`} value={u.id_peranan} disabled={isSelf} onChange={(e) => setRoleChange({ user: u, id_peranan: Number(e.target.value) })}>
                  {meta.roles.map((r) => <option key={r.id_peranan} value={r.id_peranan}>{r.nama_peranan}</option>)}
                </Select>
                {isSelf && <p className="mt-1 text-xs text-secondary-token">Peranan dan status akaun sendiri tidak boleh ditukar.</p>}
                </div>
                <Button variant="ghost" disabled={isSelf} onClick={() => setConfirmUser(u)}>{u.status_akaun}</Button>
              </div>
              {!isSelf && (reset?.id === u.id_pengguna ? (
                <form onSubmit={resetPassword} className="space-y-2">
                  <Field label={`Kata laluan sementara untuk ${u.nama_penuh}`}><PasswordInput required value={reset.password} onChange={(e) => setReset({ ...reset, password: e.target.value })} /></Field>
                  <p className="text-xs text-secondary-token">Sekurang-kurangnya 10 aksara. Pengguna akan dilog keluar daripada semua peranti.</p>
                  <div className="flex flex-wrap gap-2">
                    <Button>Simpan kata laluan</Button>
                    <Button type="button" variant="ghost" onClick={() => setReset(null)}>Batal</Button>
                  </div>
                </form>
              ) : (
                <Button variant="ghost" className="justify-self-start" onClick={() => setReset({ id: u.id_pengguna, password: '' })}>Set semula kata laluan</Button>
              ))}
              </div>
            </div>
          ); 
        }) : <EmptyState title="Tiada pengguna" description="Tiada pengguna sepadan dengan carian semasa." />}
        <Pagination page={currentPage} totalPages={totalPages} onPageChange={setPage} />
      </Card></div>
      
      <ConfirmModal
        open={!!roleChange}
        title="Tukar peranan pengguna?"
        message={`Peranan ${roleChange?.user.nama_penuh || ''} akan ditukar daripada ${roleChange?.user.nama_peranan || ''} kepada ${roleName(roleChange?.id_peranan)}.`}
        confirmLabel="Sahkan"
        danger
        onCancel={() => setRoleChange(null)}
        onConfirm={async () => {
          await update(roleChange.user.id_pengguna, { id_peranan: roleChange.id_peranan });
          setRoleChange(null);
        }}
      />
      <ConfirmModal 
        open={!!confirmUser} 
        title="Tukar status akaun?" 
        message={`Akaun ${confirmUser?.nama_penuh || ''} akan ditukar status.`} 
        confirmLabel="Sahkan" 
        danger={confirmUser?.status_akaun === 'Aktif'} 
        onCancel={() => setConfirmUser(null)} 
        onConfirm={async () => { 
          await update(confirmUser.id_pengguna, { status_akaun: confirmUser.status_akaun === 'Aktif' ? 'Tidak Aktif' : 'Aktif' }); 
          setConfirmUser(null); 
        }} 
      />
    </div>
  );
}
