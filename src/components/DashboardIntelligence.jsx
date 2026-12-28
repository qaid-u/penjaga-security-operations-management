import {useId,useState} from 'react';
import { Link } from 'react-router-dom';
import { Area, Bar, BarChart, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ChevronDown, ArrowDownRight, ArrowUpRight, ArrowRight, BarChart3, ShieldAlert, ScanLine, FileCheck2, MapPin, Layers3, Clock3, MessageSquare } from 'lucide-react';
import { EmptyState } from './ui';
// Phones only: a closed section keeps its width (not display:none) so charts are already sized when opened or printed.
function Fold({title,summary,icon:Icon,className='',children}) {
  const [open,setOpen]=useState(false);
  const id=useId();
  return <article className={'ds-panel ds-fold '+className}><div className="ds-panel-heading"><h2><span className="max-sm:hidden">{title}</span><button type="button" className="ds-fold-toggle sm:hidden" aria-expanded={open} aria-controls={id} onClick={()=>setOpen(value=>!value)}>{title}<small>{summary}</small></button></h2><Icon size={19} className={open?'':'max-sm:hidden'}/><ChevronDown size={19} aria-hidden="true" className={open?'hidden':'sm:hidden'}/></div><div id={id} className={open?'':'ds-fold-closed'}>{children}</div></article>;
}
const percentage=(n,d)=>d?Math.round(n/d*1000)/10:null;
const showRate=value=>value===null?'—':`${value}%`;
const shortDate=value=>value?new Intl.DateTimeFormat('ms-MY',{day:'numeric',month:'short',timeZone:'UTC'}).format(new Date(value+'T00:00:00Z')):'—';
export function DashboardIntelligence({data,metrics,filters}) {
  const [trendMetric,setTrendMetric]=useState('reports');
  const info=data.insights;
  const classified=(data.byRisk||[]).filter(r=>r.name!=='Unknown').reduce((sum,r)=>sum+Number(r.value),0);
  const current=info?.current||{total:Number(data.cards?.total_laporan)||0,high:Number(data.cards?.risiko_tinggi)||0,classified,reviewed:null,attachments:Number(data.cards?.laporan_berlampiran)||0};
  const previous=info?.previous;
  const quality=percentage(current.classified,current.total),risk=percentage(current.high,current.classified),review=current.reviewed===null?null:percentage(current.reviewed,current.total);
  const delta=info?.comparison?.volumeChange??null;
  const chartDelta=trendMetric==='reports'?delta:info?.previous?.high?Math.round((current.high-info.previous.high)/info.previous.high*1000)/10:null;
  const trend=info?.series||(data.trend||[]).map(d=>({date:d.date,reports:d.laporan,previous:null}));
  const pendingKnown=info?.backlog?.length===3;
  const pending=(info?.backlog||[]).reduce((sum,r)=>sum+r.count,0);
  const missing=current.total-current.classified;
  const riskChange=info?.comparison?.riskShareChange;
  const period=info?.period;
  const topCategory=[...(data.byCategory||[])].sort((a,b)=>b.value-a.value)[0];
  const range=period?`${shortDate(period.from)} – ${shortDate(info.futurePeriod?period.to:period.observedTo)}${info.futurePeriod?' (akan datang)':''}`:filters.from?`${shortDate(filters.from)} – ${shortDate(filters.to)}`:'Tempoh dipilih';
  const postUrl=id=>'/semakan?'+new URLSearchParams({post:String(id),status:'Semua',...(filters.risk?{risk:filters.risk}:{}),...(period?.days?{from:period.from,to:period.observedTo}:{})}).toString();
  const cards=[
    {label:'Laporan direkod',value:current.total,icon:BarChart3,tone:'violet',foot:previous?`${previous.total} laporan dalam tempoh lepas`:'Bilangan dalam tempoh dipilih',delta:delta===null?null:`${delta>0?'+':''}${delta}%`,direction:delta>0?'up':'down'},
    {label:'Bahagian Tinggi / Kritikal',value:showRate(risk),icon:ShieldAlert,tone:'coral',foot:`${current.high} daripada ${current.classified} laporan dikelaskan`,delta:typeof riskChange==='number'?`${riskChange>0?'+':''}${riskChange} pp`:null,direction:riskChange>0?'up':'down'},
    {label:'Semakan selesai',value:showRate(review),icon:FileCheck2,tone:'teal',foot:current.reviewed===null?'Data semakan belum tersedia':`${current.reviewed} daripada ${current.total} laporan diputuskan`},
    {label:'Liputan klasifikasi',value:showRate(quality),icon:ScanLine,tone:'blue',foot:current.total?`${missing} laporan belum dikelaskan`:'Belum ada laporan dalam tempoh ini'},
  ];
  return <section className="ops-dashboard-summary ds-intelligence" aria-label="Dashboard ringkas">
    <div className="ds-section-label"><span><Clock3 size={14}/>Tindakan sekarang</span><span className="ds-scope-note">Semua pos & tempoh</span></div>
    <div className="workspace-metrics ds-queue">{metrics.map(({label,value,to,hint,icon:Icon})=><Link key={label} to={to} className="workspace-metric"><span className="ds-icon"><Icon size={18}/></span><div><strong>{value??0}</strong><span>{label}</span><small>{hint}</small></div><ArrowRight size={16}/></Link>)}</div>
    {Number(data.priority?.laporan_kritikal_menunggu)>0&&<Link to="/semakan?status=Dihantar&risk=HighCritical" className="ds-alert-link"><ShieldAlert size={18}/><span><strong>{data.priority.laporan_kritikal_menunggu}</strong> laporan Tinggi/Kritikal menunggu semakan</span><ArrowRight size={16}/></Link>}
    {Number(data.priority?.laporan_belum_pasti_menunggu)>0&&<Link to="/semakan?status=Dihantar&risk=Unknown" className="ds-alert-link"><ShieldAlert size={18}/><span><strong>{data.priority.laporan_belum_pasti_menunggu}</strong> laporan risiko belum pasti menunggu semakan</span><ArrowRight size={16}/></Link>}
    {Number(data.priority?.permintaan_kemaskini_ketua)>0&&<Link to="/tindakan" className="ds-alert-link"><MessageSquare size={18}/><span><strong>{data.priority.permintaan_kemaskini_ketua}</strong> permintaan kemas kini tindakan</span><ArrowRight size={16}/></Link>}
    <div className="ds-section-label"><span><Layers3 size={14}/>Prestasi laporan</span><span className="ds-period-chip">{range}</span></div>
    {info?.futurePeriod&&<p className="ds-method-note">Tempoh ini belum bermula. Tiada perbandingan masa hadapan dibuat.</p>}
    <div className="ds-kpis">{cards.map(({label,value,icon:Icon,tone,foot,delta,direction})=><article key={label} className={'ds-kpi ds-'+tone}><div className="ds-kpi-top"><span className="ds-icon"><Icon size={19}/></span>{delta&&<span className="ds-delta">{direction==='up'?<ArrowUpRight size={13}/>:<ArrowDownRight size={13}/>} {delta}</span>}</div><span className="ds-kpi-label">{label}</span><strong>{value}</strong><small>{foot}</small></article>)}</div>
      <article className="ds-panel ds-trend"><div className="ds-panel-heading"><h2>Rentak laporan</h2><span className="ds-chart-total">{current.total}<small>laporan</small></span></div>
        <div className="ds-trend-switch" aria-label="Metrik trend"><button aria-pressed={trendMetric==='reports'} onClick={()=>setTrendMetric('reports')}>Jumlah laporan</button><button disabled={!info} aria-pressed={trendMetric==='high'} onClick={()=>setTrendMetric('high')}>Tinggi/Kritikal</button></div><div className="ds-chart-legend"><span><i/>Tempoh ini</span>{info?.comparison&&<span><i className="is-previous"/>Tempoh lepas, panjang sama</span>}</div>
        <div className="ds-chart" role="img" aria-label="Trend harian laporan semasa dan tempoh sebelumnya"><ResponsiveContainer width="100%" height={220}><ComposedChart data={trend} margin={{top:15,right:6,bottom:0,left:-22}}><defs><linearGradient id="ds-volume" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#7165e8" stopOpacity={.28}/><stop offset="100%" stopColor="#7165e8" stopOpacity={.01}/></linearGradient></defs><CartesianGrid strokeDasharray="3 5" vertical={false} stroke="#edf0f5"/><XAxis dataKey="date" tickFormatter={shortDate} minTickGap={34} tick={{fontSize:12,fill:'#8490a4'}} axisLine={false} tickLine={false}/><YAxis allowDecimals={false} tick={{fontSize:12,fill:'#8490a4'}} axisLine={false} tickLine={false}/><Tooltip labelFormatter={shortDate} contentStyle={{borderRadius:12,border:'1px solid #e7eaf2',fontSize:14}}/><Area type="monotone" dataKey={trendMetric} name={trendMetric==='reports'?'Laporan tempoh ini':'Tinggi/Kritikal tempoh ini'} stroke="#7165e8" strokeWidth={3} fill="url(#ds-volume)" isAnimationActive={false}/>{info?.comparison&&<Line type="monotone" dataKey={trendMetric==='reports'?'previous':'previous_high'} name="Tempoh lepas (hari sepadan)" stroke="#aeb7c8" strokeDasharray="4 4" strokeWidth={2} dot={false} isAnimationActive={false}/>}</ComposedChart></ResponsiveContainer></div>
        <div className="ds-chart-footer">{info?.comparison?<><span>{shortDate(info.comparison.from)} – {shortDate(info.comparison.to)} sebagai pembanding</span><strong>{chartDelta===null?'Asas tempoh lepas = 0':`${Math.abs(chartDelta)}% ${chartDelta>=0?'lebih banyak':'lebih sedikit'}`}</strong></>:<span>Perbandingan tersedia apabila tempoh tertentu dipilih.</span>}</div>
        {period?.trendLimited&&<p className="ds-method-note">Trend dihadkan kepada 366 hari terakhir. Kad statistik merangkumi keseluruhan tempoh.</p>}
      </article>
    {!current.total&&<p className="ds-method-note">Belum cukup data untuk dibandingkan</p>}
    <div className="ds-lower-grid">
      <Fold title="Pos dengan laporan Tinggi/Kritikal" icon={MapPin} summary={info?.posts?.length?`Teratas: ${info.posts[0].name} (${info.posts[0].high})`:'Tiada data pos'}>
        {info?.posts?.length?info.posts.map((p,i)=><Link to={postUrl(p.id_pos)} className="ds-post-row" key={p.id_pos}><span className="ds-rank">{String(i+1).padStart(2,'0')}</span><div><strong>{p.name}</strong><small>{p.reports} laporan · {p.classified} dikelaskan</small></div><span className="ds-post-high">{p.high}<small>Tinggi/Kritikal</small></span><ArrowUpRight size={15}/></Link>):<EmptyState title="Tiada data pos" description="Laporan dalam tempoh dipilih akan membentuk senarai ini."/>}
      </Fold>
      <Fold title="Berapa lama laporan menunggu?" icon={Clock3} className="ds-backlog" summary={pendingKnown?`${pending} belum diputuskan`:'Data tidak tersedia'}><div className="ds-backlog-total"><strong>{pendingKnown?pending:'—'}</strong><span>belum diputuskan</span></div>
        {(info?.backlog||[]).map((b,i)=><div className="ds-age-row" key={b.age}><span>{b.age}</span><div><i style={{width:(pending?b.count/pending*100:0)+'%',background:['#55b6a5','#dba354','#c46b80'][i]}}/></div><strong>{b.count}</strong></div>)}
        <Link to={'/semakan?'+new URLSearchParams({status:'Dihantar',...(filters.location?{post:filters.location}:{}),...(filters.risk?{risk:filters.risk}:{})}).toString()} className="ds-text-link">Buka barisan semakan <ArrowRight size={15}/></Link><p className="ds-method-note">Usia sejak tarikh laporan, merentas semua tarikh.</p>
      </Fold>
    </div>
    <Fold title="Kategori insiden" icon={BarChart3} summary={topCategory?`Terbanyak: ${topCategory.name} (${topCategory.value})`:'Tiada kategori'}>
      {data.byCategory?.length?<ResponsiveContainer width="100%" height={240}><BarChart data={data.byCategory} margin={{left:-22}}><CartesianGrid strokeDasharray="3 5" vertical={false} stroke="#edf0f5"/><XAxis dataKey="name" tick={{fontSize:12}}/><YAxis allowDecimals={false} tick={{fontSize:12}}/><Tooltip/><Bar dataKey="value" name="Laporan" fill="#7165e8" radius={[4,4,0,0]} isAnimationActive={false}/></BarChart></ResponsiveContainer>:<EmptyState title="Tiada kategori" description="Tiada laporan untuk penapis ini."/>}
    </Fold>
  </section>;
}
