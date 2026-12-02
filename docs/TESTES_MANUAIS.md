# Testes manuais — percurso da Fase 4

Execute os passos numa instalação limpa, com dados fictícios. Registe captura de ecrã, resultado esperado, observado e falhas.

1. **RF01** — Criar conta com pseudónimo, email e password de 10+ caracteres. Entrar e terminar sessão; testar email repetido.
2. **RF02** — Aceder a registo sem consentimento: deve bloquear. Conceder consentimento de saúde e, separadamente, chat; revogar; verificar bloqueio imediato.
3. **RF03** — Exportar JSON, confirmar conteúdo dos dados próprios. Eliminar conta com password e tentar voltar a entrar.
4. **RF04–08** — Iniciar chat num toque; selecionar só ouvir; enviar texto neutro. Sem chave OpenAI deve mostrar mensagem de indisponibilidade, **nunca fingir resposta de IA**. Com chave e contrato válidos, avaliar separadamente o provider.
5. **RF09/RF10** — Em conta de teste, enviar frases sintéticas para triagem; verificar desvio sem chamada automática. **Não interpretar o resultado como deteção clinicamente fiável**.
6. **RF11 (modo demonstração)** — Abrir SOS a partir de todas as vistas; verificar números 112, SNS24, 1411 e contacto de confiança. Clicar em **Simular chamada** e **Simular SMS**; confirmar que aparece um aviso de demonstração e que nenhuma aplicação de chamadas/mensagens é aberta. Repetir em **Recursos**. Não realizar chamadas reais.
7. **RF12** — Criar ficha fictícia e Plano B; guardá-los; criar cópia cifrada com PIN; bloquear internet; recarregar `/sos` e abrir ficha offline com PIN; rejeitar PIN incorreto; eliminar cópia.
8. **RF13** — Preencher e guardar acompanhamento pós-SOS.
9. **RF14** — Fazer check-in apenas com humor e stress (3 toques no percurso mínimo). Testar valores 1–5, opcionais e erros.
10. **RF15/16** — Fazer sete registos em diferentes momentos; ver gráfico dia/semana/mês e heatmap. Com menos de sete, mostrar contagem restante.
11. **RF17/18** — Consultar 16 técnicas, filtrar noite (4 próprias para noite e as técnicas universais). Guardar preferência de lembrete, escolher a hora e clicar em **Testar lembrete agora**. Com a aplicação aberta, verificar o aviso à hora escolhida. Fazer dois check-ins seguidos de stress ≥4: verificar apenas um alerta no dia.
12. **RF19/20** — Consultar os recursos; conta admin cria/oculta recurso; verificar publicação. Validar contacto e data da informação antes de uso real.
13. **RF21** — Conceder consentimento da comunidade, publicar com pseudónimo, verificar pendente; conta admin aprova; reportar; ocultar.
14. **RNF06/09/12** — Repetir navegação com tamanho de letra 200%, modo noite e largura de ecrã 360px; testar com teclado e leitor de ecrã.
15. **RNF01/02/03** — Medir latência de rede real, simular timeout OpenAI e testar offline em dois dispositivos; registar resultados sem inventar percentagens.

## Comandos automáticos

```powershell
cd backend
npm install
npm test
npm run test:coverage
```

```powershell
cd frontend
npm install
npm run build
npm test
npx playwright install chromium
npm run test:ui
```

Os testes de interface `npm test` usam API simulada; é necessário executar os testes de navegação num navegador e os percursos manuais com PostgreSQL real. Nenhum destes testes substitui validação de segurança, usabilidade ou crises.
