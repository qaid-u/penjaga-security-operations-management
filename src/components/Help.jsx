import { useId, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { CircleHelp, Info } from 'lucide-react';
import { ROLE } from '../utils/helpers';

// Page address to guide slug; a function where the roles see different pages.
const PAGE_GUIDES = {
  '/pengawal': 'utama-pengawal',
  '/dashboard': 'ringkasan',
  '/jadual': role => role === ROLE.guard ? 'jadual-saya' : 'tugasan',
  '/laporan': 'tulis-laporan',
  '/semakan': role => role === ROLE.chief ? 'semak-laporan' : 'senarai-laporan',
  '/tindakan': role => role === ROLE.chief ? 'tindakan-ketua' : 'tindakan-admin',
  '/pengguna': 'pengguna',
  '/pos': 'pos-kawalan',
  '/audit': 'rekod-aktiviti',
  '/notifikasi': 'notifikasi',
  '/kata-laluan': 'kata-laluan',
  '/3d-command-centre': 'pusat-3d',
};

export function PageHelp({ role }) {
  const entry = PAGE_GUIDES[useLocation().pathname];
  if (!entry) return null;
  const slug = typeof entry === 'function' ? entry(role) : entry;
  return <div className="mb-2 flex justify-end max-sm:-mt-2 max-sm:mb-0"><Link to={`/panduan/${slug}`} className="workspace-text-link inline-flex min-h-11 items-center gap-2"><CircleHelp size={16} aria-hidden="true" />Cara guna halaman ini</Link></div>;
}

export function HelpTip({ label, slug, children }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return <div className="text-sm" onKeyDown={event => { if (open && event.key === 'Escape') { event.stopPropagation(); setOpen(false); } }}>
    <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(value => !value)} className="workspace-text-link inline-flex min-h-11 items-center gap-2"><Info size={15} aria-hidden="true" />{label}</button>
    {open && <div id={id} className="rounded-xl border border-[#b9d6da] bg-[#eef7f8] p-3 leading-relaxed"><p>{children}</p><Link to={`/panduan/${slug}`} className="workspace-text-link mt-2 inline-block">Pelajari fungsi ini</Link></div>}
  </div>;
}
