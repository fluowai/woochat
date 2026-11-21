# Auditoria funcional do WACRM — 20 de novembro de 2026

O inventário da aplicação principal encontrou 46 páginas, 146 arquivos de rota de API, 221 handlers HTTP exportados e 83 migrações SQL. A suíte principal executou 1.711 testes e aprovou todos os 176 arquivos. Apenas 23 diretórios de rota contêm testes colocados ao lado do handler. Esse número mede a organização dos testes. A cobertura de execução por função e por ramo não foi instrumentada.

## Correções prioritárias identificadas

| Prioridade | Área | Evidência no código | Correção proposta |
|---|---|---|---|
| P0 | WooCalls | O fallback de autenticação de demonstração em `src/app/api/woocalls/session/route.ts:22` está ativo sem distinguir produção. A mesma rota opera sobre sessões do motor e seleciona a primeira sessão global em vários fluxos. | Exigir sessão Supabase, papel e vínculo da sessão do motor com a conta para consulta, pareamento, encerramento e exclusão. Cobrir usuários anônimos e contas diferentes em testes de regressão. |
| P0 | Autenticação e revenda | O proxy copia os cabeçalhos de entrada e só sobrescreve os cabeçalhos internos do Supabase quando identifica uma revenda. As fábricas de cliente e o login consomem esses valores. Referências em `src/proxy.ts:65`, `src/lib/supabase/server.ts:13` e `src/app/api/auth/login/route.ts:27`. | Descartar cabeçalhos internos recebidos do cliente antes do encaminhamento. Resolver a configuração em uma fonte controlada pelo servidor e testar domínio principal e domínios de revenda. |
| P1 | Micro-Flows · validação | `src/app/api/flows/public/form/[token]/route.ts:53` aceita qualquer valor cujo tipo JavaScript seja `object`, incluindo `null` e arrays. `src/lib/flows/form-sessions.ts:186` só verifica preenchimento de obrigatórios. O POST também cai em 500 para token inexistente. | Exigir objeto de respostas, validar campos e valores pelo schema e emitir 400, 404, 410, 409 ou 422 conforme a causa. Usar erros tipados para separar entrada inválida de indisponibilidade do banco. |
| P1 | Micro-Flows · concorrência | A submissão lê o status e grava por ID em operações distintas. A marcação de expiração também atualiza por ID. Requisições simultâneas podem processar duas respostas ou sobrescrever o estado mais recente. | Fazer a transição condicional por status e validade no Postgres e processar a retomada uma única vez. Testar submissão simultânea e expiração concorrente. |
| P1 | Micro-Flows · retomada | O POST devolve sucesso mesmo quando a retomada falha. `src/lib/flows/engine.ts:1783` verifica que a execução está ativa, mas não confirma que aguarda o nó daquela sessão. Se a criação da sessão falhar, o motor ainda pode enviar uma chamada sem link e entrar em espera. | Vincular a retomada à sessão e ao nó ativos, persistir um estado recuperável e impedir espera quando o link não foi criado ou entregue. Testar tentativa posterior e formulário antigo. |
| P1 | WooCalls · resposta da API | A rota responde sucesso em encerramento e exclusão mesmo se o motor rejeitar a operação ou estiver fora do ar. | Validar a ação e o identificador de sessão, verificar a resposta do motor e refletir falhas com um status adequado. |
| P2 | Licenciamento · isolamento dos testes | A execução local modificou `.woodesk/license/last-seen.json`, arquivo versionado que o licenciamento também usa em runtime. | Separar estado de execução da árvore versionada e direcionar testes a um diretório temporário. |
| P2 | Compatibilidade do ambiente | O manifesto declara Node a partir de 20.0.0. O Next.js instalado exige 20.9.0 e o plugin Tailwind para Prettier exige 20.19.0. | Alinhar `engines` e documentação com a versão mínima das ferramentas do projeto. |
| P2 | Metadados MCP | O serviço anuncia a versão 0.1.0 via protocolo, enquanto seu `package.json` declara 0.1.1. | Usar uma fonte única para a versão informada pelo pacote e pelo servidor. |

Os achados de autorização foram identificados por leitura do código. Os dois retornos 500 do formulário público foram reproduzidos em HTTP contra um banco simulado local. A auditoria não enviou mensagens, não pareou números e não executou operações contra ambientes externos.

## Publicação das correções

1. Aplique `088_flow_form_resume.sql` antes de publicar a versão que usa os novos campos. A migração vincula à execução apenas a sessão pendente mais recente do nó que está em espera.
2. Refaça o pareamento das linhas legadas do WooCalls com uma conta administradora. O CRM acessa o motor pela rede interna. Para habilitar o discador direto, configure `WACALLS_TRUSTED_CIDRS` no Portainer com os CIDRs da rede privada ou VPN de operadores de confiança. O discador direto tem acesso ao motor compartilhado. A configuração padrão restringe esse acesso ao loopback.
3. Quando as respostas já estiverem salvas, uma falha anterior ao avanço permite retentar pelo mesmo formulário. Se o avanço puder ter executado ações externas, o estado fica registrado para revisão. Consulte os eventos do funil e o histórico de mensagens antes de continuar o atendimento.
4. Preserve o arquivo de estado da licença entre reinícios. A instalação pode definir `WOODESK_LICENSE_STATE_FILE` para apontar para seu volume persistente. Os testes usam um diretório temporário.

## Validação funcional por área

| Área | Evidência disponível | Validação que requer homologação |
|---|---|---|
| Autenticação, configurações e equipe | Suítes de login, proxy, roteamento de contas e permissões. | Cadastro, confirmação, redefinição de senha, convite e troca de conta com usuários de teste. |
| Atendimento, contatos, funil comercial, tarefas e notificações | Testes das bibliotecas de CRM e do dashboard, além das rotas que têm casos automatizados. | Criar, editar, importar, transferir e consultar dados com perfis distintos. Verificar atualização em tempo real em duas sessões. |
| WhatsApp, canais, campanhas e ligações | Testes com dependências simuladas para provedores, envio, webhooks e WooCalls. | Parear WAHA, configurar Meta, enviar e receber mensagens e mídia com número de teste, interromper campanha e validar pareamento e isolamento de chamadas. |
| Automações, cadências, funis e bot público | Suítes dos motores, do formulário público e do editor de fluxos. | Exercitar cron, repetição de eventos, esperas, retomadas, entrega e recuperação de falhas com Postgres real. |
| IA, base de conhecimento, voz, SDR e prospecção | Testes de ferramentas, provedores, qualificação, presets e prospecção. | Validar credenciais de homologação, latência, consumo de créditos, falha do provedor e conversão de uma empresa de teste em contato e oportunidade. |
| Plataforma, SaaS, revenda, white label e licenciamento | Suítes de autorização, limites, licenças e branding. O gateway local oferece caminho sandbox. | Conferir isolamento entre duas empresas e duas revendas, migrações, permissões administrativas e ciclo de cobrança no provedor de teste. |
| API pública, MCP e serviços externos | Inventário de rotas, testes de bibliotecas e revisão da esteira. | Validar escopos de API, integração MCP ponta a ponta e serviços externos com configuração dedicada. |

## Verificação executada

- `npm test` — 176 arquivos e 1.711 testes aprovados.
- `npm run typecheck` — aprovado no Node 22.17.1.
- `npm run lint` — aprovado com 0 erros e 345 avisos.
- `npm run build` — aprovado. A etapa de geração terminou em 150/150 e o Next.js produziu o servidor standalone.
- `npm run typecheck --prefix mcp-server` e `npm run build --prefix mcp-server` — aprovados após instalar as dependências próprias do serviço com `npm ci`. O modo somente leitura anunciou sete ferramentas. Com os três grupos habilitados, as 11 ferramentas passaram por stdio contra uma API simulada em loopback, incluindo a verificação dos métodos e caminhos HTTP.
- As 37 páginas do dashboard redirecionaram usuários anônimos para `/login` com HTTP 307.
- A bateria básica de HTTP teve 47 de 49 resultados esperados na primeira passagem após restaurar o compilador. O convite e o formulário público precisaram de nova compilação e retornaram 200 na repetição individual. As verificações básicas cobriram também as cinco páginas de autenticação, a raiz, o 404, o healthcheck, a proteção dos templates de WhatsApp e a rejeição de respostas fora do formato.
- No Edge, passaram oito verificações de navegação e renderização sem exceções JavaScript. Foram exercitados login, cadastro, recuperação de senha, redirecionamento do dashboard, formulário inexistente, formulário ativo, formulário expirado e estado de chat indisponível do bot. Com o teste adicional do bot, as 46 páginas do inventário tiveram verificação básica de acesso ou renderização.
- Formulários públicos, seis casos HTTP com dados simulados. Passaram o GET de sessão ativa (200), o GET de sessão expirada (410), o GET de sessão inexistente (404) e o POST com campo obrigatório ausente (422). Dois casos falharam, retornando 500 para respostas nulas (esperado 400) e token inexistente no POST (esperado 404).
- Bundle SQL — as 83 migrações correspondem ao conteúdo dos arquivos individuais e estão na mesma ordem.
- Ambiente local — o binário SWC instalado estava truncado. O pacote Windows x64 da mesma versão, 16.3.8, foi baixado, validado e restaurado em `node_modules`.
- A validação de migrações pela esteira depende de Supabase local e Docker. Não houve aplicação de migrações ao banco configurado no projeto.
