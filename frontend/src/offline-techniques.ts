import type {Technique} from './types';

// Catálogo básico disponível mesmo quando a API não responde. Não exige dados pessoais.
export const offlineTechniques:Technique[]=[
  {id:'breath',title:'Respiração calma',minutes:2,time:'qualquer',steps:['Inspira pelo nariz durante 4 segundos.','Expira lentamente durante 6 segundos.','Repete enquanto te sentires confortável.']},
  {id:'ground',title:'Técnica dos 5 sentidos',minutes:3,time:'qualquer',steps:['Observa cinco coisas à tua volta.','Identifica quatro coisas que consegues sentir com o toque.','Escuta três sons, nota dois cheiros e um sabor.']},
  {id:'shoulders',title:'Relaxar os ombros',minutes:1,time:'qualquer',steps:['Deixa os ombros descer.','Move-os lentamente em círculos.','Faz uma pausa confortável.']},
  {id:'water',title:'Pausa para beber água',minutes:1,time:'dia',steps:['Vai buscar um copo de água.','Bebe devagar, sem pressa.']},
  {id:'window',title:'Olhar pela janela',minutes:2,time:'dia',steps:['Afasta os olhos do ecrã.','Observa o que vês ao longe durante alguns instantes.']},
  {id:'feet',title:'Sentir os pés no chão',minutes:2,time:'qualquer',steps:['Senta-te com apoio.','Repara no contacto dos pés com o chão.','Respira sem forçar.']},
  {id:'music',title:'Ouvir uma música calma',minutes:3,time:'qualquer',steps:['Escolhe uma música de que gostas.','Escuta alguns momentos com atenção.']},
  {id:'stretch',title:'Alongamento leve',minutes:2,time:'dia',steps:['Procura uma posição confortável.','Estica suavemente os braços, sem dor.','Descansa.']},
  {id:'gratitude',title:'Identificar algo positivo',minutes:2,time:'qualquer',steps:['Pensa num pequeno momento agradável.','Repara no que te fez sentir bem.']},
  {id:'breathe-out',title:'Alongar a expiração',minutes:2,time:'qualquer',steps:['Inspira naturalmente.','Expira um pouco mais devagar, se for confortável.']},
  {id:'pause',title:'Parar um minuto',minutes:1,time:'qualquer',steps:['Senta-te, se puderes.','Afasta-te das tarefas apenas por um minuto.']},
  {id:'message',title:'Pedir apoio',minutes:2,time:'dia',steps:['Pensa em alguém de confiança.','Se quiseres, envia uma mensagem a pedir companhia.']},
  {id:'night-lights',title:'Reduzir luzes à noite',minutes:1,time:'noite',steps:['Diminui o brilho dos ecrãs.','Prepara um ambiente mais tranquilo, quando possível.']},
  {id:'night-note',title:'Fechar o dia',minutes:2,time:'noite',steps:['Escreve uma coisa que te preocupou.','Lembra-te de que nem tudo precisa de ser resolvido hoje.']},
  {id:'night-breath',title:'Respiração antes de descansar',minutes:3,time:'noite',steps:['Senta-te ou deita-te confortavelmente.','Respira suavemente, sem prender o ar.','Para caso sintas desconforto.']},
  {id:'night-silence',title:'Pausa de silêncio',minutes:2,time:'noite',steps:['Afasta notificações por um momento.','Observa o silêncio à tua volta.']}
];
