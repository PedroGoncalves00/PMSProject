# Extensão — Acompanhamento da pessoa cuidada

## Atualizar uma instalação existente (Windows, sem Docker)

1. Fecha as janelas **CQC - API** e **CQC - Interface**. Faz uma cópia de segurança da base de dados `cqc` (pgAdmin → botão direito em `cqc` → Backup) antes de atualizar.
2. Extrai o novo ZIP. Copia o conteúdo da pasta `Cuidar_de_Quem_Cuida_FINAL` para a pasta onde executavas o projeto, substituindo os ficheiros de código. Não apagues a pasta oculta `.git` nem o ficheiro `.env` original. O ZIP só contém `.env.example` e não contém segredos.
3. Mantém as configurações atuais `DATABASE_URL`, `JWT_SECRET`, `ENCRYPTION_KEY`, `OPENAI_API_KEY` e `OPENAI_MODEL` do `.env`. Preserva especialmente a chave de encriptação para continuar a ler os dados antigos.
4. Confirma que o PostgreSQL está em execução e abre `INICIAR_SEM_DOCKER_WINDOWS.bat`. Não precisas de apagar a base de dados nem de executar o `init.sql` novamente numa instalação já configurada.
5. O backend executa automaticamente uma migração transacional e idempotente antes de abrir a porta 4000. O utilizador PostgreSQL tem de poder alterar a tabela `users` e criar tabelas. A migração amplia a restrição `users_role_check` e cria `care_preferences`, `care_invites`, `care_links` e `care_records`. Não remove registos das tabelas anteriores.
6. Abre `http://localhost:5173` e verifica a API em `http://localhost:4000/api/v1/health`. Se a migração falhar, verifica a janela CQC - API (permissões, base de dados, ligação), sem apagar a base de dados.

Para uma instalação nova, segue a secção 5 do README (Node.js 22, PostgreSQL, base `cqc`, `db/init.sql`, script de configuração do `.env`, ligação local e arranque). Não introduzas dados reais durante a apresentação. A API OpenAI normal continua opcional e não é necessária para o acompanhamento.

## Demonstração com duas contas

Usa duas janelas de navegador (uma normal e uma privada) ligadas à **mesma aplicação e à mesma base de dados**. Duas instalações locais em computadores diferentes têm bases de dados diferentes; não se sincronizam automaticamente.

1. Entra com a conta existente do cuidador (ou regista uma com o tipo **Cuidador informal**).
2. Na opção **Pessoa cuidada**, seleciona **Gerar código de associação**. Copia o código e entrega-o diretamente à pessoa cuidada. Tem validade de 24 horas e só pode ser usado uma vez. Gerar outro código invalida o anterior.
3. Na segunda janela, cria uma conta com outro email e o tipo **Pessoa cuidada**. Autoriza o armazenamento dos registos de bem-estar.
4. Em **Os meus cuidadores**, introduz o código, seleciona **Verificar código**, confirma o nome do cuidador e autoriza a consulta. Opcionalmente, autoriza também que este cuidador escreva observações. Seleciona **Associar cuidador**.
5. Preenche o formulário diário com estado emocional, dor, energia, qualidade do sono e nota opcional. Guarda o registo.
6. Na janela do cuidador, abre **Pessoa cuidada**, carrega em **Atualizar** e escolhe a pessoa associada. O painel apresenta o último autorrelato, a última observação, gráficos por origem/indicador, histórico e alertas de bem-estar. Os registos da pessoa selecionada são também consultados periodicamente enquanto o painel está aberto (30 segundos).
7. Se existir permissão de observações, o cuidador pode escrever o seu próprio registo. É identificado como **Observação do cuidador**. Os indicadores que não foi possível avaliar podem ficar em branco; não é necessário inventar uma classificação. A pessoa cuidada vê essa observação no seu histórico.
8. Testa as autorizações: a pessoa cuidada pode desativar observações, retirar acesso a um cuidador, retirar o consentimento de armazenamento (revoga todas as associações) e eliminar registos individualmente. O cuidador deixa de poder consultar os dados em novos pedidos à API após a revogação. Pode também terminar a sua associação.

## Requisitos adicionados (proposta de numeração complementar à especificação original)

| Identificador | Requisito | Implementação |
|---|---|---|
| PC01 | Criar conta com papel de pessoa cuidada | Seletor de tipo de conta e validação no backend; registo público não permite `admin` |
| PC02 | Associar cuidador e pessoa cuidada com autorização | Código aleatório de 64 bits, hash SHA-256, validade 24 h, uso único, confirmação do destinatário e consentimento explícito |
| PC03 | Registar bem-estar | Escalas de humor/energia/sono (1–5), dor (0–10), nota opcional (até 800 caracteres) |
| PC04 | Consultar evolução e histórico | Indicadores atuais, gráfico de até 14 registos e histórico de até 365 registos, filtro por origem |
| PC05 | Distinguir observações e autorrelatos | Permissão por associação e origem atribuída pelo backend; valores desconhecidos permitidos nas observações |
| PC06 | Apresentar indicadores de atenção | Dor ≥8, humor ≤2 ou dor ≥6 nos dois últimos dias com registos da mesma origem |
| PC07 | Controlar acesso aos dados | JWT, verificações de identidade/papel/associação/consentimento, revogação, cifragem AES-GCM e pedidos sem cache |
| PC08 | Exportar e eliminar dados próprios | Exportação de registos próprios e metadados de associações, eliminação individual pela pessoa cuidada e eliminação em cascata ao apagar a conta |
| PC09 | Acompanhar várias pessoas | Um cuidador pode associar-se a várias pessoas mediante códigos distintos; cada pessoa pode autorizar vários cuidadores |

## Arquitetura e privacidade

- `frontend/src/Care.tsx`: interface dedicada e painel de acompanhamento, com suporte ao tema existente e layout responsivo.
- `backend/src/care.ts`: rotas `/api/v1/care/*`, validações, autorização e migração SQL.
- `backend/src/domain/care.mjs`: regras descritivas dos alertas. As escalas novas não alteram a avaliação emocional original do cuidador.
- `care_preferences`: autorização de armazenamento da pessoa cuidada; `care_invites`: códigos com hash e expiração; `care_links`: associação e permissão para observações; `care_records`: sujeito, origem, autor, data e payload cifrado. As consultas de monitorização verificam a associação e consentimento na API, não apenas no frontend. A administração não consulta os registos pela nova API.
- A pessoa cuidada partilha todos os seus registos de acompanhamento (inclusive os anteriores) com cada cuidador que autorizar. Ao retirar acesso, impede novas consultas, mas não apaga uma cópia que alguém tenha visto ou guardado. Retirar o consentimento de armazenamento termina todas as associações; os registos existentes continuam acessíveis pela própria pessoa para consulta/eliminação. Os dados novos não são enviados à OpenAI.
- O acompanhamento exige que a própria pessoa possa autorizar a associação. Representação legal/consentimento por terceiros, notificações push, auditoria clínica, retenção automática específica destes registos e avaliação legal RGPD não estão implementados. Não simula consentimento em nome de uma pessoa que não pode autorizá-lo.
- Os alertas são regras académicas descritivas, não diagnóstico nem sistema de vigilância clínica ou resposta a emergências. Não há chamadas nem notificações externas automáticas. A política definitiva de retenção e o controlo de acesso devem ser auditados antes de qualquer utilização real.

## Testes e estado da verificação desta extensão

Executado no ambiente de desenvolvimento: **36 testes de domínio passaram** (29 anteriores e 7 novos); a transpilação sintática dos cinco ficheiros TypeScript/TSX alterados também passou. O ambiente não resolveu `registry.npmjs.org`, pelo que não foi possível concluir `npm ci`, executar o build com verificação completa de tipos, executar os testes de interface com React nem testar PostgreSQL real. Não foi testada a migração contra uma base existente neste ambiente.

No teu PC, com as dependências instaladas, abre PowerShell na raiz e executa:

```powershell
cd backend
npm run build
npm test
cd ../frontend
npm run build
cd ..
```

Para testar os endpoints de ponta a ponta numa **base de dados de teste** (não usar dados reais), inicia primeiro a aplicação, abre outro PowerShell na raiz e executa:

```powershell
node backend/tests/care.integration.mjs
```

O script utiliza a API em `http://localhost:4000/api/v1`, cria três contas fictícias e tenta eliminá-las no final. Valida o papel, o consentimento, a verificação de código, o acesso por terceiros, as autorizações, a validação de dados, os registos e a revogação. Deve ser executado apenas num ambiente de teste autorizado. Se o limite de tentativas for atingido por testes anteriores, aguarda a janela de rate limit antes de repetir. Este teste de integração foi incluído, mas ainda não foi executado neste ambiente.

## Publicar no GitHub

Na pasta original com o `.git`, usa `git status --short` e verifica os ficheiros antes de os adicionar. Nunca envies `.env`, dados reais ou backups. Depois de confirmar, usa `git add .`, `git status --short`, `git commit -m "Adiciona acompanhamento da pessoa cuidada"` e `git push origin main`. O ZIP não altera o repositório remoto automaticamente.
