import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { TOURS } from '../utils/tours';
import { TourContext } from '../context/tourContext';
import { Button } from './ui';

export function TourProvider({ children }) {
  const [tour, setTour] = useState(null); // { id, index }; index === steps.length is the finish card
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const start = id => { setTour({ id, index: 0 }); navigate(TOURS[id].route); };
  // Leaving the walkthrough's page (menu, logout, expired session) ends it.
  const active = tour && pathname === TOURS[tour.id].route;
  return <TourContext.Provider value={start}>
    {children}
    {active && <TourCard key={`${tour.id}-${tour.index}`} tour={tour} setTour={setTour} />}
  </TourContext.Provider>;
}

function TourCard({ tour, setTour }) {
  const { steps } = TOURS[tour.id];
  const done = tour.index >= steps.length;
  const [selector, title, text] = done ? [null, 'Panduan selesai', 'Anda telah melihat semua langkah. Tiada data diubah oleh panduan ini.'] : steps[tour.index];
  const [box, setBox] = useState(null);
  const card = useRef(null);

  useEffect(() => {
    card.current?.focus();
    const onKey = event => {
      if (event.key === 'Escape') setTour(null);
      // Arrow keys move between steps, but never while typing in a field.
      if (event.target.closest?.('input, textarea, select')) return;
      if (event.key === 'ArrowRight') setTour(old => old && { ...old, index: Math.min(old.index + 1, TOURS[old.id].steps.length) });
      if (event.key === 'ArrowLeft') setTour(old => old && { ...old, index: Math.max(old.index - 1, 0) });
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [setTour]);

  // Polling covers lazy pages, loading data, scrolling and resizing with one mechanism.
  useEffect(() => {
    if (!selector) return undefined;
    let scrolled = false;
    const measure = () => {
      const element = document.querySelector(selector);
      if (!element?.getClientRects().length) { setBox(null); return; }
      if (!scrolled) { scrolled = true; element.scrollIntoView({ block: element.offsetHeight > window.innerHeight / 2 ? 'start' : 'center' }); }
      const r = element.getBoundingClientRect();
      setBox(old => old && old.top === r.top && old.left === r.left && old.width === r.width && old.height === r.height ? old : { top: r.top, left: r.left, width: r.width, height: r.height });
    };
    const timer = setInterval(measure, 200);
    return () => clearInterval(timer);
  }, [selector]);

  // Keep the card away from the highlighted element.
  const atTop = box && box.top + Math.min(box.height, window.innerHeight) / 2 > window.innerHeight / 2;
  return <>
    {box && <div aria-hidden="true" data-testid="tour-highlight" className="pointer-events-none fixed z-[70] rounded-xl border-[3px] border-[#e11d48]" style={{ top: box.top - 6, left: box.left - 6, width: box.width + 12, height: box.height + 12, boxShadow: '0 0 0 9999px rgba(15,23,42,0.28)' }} />}
    <div ref={card} tabIndex={-1} role="dialog" aria-label="Panduan langkah demi langkah" className={`app-elevated fixed inset-x-3 z-[80] max-h-[45vh] overflow-y-auto rounded-2xl border p-4 shadow-xl sm:left-auto sm:right-4 sm:w-96 ${atTop ? 'top-3' : 'bottom-24 lg:bottom-4'}`}>
      <p className="text-xs text-secondary-token" aria-live="polite">{done ? 'Tamat' : `Langkah ${tour.index + 1} daripada ${steps.length}`}</p>
      <div aria-hidden="true" className="mt-1 flex gap-1">{steps.map((step, index) => <span key={index} className={`h-1.5 flex-1 rounded-full ${index <= tour.index ? 'bg-[var(--color-brand-navy)]' : 'bg-slate-200'}`} />)}</div>
      <h2 className="mt-2 font-semibold text-primary-token">{title}</h2>
      <p className="mt-1 text-sm leading-relaxed">{text}</p>
      {selector && !box && <p className="mt-2 text-sm text-secondary-token">Elemen ini belum kelihatan. Ia mungkin dimuatkan, perlu dibuka dahulu, atau tiada rekod buat masa ini.</p>}
      <div className="mt-3 flex flex-wrap justify-end gap-2">
        {done ? <><Button variant="ghost" onClick={() => setTour({ ...tour, index: 0 })}>Ulang</Button><Button onClick={() => setTour(null)}>Tutup</Button></> : <>
          <Button variant="ghost" onClick={() => setTour(null)}>Keluar</Button>
          <Button variant="ghost" disabled={tour.index === 0} onClick={() => setTour({ ...tour, index: tour.index - 1 })}>Kembali</Button>
          <Button onClick={() => setTour({ ...tour, index: tour.index + 1 })}>{tour.index === steps.length - 1 ? 'Selesai' : 'Seterusnya'}</Button>
        </>}
      </div>
    </div>
  </>;
}
