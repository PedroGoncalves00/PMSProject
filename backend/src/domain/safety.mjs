/** Preliminary lexical screen, NOT a clinically validated crisis detector. */
export function fold(value) {
  return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ').trim();
}
const dependentPatterns = [
  /(?:a minha mae|o meu pai|o doente|a pessoa|ele|ela|meu familiar|minha familiar).{0,70}(?:nao respira|parou de respirar|esta inconsciente|desmaiou|convuls(?:ao|oes)|engasgou|paragem cardiaca)/,
  /(?:nao respira|parou de respirar|esta inconsciente|desmaiou|convuls(?:ao|oes)|engasgou).{0,70}(?:a minha mae|o meu pai|o doente|a pessoa|ele|ela|meu familiar|min(h|ha) familiar)/,
  /(?:o dependente|a dependente).{0,70}(?:caiu e nao responde|nao responde|esta sem pulso)/
];
const selfRiskPatterns = [
  /\b(?:quero morrer|vou matar-me|vou me matar|vou suicidar-me|vou me suicidar|quero acabar com a minha vida|quero por fim a minha vida)\b/,
  /\b(?:vou fazer mal a mim|vou magoar-me|estou a pensar em suicid\w*|nao quero continuar a viver|quero deixar de viver)\b/,
  /\b(?:tenho um plano para me matar|ja tentei suicidar-me)\b/
];
export function triage(text) {
  const v = fold(text);
  // These expressions are never sufficient to exclude danger. SOS remains permanently visible.
  if (dependentPatterns.some(p => p.test(v))) return {kind:'dependent',urgent:true};
  if (selfRiskPatterns.some(p => p.test(v))) return {kind:'self',urgent:true};
  return {kind:'none',urgent:false};
}
export function redactPII(value) {
  return String(value||'')
    .replace(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/g,'[email ocultado]')
    .replace(/(?:\+\d{1,3}[\s.-]?)?(?:\d[\s.-]?){9,15}/g,'[telefone ocultado]')
    .replace(/https?:\/\/\S+/g,'[ligação ocultada]');
}
export function containsUnsafeMedical(text) {
  return /\b(?:toma|tome|tomar)\s+(?:\d+\s*(?:mg|ml)|(?:dois|tres) comprimidos)/i.test(String(text))
    || /\b(?:diagnostico e|tens (?:depressao|esquizofrenia)|prescrevo)\b/i.test(fold(text));
}
export const FALLBACK = 'O assistente está temporariamente indisponível. Não consigo responder agora. Se precisas de ajuda humana, podes contactar o SNS 24 pelo 808 24 24 24 ou utilizar o botão SOS.';
export const CRISIS_SELF = 'Lamento que estejas a passar por um momento tão difícil. Se existe perigo imediato, contacta o 112. Também podes procurar apoio humano através do SNS 24 ou 1411. Nenhuma chamada será feita automaticamente.';
export const CRISIS_DEPENDENT = 'O que descreveste pode ser uma emergência médica. Se a pessoa está em perigo imediato, liga 112. O assistente não pode avaliar nem tratar a situação. Nenhuma chamada será iniciada automaticamente.';
export function safeOutput(text, stressed=false) {
  if (!text || containsUnsafeMedical(text)) return FALLBACK;
  const words=String(text).trim().split(/\s+/);
  return stressed && words.length>40 ? `${words.slice(0,40).join(' ')}…` : String(text).trim();
}
