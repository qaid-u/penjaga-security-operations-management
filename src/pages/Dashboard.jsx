import { riskLabel } from '../utils/riskLabel.js';
import {DashboardIntelligence} from '../components/DashboardIntelligence';
import {klToday,periodRange} from '../utils/periodRange';
import '../components/dashboard-intelligence.css';
import { ExportButton } from '../components/ExportButton';
import { PeriodControls } from '../components/PeriodControls';
import { exportDashboard } from '../utils/exportDashboard';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CalendarDays, ClipboardCheck, FileCheck, Printer, RefreshCw } from 'lucide-react';
import api from '../api/axios';
import { ShiftBriefing } from '../components/ShiftBriefing';
import { ROLE } from '../utils/helpers';
import { PageHeader, Card, Button, Field, Select, LoadingState, AlertMessage } from '../components/ui';


export function Dashboard({ auth }) {
  const [periodReset,setPeriodReset] = useState(0);
  const [briefingOpen, setBriefingOpen] = useState(false);
  const [filters, setFilters] = useState(()=>({ ...periodRange('fortnight',klToday()), date: '', location: '', risk: '' }));
  const params = filters;
  const { data, isPending, isError, refetch, isFetching, dataUpdatedAt } = useQuery({ queryKey: ['dashboard', params], queryFn: async ({signal}) => (await api.get('/dashboard', { params, signal })).data, refetchOnWindowFocus:true });
  const { data: meta } = useQuery({ queryKey: ['meta'], queryFn: async () => (await api.get('/meta')).data, enabled: true });
  const isChief = auth.user?.nama_peranan === ROLE.chief;
  const priority = data?.priority || {};
  const metrics = [
    { label: isChief ? 'Menunggu semakan' : 'Perlu tindakan baharu', value: isChief ? priority.laporan_menunggu_semakan : priority.laporan_perlu_tindakan, to: isChief ? '/semakan' : '/tindakan', hint: isChief ? 'Semak laporan masuk' : 'Urus laporan diluluskan', icon: FileCheck },
    { label: 'Tindakan terbuka', value: priority.tindakan_terbuka, to: '/tindakan', hint: 'Lihat kemajuan tindakan', icon: ClipboardCheck },
    { label: 'Tugasan hari ini', value: data?.cards?.jadual_hari_ini, to: '/jadual', hint: 'Semak jadual & liputan', icon: CalendarDays },
  ];
  return <div className="desktop-ops insights-dashboard space-y-6">
    <div className="ds-hero">{dataUpdatedAt>0&&<p className="ds-refresh-time">Dikemas kini {new Intl.DateTimeFormat('ms-MY',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Kuala_Lumpur'}).format(new Date(dataUpdatedAt))} MYT</p>}<PageHeader title="Ringkasan operasi" action={<><Button variant="ghost" aria-label="Muat semula dashboard" title="Muat semula dashboard" disabled={isFetching} onClick={()=>refetch()}><RefreshCw size={16} className={isFetching?'ops-spin':''}/></Button><ExportButton label="Muat turun dashboard" dashboard filters={filters} onExport={async (params,format)=>{const response=await api.get('/dashboard',{params});exportDashboard(response.data,{...params,locationLabel:meta?.posts?.find(p=>String(p.id_pos)===String(params.location))?.nama_pos},format,auth.user?.nama_peranan);}}/><Button variant="ghost" onClick={()=>window.print()}><Printer size={16}/>PDF / Cetak</Button></>}/></div>
    <details className="workspace-disclosure ops-dashboard-filters"><summary><CalendarDays size={15} className="inline mr-2"/>Tempoh & penapis statistik{filters.from ? ' · '+filters.from+' hingga '+filters.to : ' · Semua masa'}</summary><PeriodControls defaultMode="fortnight" key={periodReset} onChange={range=>setFilters(current=>({...current,from:range.from,to:range.to,date:''}))}/><Card title="Tapis statistik">
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Pos kawalan"><Select value={filters.location} onChange={e => setFilters({ ...filters, location: e.target.value })}><option value="">Semua pos</option>{(meta?.posts || []).map(p => <option key={p.id_pos} value={p.id_pos}>{p.nama_pos}</option>)}</Select></Field>
        <Field label="Tahap risiko"><Select value={filters.risk} onChange={e => setFilters({ ...filters, risk: e.target.value })}><option value="">Semua risiko</option>{['Low','Medium','High','Critical'].map(r => <option key={r} value={r}>{riskLabel(r)}</option>)}</Select></Field>
      </div>
      {Object.values(filters).some(Boolean) && <Button className="mt-4" variant="ghost" onClick={() => {setFilters({...periodRange('fortnight',klToday()), date: '', location: '', risk: '' });setPeriodReset(value=>value+1);}}>Kosongkan penapis</Button>}
    </Card></details>
    {(filters.location||filters.risk)&&<p className="ds-method-note">Skop laporan: {meta?.posts?.find(p=>String(p.id_pos)===String(filters.location))?.nama_pos||'Semua pos'} · Risiko: {riskLabel(filters.risk)||'Semua klasifikasi'}</p>}
    {isPending ? <LoadingState message="Memuatkan ringkasan operasi..." /> : isError ? <Card><AlertMessage>Ringkasan belum dapat dimuatkan.</AlertMessage><Button className="mt-3" variant="ghost" onClick={() => refetch()}>Cuba lagi</Button></Card> : <>
      <DashboardIntelligence data={data} metrics={metrics} filters={filters}/>
      <details className="workspace-disclosure" onToggle={event => setBriefingOpen(event.currentTarget.open)}><summary>Taklimat syif <small>Ringkasan tambahan untuk serahan tugas</small></summary>{briefingOpen && <ShiftBriefing />}</details>
    </>}
  </div>;
}
