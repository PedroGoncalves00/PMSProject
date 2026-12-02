# Cuidar de Quem Cuida — Fase 4 · Aplicação Full-Stack

Plataforma académica de apoio emocional para cuidadores informais, construída a partir do **Relatório da Fase 2** de Processos e Métricas de Software (UMa, 2026/2027).

**Frontend:** React 19 + TypeScript + Vite · **Backend:** Node.js 22 + Express 4 + TypeScript · **Dados:** PostgreSQL 16 · **Deploy local:** Docker Compose + Nginx · **PWA:** Service Worker, SOS offline e ficha local cifrada com PIN.

> ⚠️ **AVISO:** Esta é uma implementação académica com fluxos reais de autenticação, dados e interface, mas **não é um serviço clínico validado**. As regras de triagem de crise são experimentais; não foram demonstradas a sensibilidade de 95%, a conformidade integral com RGPD/WCAG nem as condições de privacidade de qualquer fornecedor de IA. Não use dados reais de cuidadores ou de dependentes durante a demonstração. Nunca dependa desta aplicação para uma emergência.

## 1. Executar no Windows com Docker (alternativa)

**Se utilizas PostgreSQL local e Windows, segue antes a secção 5 (sem Docker).**

1. Instalar o **Docker Desktop** (com WSL 2 ativo) e iniciar o Docker Desktop.
2. Extrair o ZIP para uma pasta simples, por exemplo `C:\PMS\Cuidar_de_Quem_Cuida_FINAL`.
3. Fazer duplo clique em **`INICIAR_WINDOWS.bat`**. O script cria o `.env` com segredos aleatórios quando ainda não existe, constrói as imagens e inicia PostgreSQL, API e frontend.
4. Abrir **http://localhost:8080** num navegador. Se demorar a abrir, executar `docker compose ps` numa janela PowerShell para verificar os serviços.
5. Clicar em **Criar conta**, usar pseudónimo, email de teste e palavra-passe de 10+ caracteres. Ao abrir o **Chat**, **Registo emocional** ou **Painel**, surge um ecrã de consentimento explícito caso ainda faltem autorizações; também podes gerir cada autorização em **Conta e privacidade → Privacidade e consentimentos**.
6. Para terminar os serviços, abrir **`PARAR_WINDOWS.bat`**. Os dados fictícios ficam no volume persistente `postgres_data`.

Para correr manualmente no terminal:

```powershell
cd C:\PMS\Cuidar_de_Quem_Cuida_FINAL
powershell -ExecutionPolicy Bypass -File .\scripts\CONFIGURAR_WINDOWS.ps1
docker compose up --build -d
docker compose ps
# Abre http://localhost:8080
```

**Pré-requisitos:** Docker Desktop e internet para obter imagens e dependências na primeira execução; portas 8080 (interface), 4000 (API apenas local) e 5434 (Postgres apenas local) livres. A porta 8080 é publicada no computador anfitrião; não colocar esta aplicação na internet sem HTTPS, auditoria e validação. Python não é necessário.

**Ver erros:** `docker compose logs -f api` e `docker compose logs -f web`.

## 2. Criar conta e dados fictícios de apresentação

Na pasta raiz do projeto, depois de iniciar os serviços:

```powershell
docker compose exec api node dist/demo.js
```

Serão impressos o email e uma palavra-passe **aleatória** da conta de demonstração. É criada apenas quando ainda não existe, com 15 registos emocionais inventados. O ficheiro `.env` e a base de dados **não** fazem parte do ZIP, e não há credenciais pré-definidas.

### Como aceder à administração

1. Editar `.env` **antes de criar a conta administrativa**, acrescentando `ADMIN_BOOTSTRAP_EMAIL` (teu email de teste) e `ADMIN_BOOTSTRAP_PASSWORD` (mínimo de 12 caracteres).
2. Executar `docker compose up -d --force-recreate api`.
3. Iniciar sessão com essas credenciais. A opção Administração aparece no menu do perfil. Recomenda-se remover as variáveis do `.env` após a criação e recriar a API.

## 3. Integração com a API OpenAI — opcional, não configurada por omissão

A funcionalidade de IA real **não pode funcionar sem credenciais válidas e um contrato adequado**.

1. Confirmar com o responsável técnico do grupo as condições de tratamento dos dados e o DPA aplicável. **Uma chave da API OpenAI não garante, por si só, retenção zero, residência na UE ou conformidade RGPD. Usar apenas dados fictícios nesta demonstração.**
2. Preencher em `.env`:

```dotenv
OPENAI_API_KEY=CHAVE_SECRETA
OPENAI_MODEL=gpt-4.1-mini
```

3. Reiniciar o backend (sem Docker, fechar as janelas e executar `INICIAR_SEM_DOCKER_WINDOWS.bat`; com Docker, executar `docker compose up -d --force-recreate api`). **Nunca** colocar a chave no React, no GitHub ou no ZIP de entrega.

**Sem estes dados**, o chat grava a mensagem e devolve honestamente um aviso de indisponibilidade e contactos de apoio — **não fabrica respostas de IA**. O backend executa o filtro determinístico preliminar antes da chamada externa, remove padrões simples de emails/telefones e aplica um timeout de 15 s. Isto **não constitui** anonimização robusta ou triagem clínica validada.

## 4. Funcionalidades disponíveis

- **Pessoa cuidada (nova extensão):** conta própria, associação autorizada por código de utilização única, autorrelatos de humor/dor/energia/sono, observações do cuidador autorizadas, dashboard com evolução e alertas descritivos, histórico e revogação. Vê `docs/PESSOA_CUIDADA.md` para instalar, testar e atualizar a base de dados existente. Os dados novos são cifrados e não são enviados à IA.

- **Conta e dados:** registo/login, JWT, consentimento por finalidade, exportação JSON e eliminação de conta.
- **Chat:** escuta/sugestões, armazenamento cifrado das mensagens, histórico e retenção automática ≤90 dias, alerta lexical antes da IA, fallback técnico e contactos humanos.
- **Check-in:** humor e stress (1–5) obrigatórios, bem-estar e causas opcionais; dois registos seguidos com stress ≥4 geram alerta (até um por dia).
- **Painel:** gráficos dia/semana/mês e mapa de calor com mínimo de 7 registos.
- **SOS:** acesso sem login, apresentação dos números 112, SNS24 e 1411, simulação de chamadas e SMS sem abrir aplicações externas, contacto de confiança, ficha de emergência/Plano B e formulário pós-SOS. **Esta versão académica nunca inicia chamadas ou mensagens.**
- **Offline:** Service Worker e ecrã SOS com contactos pré-incluídos; ficha offline cifrada com AES-GCM e chave derivada do PIN do utilizador; 16 micro-pausas e três contactos nacionais com fallback quando a API falha. O registo de humor offline **não tem fila de sincronização** nesta versão.
- **Outros:** 16 micro-pausas (4 específicas para a noite), lembretes visíveis enquanto a aplicação estiver aberta com opção de testar, recursos públicos filtráveis, comunidade com moderação prévia e denúncia, painel administrativo de recursos e publicações, modo escuro e escala de letra até 200%.

### Revisão de funcionalidade e botões — versão corrigida

- Registo e login testados; o formulário de registo não conserva uma palavra-passe escrita no ecrã de login.
- Chat, registo de humor e painel orientam para a autorização explícita necessária, com continuação após consentimento.
- Chat permite enviar com **Enter** (Shift+Enter introduz nova linha), apresenta estados de crise e de IA indisponível e mantém o texto para nova tentativa se o envio falhar.
- Lembretes têm **Guardar preferência**, **Testar lembrete agora** e aviso à hora escolhida com a aplicação aberta.
- SOS apresenta contacto de confiança com percurso para login quando necessário; todos os botões de chamada e SMS são **simulações locais**, sem ligações `tel:` ou `sms:`. Os botões dos recursos também não fazem chamadas reais.
- Ficha online e cópia com PIN; comunidade, filtros, painel, privacidade, perfil e micro-pausas verificados por testes de interface com API simulada.
- A API pode agora ler a configuração `.env` na raiz ou em `backend/.env` ao executar sem Docker.

### Limitações e divergências que deves conhecer para a defesa

| Área | Situação atual |
|---|---|
| React/TypeScript + Node/Express + PostgreSQL | **Implementado em código**, corresponde à arquitetura escolhida na Fase 2. |
| Instalação com Docker | **Preparada**, mas não foi possível testar uma instalação Docker nesta sessão por não existir Docker no ambiente de criação. |
| Build npm/Vite e TypeScript API | Build da versão anterior executado; build desta extensão ainda por confirmar localmente.. |
| IA real | Integração OpenAI pronta a configurar, sem credenciais; não é possível demonstrar respostas reais até a equipa configurar. |
| Triagem de crise | Filtro lexical experimental sem validação do requisito de deteção ≥95%. |
| RGPD/segurança | JWT, hash de password e cifragem de mensagens/fichas; falta auditoria, TLS externo, cifragem de volume e acordos com fornecedor. |
| Offline | SOS e ficha com PIN; chamadas e SMS desativados intencionalmente nesta demonstração; registo de humor offline não sincroniza. |
| Alertas e lembretes | Alertas de stress persistidos; lembretes em primeiro plano com teste; sem sistema de push notifications em segundo plano. |
| Recursos locais | Base inicial contém três contactos nacionais; faltam ≥30 recursos locais validados e mecanismo completo de gestão dos contactos SOS. |
| Testes | Na revisão anterior: 29 testes de domínio e 10 testes de interface com API simulada. Ver `docs/PESSOA_CUIDADA.md` para o estado dos novos testes.. Testes com PostgreSQL real, E2E no Chromium, cobertura global ≥60%, SUS e WCAG pendentes. |

Consulte `docs/MATRIZ_RASTREABILIDADE.md` e `docs/TESTES_MANUAIS.md` para o estado requisito por requisito.

## 5. Desenvolvimento fora do Docker

Necessitas de Node.js ≥20.19, npm e PostgreSQL 16. Cria uma base de dados chamada `cqc` no pgAdmin e executa `db/init.sql`. Configura o ficheiro `.env` na **raiz do projeto**, ou `backend/.env`, incluindo:

```dotenv
DATABASE_URL=postgresql://postgres:PALAVRA_PASSE_AQUI@localhost:5432/cqc
PORT=4000
CORS_ORIGIN=http://localhost:5173
JWT_SECRET=UMA_CHAVE_ALEATORIA_COM_PELO_MENOS_32_CARACTERES
ENCRYPTION_KEY=32_BYTES_ALEATORIOS_EM_BASE64
```

Substitui os exemplos pelos dados locais. Se a palavra-passe do PostgreSQL tiver caracteres especiais, usa codificação URL na ligação. Os segredos podem ser gerados por `scripts/CONFIGURAR_WINDOWS.ps1`, que cria `.env` apenas se ainda não existir. **O script não define a DATABASE_URL, porque a configuração da base de dados local varia.** Nunca publiques o ficheiro `.env`.

**Atualização de uma instalação existente:** mantém o `.env` e a chave de encriptação originais. A nova extensão aplica uma migração transacional e idempotente no arranque da API; o utilizador PostgreSQL deve ser proprietário das tabelas ou ter as permissões DDL necessárias. Faz uma cópia de segurança antes da atualização. Não é necessário apagar/recriar `cqc`.

**Windows, depois de preparar PostgreSQL e `.env`:** podes simplesmente abrir `INICIAR_SEM_DOCKER_WINDOWS.bat`. O script instala dependências que faltem, inicia API e frontend em duas janelas de terminal e abre `http://localhost:5173`. Mantém essas janelas abertas durante a utilização. Se não funcionar, lê a mensagem de erro na janela `CQC - API`.

```bash
cd backend
npm install
npm run dev
```

Noutra consola:

```bash
cd frontend
npm install
npm run dev
# http://localhost:5173, proxy da API para localhost:4000
```

A URL `/api/v1/health` devolve a versão da API. O reverse proxy do frontend aponta para a API quando usas Docker.

## 6. Testes automáticos

A suite de testes unitários de domínio **não necessita de npm install**:

```bash
node --test backend/tests/domain.test.mjs
```

Para relatório detalhado de cobertura dos módulos puros:

```bash
node --experimental-test-coverage --test backend/tests/domain.test.mjs
```

Executados e aprovados nesta revisão:

```bash
cd backend
npm ci
npm run build
npm test
# 29 testes de domínio
```

```bash
cd frontend
npm ci
npm run build
npm test
# 10 testes de interface React com respostas de API simuladas
```

Opcional, para testes de navegação em Chromium (precisa do navegador instalado e de permissão para o iniciar):

```bash
cd frontend
npx playwright install chromium
npm run test:ui
```

Neste ambiente de revisão o Chromium não iniciou devido a restrições de execução, pelo que a suite E2E fica para executar no teu PC. A base de dados PostgreSQL também não estava disponível aqui; as 8 verificações de UI usam uma API simulada, **não substituem** testes integrados contra uma base de dados real.

## 7. Estrutura

```text
Cuidar_de_Quem_Cuida_FINAL/
├── INICIAR_WINDOWS.bat
├── PARAR_WINDOWS.bat
├── docker-compose.yml
├── .env.example
├── db/init.sql
├── backend/
│   ├── Dockerfile
│   ├── package.json / tsconfig.json
│   ├── src/server.ts / db.ts / crypto.ts / demo.ts
│   ├── src/domain/*.mjs
│   └── tests/domain.test.mjs
├── frontend/
│   ├── Dockerfile / nginx.conf
│   ├── package.json / vite.config.ts
│   ├── src/App.tsx / styles.css / api.ts / offline.ts
│   └── public/sw.js / manifest.webmanifest / icon.svg
├── scripts/
└── docs/
```

## 8. Próximas tarefas para a entrega de 3 e 17 dezembro

- Executar uma instalação limpa na máquina do grupo, confirmar cada endpoint da API com PostgreSQL real e correr os testes E2E num navegador.
- Configurar de modo seguro a API OpenAI sob contratos/documentação de privacidade válidos; testar casos normais, falhas e cenários de risco com especialistas.
- Concluir e verificar catálogo de ≥30 recursos da Madeira, moderação e lembretes conforme os requisitos priorizados.
- Fazer testes de usabilidade (≥5 pessoas, SUS), auditoria WCAG 2.1 AA, teste mobile/offline, desempenho e cobertura de módulos críticos.
- Apresentar à professora apenas métricas demonstradas, documentando claramente as pendências.

**Este repositório não contém o relatório PDF, dados de cuidadores reais, passwords ou segredos de API.**
