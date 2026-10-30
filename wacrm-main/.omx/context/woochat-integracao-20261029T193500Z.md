# Contexto da execução — WooChat + Postiz + ChatbotX

## Tarefa

Executar todas as fases planejadas para o WACRM, mantendo a marca WooChat, validando o projeto e executando na porta 1609.

## Resultado desejado

Disponibilizar o WACRM com identidade WooChat e uma base pronta para integrar atendimento/automação do ChatbotX e publicação de conteúdo do Postiz sem duplicar autenticação, tenant ou CRM.

## Evidências conhecidas

- O repositório local é Next.js 16, React 19, TypeScript, Tailwind v4 e Supabase.
- Já existe camada de white-label em `src/components/brand`, `src/lib/brand.ts` e `src/lib/branding`.
- O logo WooChat foi fornecido e copiado para `public/brand/woochat-logo.png`.
- ChatbotX é monorepo com builder, worker, realtime e integrações omnichannel.
- Postiz é monorepo com frontend Next.js, backend NestJS, Prisma e Temporal.

## Restrições

- Preservar alterações preexistentes do usuário.
- Não fazer commit ou push automático.
- Respeitar as licenças AGPL do Postiz e MIT/comercial do ChatbotX.
- Usar a porta 1609 para o frontend local.

## Pontos de toque prováveis

- `src/components/brand/`
- `src/lib/brand.ts`
- `src/lib/branding/`
- `src/app/layout.tsx`
- `src/app/(dashboard)/`
- `DEV/ARCH/`, `DEV/BACKLOG/` e `DEV/WORKLOG.md`
- scripts npm e configuração de desenvolvimento

## Desconhecidos

- Credenciais reais de Meta/Supabase e disponibilidade dos serviços externos.
- Necessidade de disponibilizar os dois repositórios no mesmo processo ou como serviços separados.
- Compatibilidade final de todas as licenças de dependências e módulos enterprise.
