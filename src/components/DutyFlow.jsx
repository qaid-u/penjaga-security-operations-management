import { Link } from 'react-router-dom';
import { ArrowDown, CornerDownRight, Play } from 'lucide-react';
import { useStartTour } from '../context/tourContext';
import { DUTY_FLOWS } from '../utils/dutyFlow';
import { tourFor } from '../utils/tours';
import { Card } from './ui';

const action = 'workspace-text-link inline-flex min-h-11 items-center gap-1 text-sm';

export function DutyFlow({ role, guides }) {
  const startTour = useStartTour();
  const phases = DUTY_FLOWS[role];
  if (!phases) return null;
  const order = phases.flatMap(item => item.steps);
  return <Card title="Aliran tugas anda">
    <p className="mb-4 text-sm text-secondary-token">Tanggungjawab {role}, ikut turutan kerja.</p>
    <div className="mx-auto max-w-2xl">{phases.map(({ phase, steps }, phaseIndex) => <section key={phase} aria-label={phase}>
      {phaseIndex > 0 && <ArrowDown size={22} aria-hidden="true" className="mx-auto my-2 text-secondary-token" />}
      <h3 className="mb-2 text-center text-xs font-semibold uppercase tracking-wide text-secondary-token">{phase}</h3>
      <ol className="space-y-2">{steps.map(step => {
        const number = order.indexOf(step) + 1;
        const guide = guides.find(item => item.slug === step.guide);
        const tour = tourFor(step.guide, role);
        return <li key={step.title} className="app-row rounded-xl border p-3">
          <div className="flex gap-3">
            <span aria-hidden="true" className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[var(--color-brand-navy)] text-sm font-semibold text-white">{number}</span>
            <div className="min-w-0 flex-1">
              <strong className="block text-primary-token">{step.title}</strong>
              <p className="text-sm text-secondary-token">{step.text}</p>
              <div className="-ml-11 flex flex-wrap gap-x-3 sm:ml-0 sm:gap-x-4">
                {tour && <button type="button" className={action} aria-label={`Tunjukkan saya: ${step.title}`} onClick={() => startTour(tour)}><Play size={14} aria-hidden="true" />Tunjukkan saya</button>}
                {guide && <Link className={action} aria-label={`Baca panduan: ${step.title}`} to={`/panduan/${guide.slug}`}>Baca panduan</Link>}
                {step.to && <Link className={action} aria-label={`Buka halaman: ${step.title}`} to={step.to}>Buka halaman</Link>}
              </div>
              {step.handoff && <p className="mt-1 flex items-start gap-2 rounded-lg border border-dashed p-2 text-xs"><CornerDownRight size={14} aria-hidden="true" className="shrink-0" /><span><strong>Selepas itu:</strong> {step.handoff}</span></p>}
            </div>
          </div>
        </li>;
      })}</ol>
    </section>)}</div>
  </Card>;
}
