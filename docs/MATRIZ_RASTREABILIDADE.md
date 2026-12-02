# Matriz de rastreabilidade — Fase 4

**Fonte:** Relatório da Fase 2, requisitos RF01–RF21 (RF21 novo) e RNF01–RNF12.
**Legenda:** Implementado = código e rota existentes (não implica aceitação formal); Parcial = rota/fluxo existe, mas falta parte do critério; Não validado = ainda não testado em ambiente real.

| Requisito | Implementação | Situação | Limitação/validação pendente |
|---|---|---|---|
| RF01 Criar conta/login | `/auth/register`, `/auth/login`, formulários | Implementado | Medir tempo com utilizadores |
| RF02 Consentimento revogável | `/consent`, Privacidade | Implementado | Auditoria RGPD pendente |
| RF03 Exportar/apagar | `/users/me/export`, `DELETE /users/me` | Implementado | Testar portabilidade e backups |
| RF04 Chat 24/7 | `/chat/session`, `/chat/message` | Parcial | Disponibilidade real depende do OpenAI/configuração |
| RF05 Escuta ativa | Pergunta escuta/sugestões e prompt | Parcial | Empatia ≥4/5 em 20 conversas com 5 pessoas por validar |
| RF06 Técnicas guiadas | Catálogo com 16 técnicas | Implementado | Avaliar usabilidade |
| RF07 Identificação IA, sem diagnósticos | Avisos, prompt e filtro adicional | Parcial | Ensaios com 100 mensagens por validar |
| RF08 Adaptar tom/extensão | Prompt + `safeOutput` | Parcial | Testes com 30 mensagens por validar |
| RF09 Crise do cuidador | Regras léxicas antes de IA | **Experimental** | **Não alcança garantia clínica de 95%**, não usar para emergências reais |
| RF10 Emergência do dependente | Regras léxicas antes de IA | **Experimental** | **Não validado** com 30 frases representativas |
| RF11 SOS global | Botão fixo + números visíveis + botões de simulação, contacto de confiança | Parcial (modo demonstração) | Chamadas e SMS reais desativados intencionalmente para evitar acionamentos acidentais; testes em smartphones e offline por validar |
| RF12 Ficha + Plano B | `/emergency-file`, cópia cifrada offline por PIN | Implementado | Testes dispositivo real e consentimento da pessoa cuidada |
| RF13 Pós-SOS | `/sos/post-flow` e formulário | Parcial | O lembrete até 24 horas não é automático |
| RF14 Humor/stress e gatilhos | `/mood/check-in` e registo mínimo 3 toques | Implementado | Teste de tempo ≤30s com cuidadores pendente |
| RF15 Evolução dia/semana/mês | `/analytics/timeline`, gráficos reais | Implementado | Teste de desempenho com 12 meses de dados pendente |
| RF16 Heatmap a partir de 7 registos | `/analytics/heatmap` | Implementado | Validar agregação temporal/hora local |
| RF17 15 micro-pausas, lembretes | 16 técnicas, preferências de lembrete | Parcial | Falta notificações push/background |
| RF18 Alerta após 2 stress ≥4 | `/alerts/preventive` + lógica | Implementado | Testes de concorrência e fuso horário pendentes |
| RF19 Recursos locais e direitos | `/resources`, filtros, catálogo administrável | Parcial | **Só 3 contactos nacionais iniciais**, faltam ≥30 recursos locais validados |
| RF20 Gestão pelo administrador | `/admin/resources`, moderação | Parcial | Contactos SOS geridos em API; a interface administrativa confirma datas de verificação e a edição detalhada de números/descritivos ainda não está exposta. O 112 é imutável por segurança |
| RF21 Comunidade | Publicar, revisão, denúncia | Parcial | SLA de moderação em 24 horas não automatizado |

## Não funcionais e regras de negócio

- **RNF01/02/03:** padrões de timeout e fallback implementados, mas SLA e funcionamento offline em dispositivos reais **não medidos**.
- **RNF04:** algoritmo léxico é preliminar, **não existe validação clínica/estatística**.
- **RNF05/06:** interface e escalas responsivas desenvolvidas, mas não há prova de SUS ≥70 ou auditoria WCAG 2.1 AA completa.
- **RNF07/08:** BCrypt, JWT, parametrização SQL e AES-256-GCM aplicacional para texto/ficha; TLS externo, residência UE, contrato OpenAI e DPA não garantidos pelo código. Execução local por HTTP é apenas para desenvolvimento.
- **RNF09/10:** PWA com português europeu, testar em três browsers e dois telemóveis.
- **RNF11:** testes unitários do domínio executáveis sem dependências; medição de cobertura do projeto e integração com PostgreSQL por concluir.
- **RNF12:** modo noite e redimensionamento de fonte implementados; falta ensaio com utilizadores.
- **RN01/RN02/RN05/RN06/RN07:** interface não diagnostica intencionalmente; segurança de crise antes da IA; chamadas/SMS reais desativados nesta demonstração; linguagem não culpabilizante; sem gamificação.

**Importante:** O projeto é um protótipo académico avançado, não um serviço de apoio médico, psicológico ou de emergência validado. Não recolher dados reais até fazer avaliação de segurança, ética e proteção de dados.
