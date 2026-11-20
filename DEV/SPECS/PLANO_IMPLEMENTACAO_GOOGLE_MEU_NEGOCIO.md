# PLANO DE IMPLEMENTAÇÃO: MÓDULO GOOGLE MEU NEGÓCIO & LOCAIS PRÓXIMOS (PLACES NEAR ME)

**Status:** Especificação Aprovada para Implementação Isolada  
**Projeto:** Woodesk Comercial (Wootech)  
**Referência Técnica:** Módulos `places-near-me`, `findPlacesNearMe` e integrações Google do repositório [`ChatbotX`](https://github.com/ChatbotXIO/ChatbotX)  
**Data:** 19 de Novembro de 2026  
**Princípio Rígido:** **Isolamento Total — Zero Impacto no Código e Funcionalidades Existentes.**

---

## 1. Visão Executiva e Objetivo

Este plano especifica a implementação da suíte **Google Meu Negócio & Locais Próximos** no Woodesk Comercial, inspirada diretamente na arquitetura validada do ChatbotX, permitindo que empresas com pontos físicos (lojas, clínicas, consultórios, concessionárias, imobiliárias e restaurantes) automatizem a interação com clientes via WhatsApp e Google Maps.

### Pilares da Funcionalidade:
1. **Gestão de Unidades e Filiais (Places Near Me):** Cadastro de locais físicos com latitude, longitude, endereço, categoria e link de rota no Google Maps.
2. **Localização Inteligente via Bot no WhatsApp:** O cliente envia sua localização pelo WhatsApp; o sistema calcula a unidade mais próxima via fórmula de Haversine e responde com o alfinete oficial de localização e rota.
3. **Acelerador de Avaliações Google (Google Reviews Booster):** Disparo automatizado de pós-atendimento com link direto oficial (`https://search.google.com/local/writereview?placeid=...`), filtrando clientes satisfeitos para avaliar no Google.
4. **Rastreamento de Tráfego do Perfil da Empresa:** Geração de links de contato para os botões do Google Meu Negócio com tags automáticas de rastreio de origem no CRM.

---

## 2. Garantia de Não-Interferência (Regra de Ouro)

Para cumprir rigorosamente o requisito de **não mexer em nada do que já funciona**:
- **Banco de Dados:** Novas tabelas criadas isoladamente na migração `085_google_business_locations.sql`. Nenhuma tabela existente (`conversations`, `messages`, `contacts`, `deals`, `flows`) terá colunas modificadas ou removidas.
- **Rotas de API:** Todos os novos endpoints residirão em namespace próprio (`/api/google-business/...`), sem alterar as rotas atuais de chat, bot ou webhook.
- **Componentes:** Telas e modais novos desenvolvidos em arquivos novos e plugados de forma condicional/modular.
- **Validação:** Rodar `npm run typecheck` e `npm test` antes e depois para certificar 100% de aprovação na suite de testes existentes.

---

## 3. Modelo de Dados (PostgreSQL / Supabase)

Nova migração: `supabase/migrations/085_google_business_locations.sql`:

```sql
-- Categorias de Locais (ex: "Filiais Zona Sul", "Clínicas Especializadas", "Pontos de Retirada")
CREATE TABLE IF NOT EXISTS place_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  rank INT NOT NULL DEFAULT 10,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT place_categories_account_name_key UNIQUE (account_id, name)
);

-- Unidades Físicas / Locais do Google Meu Negócio
CREATE TABLE IF NOT EXISTS place_locations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  category_id UUID REFERENCES place_categories(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  address TEXT,
  phone TEXT,
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  google_place_id TEXT, -- ID oficial do Google Maps / Google Meu Negócio
  google_maps_url TEXT, -- URL de rota direta do Google Maps
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT place_locations_latitude_check CHECK (latitude BETWEEN -90 AND 90),
  CONSTRAINT place_locations_longitude_check CHECK (longitude BETWEEN -180 AND 180)
);

-- Configurações de Google Meu Negócio da Empresa (Avaliações e Links)
CREATE TABLE IF NOT EXISTS google_business_configs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE UNIQUE,
  business_name TEXT,
  main_place_id TEXT,
  review_link TEXT, -- Ex: https://g.page/r/.../review ou search.google.com/local/writereview
  auto_review_request BOOLEAN NOT NULL DEFAULT FALSE,
  min_satisfaction_score INT NOT NULL DEFAULT 4,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Índices e RLS
CREATE INDEX IF NOT EXISTS idx_place_locations_account ON place_locations(account_id);
CREATE INDEX IF NOT EXISTS idx_place_locations_category ON place_locations(category_id);

ALTER TABLE place_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE place_locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE google_business_configs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Membros acessam categorias da conta" ON place_categories
  FOR ALL USING (account_id IN (SELECT account_id FROM account_members WHERE user_id = auth.uid()));

CREATE POLICY "Membros acessam locais da conta" ON place_locations
  FOR ALL USING (account_id IN (SELECT account_id FROM account_members WHERE user_id = auth.uid()));

CREATE POLICY "Membros acessam config google da conta" ON google_business_configs
  FOR ALL USING (account_id IN (SELECT account_id FROM account_members WHERE user_id = auth.uid()));
```

---

## 4. Algoritmo de Cálculo do Local Mais Próximo (Haversine)

Arquivo novo: `src/lib/google-business/haversine.ts`:

```typescript
/**
 * Calcula a distância em km entre dois pontos geográficos pela fórmula de Haversine.
 */
export function calculateDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371 // Raio da Terra em km
  const dLat = ((lat2 - lat1) * Math.PI) / 180
  const dLon = ((lon2 - lon1) * Math.PI) / 180
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2)
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
  return R * c
}

export function findNearestLocation<T extends { latitude: number; longitude: number }>(
  userLat: number,
  userLng: number,
  locations: T[]
): { location: T; distanceKm: number } | null {
  if (!locations || locations.length === 0) return null

  let nearest = locations[0]
  let minDistance = calculateDistanceKm(userLat, userLng, nearest.latitude, nearest.longitude)

  for (let i = 1; i < locations.length; i++) {
    const loc = locations[i]
    const dist = calculateDistanceKm(userLat, userLng, loc.latitude, loc.longitude)
    if (dist < minDistance) {
      minDistance = dist
      nearest = loc
    }
  }

  return { location: nearest, distanceKm: minDistance }
}

export function buildGoogleMapsUrl(latitude: number, longitude: number, name?: string): string {
  const query = name ? encodeURIComponent(`${name}, ${latitude},${longitude}`) : `${latitude}%2C${longitude}`
  return `https://www.google.com/maps/search/?api=1&query=${query}`
}
```

---

## 5. Endpoints de API Isolados

Novas rotas REST sob `src/app/api/google-business/`:

1. `GET /api/google-business/locations` & `POST /api/google-business/locations`:
   - Listagem com paginação e busca por nome.
   - Cadastro de filial com autocalculo de URL do Google Maps e validação de coordenadas.
2. `PUT /api/google-business/locations/[id]` & `DELETE /api/google-business/locations/[id]`:
   - Atualização e exclusão de local físico.
3. `POST /api/google-business/nearest`:
   - Endpoint utilitário para bots e integrações: recebe `{ latitude, longitude, categoryId? }` e retorna a filial mais próxima, distância calculada em km e link direto de navegação do Google Maps.
4. `GET /api/google-business/config` & `POST /api/google-business/config`:
   - Gestão das configurações do perfil Google Meu Negócio e link de avaliação.

---

## 6. Interface Administrativa (UI Modular)

Criação de aba ou submódulo dedicado em Configurações sem impactar outras telas:
- **Componente:** `src/components/settings/google-business-tab.tsx`
- **Conteúdo da Tela:**
  1. **Seção 1: Perfil da Empresa no Google:**
     - Campo para Place ID e link direto de avaliação (`https://search.google.com/local/writereview?placeid=...`).
     - Testador de link em 1 clique (abre a janela de avaliação oficial do Google em nova aba).
     - Gerador de link de WhatsApp para botão do perfil do Google Meu Negócio com mensagem predefinida.
  2. **Seção 2: Locais Físicos e Filiais (Places Near Me):**
     - Tabela com lista de filiais cadastradas (Nome, Categoria, Coordenadas, Endereço, Ação "Ver no Google Maps").
     - Modal de "Nova Unidade": campos de Nome, Latitude e Longitude (com suporte a colar direto o `lat, lng` copiado com botão direito no Google Maps).
     - Botão de pré-visualização direta no Google Maps.

---

## 7. Integração no Atendimento do WhatsApp e Funis

1. **Ação no Chat / SDR Bot:**
   - Quando o contato enviar a localização pelo WhatsApp (mensagem do tipo `location`), o sistema identifica as coordenadas e sugere a filial mais próxima.
2. **Pós-Atendimento Automatizado (Avaliação no Google):**
   - Ao finalizar uma conversa ou mover um deal para etapa "Fechado Ganho" no Kanban, se `auto_review_request = true`, o sistema pode despachar o template utilitário amigável convidando o cliente a avaliar o atendimento com 5 estrelas no Google Meu Negócio.

---

## 8. Fases de Execução & Testes

| Fase | Descrição | Arquivos Afetados | Verificação |
| :--- | :--- | :--- | :--- |
| **Fase 1** | Migração SQL das novas tabelas isoladas | `supabase/migrations/085_google_business_locations.sql` | `npx supabase db lint` ou teste de schema |
| **Fase 2** | Utilitário Haversine e cálculo geográfico | `src/lib/google-business/haversine.ts`, testes vitest | Testes unitários com cálculos de distância reais |
| **Fase 3** | Rotas de API dedicadas | `src/app/api/google-business/` | Testes de endpoints com autenticação de sessão |
| **Fase 4** | Componentes de Interface | `src/components/settings/google-business-tab.tsx` | Renderização visual, criação e edição de locais |
| **Fase 5** | Testes de regressão gerais | Todo o projeto | `npm run typecheck` (0 erros) e `npm test` (1670+ testes verdes) |
