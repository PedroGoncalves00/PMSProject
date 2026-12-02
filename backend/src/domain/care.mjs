// Descriptive alerts, not a medical assessment. Input is ordered newest first.
export function wellbeingAlerts(records){
  const alerts=[];
  for(const source of ['self','caregiver']){
    const items=records.filter(r=>r.source===source);
    if(!items.length)continue;
    const latest=items[0];
    const label=source==='self'?'Autorrelato':'Observação do cuidador';
    if(latest.pain!==null&&latest.pain>=8)alerts.push(`${label}: dor elevada no último registo (${latest.pain}/10). Confirma como a pessoa se sente e procura orientação profissional se necessário.`);
    if(latest.mood!==null&&latest.mood<=2)alerts.push(`${label}: bem-estar emocional baixo no último registo. Considera conversar com a pessoa cuidada.`);
    const previous=items.find(r=>new Date(r.created_at).toISOString().slice(0,10)!==new Date(latest.created_at).toISOString().slice(0,10));
    if(previous&&latest.pain!==null&&previous.pain!==null&&latest.pain>=6&&previous.pain>=6)alerts.push(`${label}: dor de pelo menos 6/10 nos dois últimos dias com registos. Considera pedir orientação profissional.`);
  }
  return alerts;
}
