# Verificação realizada na revisão funcional

## Executado com sucesso neste ambiente

- **29 testes unitários de domínio**: 29 aprovados, 0 falhados.
- **10 testes de interface React com API simulada**: 10 aprovados, 0 falhados. Cobrem autenticação, consentimentos, chat com falha/crise, check-in, painel, lembretes, SOS com chamadas/SMS simulados, contacto de confiança, ficha online e offline com PIN, comunidade, conta, privacidade, exportação, recursos, micro-pausas e administração.
- **Compilação TypeScript + Vite do frontend** com `npm run build`: bem-sucedida.
- **Compilação TypeScript do backend** com `npm run build`: bem-sucedida.
- **Instalação npm de frontend e backend**: bem-sucedida; foram criados ficheiros `package-lock.json` para instalações reproduzíveis.
- **Cobertura apenas dos módulos de domínio testados:** 100% linhas, 90,8% ramos, 97,87% funções. **Não equivale a cobertura global da aplicação**.
- Verificação de sintaxe e tipos de TypeScript dos ficheiros compilados: sem erros.
- Sintaxe do Service Worker validada com `node --check`.
- `docker-compose.yml` parseado como YAML válido (3 serviços: db, api, web).
- `package.json` de frontend/backend parseados como JSON válido.
- Empacotamento sem `.env`, dados privados ou dependências instaladas.

## Não executado/validado neste ambiente

- **Docker Compose end-to-end**: comando `docker` não está disponível.
- **Navegador Chromium**: existe um teste E2E de navegação incluído, mas o processo não conseguiu iniciar no ambiente isolado (`socket() failed: Operation not permitted`); executar na máquina do grupo.
- **Testes de integração com PostgreSQL**, login HTTP real, administração HTTP real, instalação PWA num browser e Azure OpenAI real.
- **Testes de usabilidade/SUS**, testes com dispositivos físicos, auditoria WCAG/RGPD, validação clínica e metas de latência/disponibilidade.

## Responsabilidade da equipa antes da entrega oficial

1. Executar `INICIAR_WINDOWS.bat` num computador com Docker Desktop e internet.
2. Confirmar que **frontend, API e base de dados** iniciam e que registos persistem entre reinícios.
3. Executar `npm test` nas pastas backend e frontend, `npm run test:ui` no frontend com Chromium e os passos de `TESTES_MANUAIS.md`, registando evidência.
4. Corrigir qualquer divergência antes de o professor avaliar o sistema; usar `MATRIZ_RASTREABILIDADE.md` para lacunas.
5. Não colocar em produção pública nem introduzir dados reais de saúde.
