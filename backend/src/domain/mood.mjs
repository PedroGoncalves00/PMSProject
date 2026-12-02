/** Domain logic shared by server and directly executable tests. */
export const triggers = ['Falta de descanso','Preocupação','Falta de apoio','Outro'];
export function validateMood(payload) {
  if (!Number.isInteger(payload?.mood) || payload.mood<1 || payload.mood>5) return 'O humor deve estar entre 1 e 5.';
  if (!Number.isInteger(payload?.stress) || payload.stress<1 || payload.stress>5) return 'O stress deve estar entre 1 e 5.';
  if (payload.wellbeing!=null && (!Number.isInteger(payload.wellbeing) || payload.wellbeing<1 || payload.wellbeing>5)) return 'O bem-estar deve estar entre 1 e 5.';
  if (!Array.isArray(payload.triggers) || payload.triggers.some(x=>!triggers.includes(x))) return 'Escolhe apenas etiquetas válidas.';
  return null;
}
export function shouldAlert(records, todayAlerts=0) {
  return records.length>=2 && Number(records[0].stress)>=4 && Number(records[1].stress)>=4 && todayAlerts===0;
}
export function heatmap(records) {
  const grouped = new Map();
  for (const r of records) {
    const d = new Date(r.created_at);
    if (Number.isNaN(d.valueOf())) continue;
    const day = d.toISOString().slice(0,10), hour=d.getUTCHours(), key=`${day}-${hour}`;
    const x=grouped.get(key)||{day,hour,count:0,total:0};
    x.total+=Number(r.stress);x.count++;grouped.set(key,x);
  }
  return [...grouped.values()].map(x=>({...x,average:Math.round(x.total/x.count*10)/10})).sort((a,b)=>b.average-a.average||b.count-a.count);
}
export function aggregateTimeline(records,period='day') {
  const buckets=new Map();
  for(const r of records){
    const d=new Date(r.created_at);if(Number.isNaN(d.valueOf()))continue;
    let key=d.toISOString().slice(0,10);
    if(period==='month') key=key.slice(0,7);
    if(period==='week') { const t=new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())); t.setUTCDate(t.getUTCDate()-((t.getUTCDay()+6)%7)); key=t.toISOString().slice(0,10); }
    const o=buckets.get(key)||{date:key,count:0,mood:0,stress:0,wellbeing:0,wellbeingCount:0};
    o.count++;o.mood+=Number(r.mood);o.stress+=Number(r.stress);
    if(r.wellbeing!=null){o.wellbeing+=Number(r.wellbeing);o.wellbeingCount++;}buckets.set(key,o);
  }
  return [...buckets.values()].sort((a,b)=>a.date.localeCompare(b.date)).map(x=>({date:x.date,count:x.count,mood:Math.round(x.mood/x.count*10)/10,stress:Math.round(x.stress/x.count*10)/10,wellbeing:x.wellbeingCount?Math.round(x.wellbeing/x.wellbeingCount*10)/10:null}));
}
