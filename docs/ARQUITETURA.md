# Arquitetura implementada

Esta aplicação segue a separação em camadas descrita no **Relatório da Fase 2**. É uma implementação nova do código-fonte e não reutiliza o servidor Python/SQLite do MVP anterior.

```mermaid
flowchart LR
  A[Cuidador informal] --> B[React + TypeScript PWA]
  B --> C[Express + TypeScript API]
  C --> D[(PostgreSQL 16)]
  C --> E[Triagem lexical de crise]
  E -->|Sem sinal detetado| F[Orquestrador LLM]
  F -->|Configuração e contrato válidos| G[OpenAI API]
  E -->|Sinal de risco detetado| H[SOS e resposta pré-definida]
  B --> I[Service Worker e cache local]
  I --> J[Cópia cifrada da ficha de emergência]
```

## Responsabilidades e decisões

**React:** UI móvel e desktop; mostra números 112/SNS24/1411 e disponibiliza botões de simulação. Nesta versão académica, não existem ligações externas de telefone/SMS na interface. Os gráficos usam dados verdadeiramente persistidos, não exemplos hardcoded.

**Express:** autenticação JWT; validação com Zod; registo de consentimentos; cifragem dos textos e fichas com AES-256-GCM; triagem lexical antes do provedor LLM; gestão de SOS, técnicas, humor e recursos; respostas de fallback quando a IA não está configurada.

**PostgreSQL:** guarda contas, consentimentos, check-ins, conversas, dados SOS, recursos e publicações. Os dados de pessoas reais não devem ser introduzidos até validação de segurança e RGPD. Apenas mensagens e ficha estão cifradas na camada aplicacional; o volume de disco exige cifragem e backups seguros em produção.

**OpenAI API:** a aplicação contém um adaptador HTTP configurável. Está desligado por omissão. O contrato Zero Data Retention e o alojamento geográfico específico são obrigações de implantação/contratação e **não podem ser demonstrados pelo código**.

**Deteção de crise:** expressões regulares e correspondência de padrões a montante da IA. É uma rede de salvaguarda experimental que pode ter falsos positivos e falsos negativos. Não foi validada clinicamente; não substituir ajuda humana.

**PWA SOS offline:** os números de emergência e os assets essenciais são guardados no dispositivo. A ficha de emergência pode ser guardada localmente apenas se o utilizador configurar um PIN; a cifragem usa PBKDF2/AES-GCM via WebCrypto. Os botões de chamada e SMS apenas apresentam um aviso de demonstração; não existem protocolos `tel:` ou `sms:` no frontend.

## Endpoints principais

- `POST /api/v1/auth/register`, `POST /api/v1/auth/login`, `GET/PATCH/DELETE /api/v1/users/me`, `POST /api/v1/users/me/export`
- `GET/PUT /api/v1/consent`
- `POST /api/v1/chat/session`, `POST /api/v1/chat/message`, `GET /api/v1/chat/history`, `GET /api/v1/chat/session/:id`
- `GET /api/v1/sos/contacts`, `POST /api/v1/sos/trigger`, `PUT /api/v1/sos/trust-contact`, `GET/PUT /api/v1/emergency-file`, `POST /api/v1/sos/post-flow`
- `POST /api/v1/mood/check-in`, `GET /api/v1/mood/history`, `GET /api/v1/mood/triggers`
- `GET /api/v1/analytics/timeline`, `GET /api/v1/analytics/heatmap`, `GET /api/v1/alerts/preventive`
- `GET /api/v1/techniques`, `GET/PUT /api/v1/reminders`, `GET /api/v1/resources`
- `GET/POST /api/v1/community/posts`, `POST /api/v1/community/posts/:id/report`
- Administração: `GET/POST/PATCH /api/v1/admin/resources`, `GET/PATCH /api/v1/admin/sos-contacts`, `GET/PATCH /api/v1/admin/community`

Todas as rotas que tratam dados privados exigem JWT. As rotas de humor e chat verificam os consentimentos explícitos antes de continuar. Em situação de falha de rede, o ecrã SOS é independente da API.
