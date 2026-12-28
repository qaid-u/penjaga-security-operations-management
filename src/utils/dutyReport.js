// Which duty a guard's daily report belongs to, and when it is due (the end of that duty).
// Duty and report times are Malaysian civil time (UTC+8, no daylight saving).
const zone = 'Asia/Kuala_Lumpur';
const at = (date, time) => new Date(`${date}T${String(time).slice(0, 5)}:00+08:00`);
export const klDay = (value) => new Intl.DateTimeFormat('en-CA', { timeZone: zone }).format(value);
export const klTime = (value) => new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(value);
export const longDay = (value) => new Intl.DateTimeFormat('ms-MY', { timeZone: zone, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(value);
export const dateDay = (date) => longDay(at(date, '12:00'));

export function malayTime(value) {
  const [hour, minute] = klTime(value).split(':').map(Number);
  const period = hour < 12 ? 'pagi' : hour < 14 ? 'tengah hari' : hour < 19 ? 'petang' : 'malam';
  return `${hour % 12 || 12}:${String(minute).padStart(2, '0')} ${period}`;
}

export function timeLeft(milliseconds) {
  const minutes = Math.max(1, Math.ceil(milliseconds / 60000));
  const hours = Math.floor(minutes / 60);
  return [hours && `${hours} jam`, minutes % 60 && `${minutes % 60} minit`].filter(Boolean).join(' ');
}

function dutyWindow(row) {
  const start = at(row.tarikh_tugas, row.masa_mula);
  let end = at(row.tarikh_tugas, row.masa_tamat);
  if (row.masa_tamat < row.masa_mula) end = new Date(end.getTime() + 86400000);
  return { ...row, start, end };
}

// The duty in progress, else the next of today's that has not ended, else the one that ended last.
// "Today's" includes yesterday's night duty, which ends this morning.
export function pickDuty(rows, now) {
  const today = klDay(now);
  const duties = rows.map(dutyWindow).sort((a, b) => a.start - b.start);
  const todays = duties.filter((duty) => duty.tarikh_tugas <= today && duty.end > at(today, '00:00'));
  const duty = todays.findLast((item) => item.start <= now && now < item.end)
    || todays.find((item) => item.end > now)
    || [...todays].sort((a, b) => a.end - b.end).at(-1);
  return { duty, next: duties.find((item) => item.start > now && item.id_jadual !== duty?.id_jadual) };
}

export const reportForDuty = (reports, duty) => reports.find((report) => at(report.tarikh_laporan, report.masa_laporan) >= duty.start);
