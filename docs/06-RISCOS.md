# 06 - MATRIZ DE RISCOS E PLANOS DE MITIGAÇÃO (WOOTECH CRM)

| ID | Descrição do Risco | Categoria | Impacto | Probabilidade | Plano de Mitigação |
|---|---|---|---|---|---|
| **R-01** | Bloqueio de instâncias não oficiais do WhatsApp (Whatsmeow) por envio em massa | Operacional / Terceiros | Alto | Alta | Estabelecer Meta Cloud API como canal padrão corporativo; impor limites rígidos de envio, atrasos randômicos entre mensagens no conector alternativo e alertas de risco claros na UI. |
| **R-02** | Exposição de chamadas ou API não autenticada no WaCalls | Segurança | Crítico | Média | O sidecar WaCalls NUNCA deve ser exposto na internet pública. Implementar autenticação mTLS ou API Key interna com rotação periódica entre o backend Next.js e o sidecar em rede privada Docker. |
| **R-03** | Vazamento de dados entre empresas (Cross-Tenant Data Leak) | Segurança / LGPD | Crítico | Baixa | Imposição de `account_id` e `reseller_id` obrigatórios em todas as tabelas com RLS habilitado no PostgreSQL; testes unitários e de integração automatizados simulando tentativas de acesso cruzado. |
| **R-04** | Perda de áudio durante navegação no navegador pelo atendente | UX / Técnico | Alto | Média | Implementar o `SoftphoneDock` como componente de nível de layout raiz (`layout.tsx`), mantendo a sessão WebRTC isolada da árvore de páginas do Next.js. |
| **R-05** | Custos imprevistos com APIs de Inteligência Artificial (LLM & STT/TTS) | Financeiro | Alto | Média | Limite mensal de tokens e minutos por tenant configurável no Mega Admin/Revenda; circuit breakers automáticos e fallback para respostas de árvore lógica caso a cota estoure. |
| **R-06** | Violação da LGPD no armazenamento de gravações de chamadas e histórico | Jurídico / Regulatório | Crítico | Baixa | Consentimento explícito informado via URA ("Esta chamada está sendo gravada para fins de qualidade"); expurgo automático de dados baseado em política de retenção configurável (ex: 90, 180 ou 365 dias). |
| **R-07** | Conflito de versão em atualizações do Next.js 16 / React 19 | Técnico | Médio | Média | Fixar versões estritas no `package.json`, executar testes com Vitest e Playwright antes de qualquer merge na branch principal. |
| **R-08** | Inadimplência de revendas ou empresas clientes | Comercial | Médio | Média | Módulo de bloqueio automático de tenant por inadimplência com status de leitura apenas (`grace period`) antes do encerramento da conta. |

