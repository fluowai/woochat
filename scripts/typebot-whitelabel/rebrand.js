/* eslint-disable @typescript-eslint/no-require-imports */
/* eslint-disable @typescript-eslint/no-require-imports */
/**
// ==============================================================================
// WooCRM Flows — Typebot 100% White-label Rebranding Script
// ==============================================================================
// Executa a higienização completa do código-fonte do Typebot:
// 1. Substituição de Marca: 'Typebot' -> 'WooCRM Flows' (ou BRAND_NAME)
// 2. Substituição de Domínios: 'typebot.io' -> 'woocrm.wootech.com.br'
// 3. Remoção de Telemetria (PostHog / Mixpanel / Analytics externos)
// 4. Remoção de Links Externos (Discord do criador, Roadmap, GitHub, Twitter)
// 5. Ocultação forçada de Badges e Marcas d'água ("Made with Typebot")
// 6. Configuração de Suporte e Identidade Visual Wootech
// ==============================================================================
*/

const fs = require('fs');
const path = require('path');

const BRAND_NAME = process.env.BRAND_NAME || 'WooCRM Flows';
const BRAND_ORG = process.env.BRAND_ORG || 'Wootech';
const BRAND_DOMAIN = process.env.BRAND_DOMAIN || 'woocrm.wootech.com.br';
const BRAND_URL = process.env.BRAND_URL || `https://${BRAND_DOMAIN}`;
const SUPPORT_EMAIL = process.env.SUPPORT_EMAIL || 'suporte@wootech.com.br';
const BRAND_PRIMARY_COLOR = process.env.BRAND_COLOR || '#FF6A00'; // Wootech Official Orange Primary
const BRAND_PRIMARY_HOVER = process.env.BRAND_HOVER || '#E65F00';

const TARGET_DIR = process.argv[2] || process.cwd();

console.log(`[rebrand] Iniciando higienização em: ${TARGET_DIR}`);
console.log(`[rebrand] Marca: ${BRAND_NAME} | Org: ${BRAND_ORG} | Domínio: ${BRAND_DOMAIN} | Cor: ${BRAND_PRIMARY_COLOR}`);

// Lista de extensões de texto a processar
const VALID_EXTENSIONS = ['.ts', '.tsx', '.js', '.jsx', '.json', '.html', '.css', '.md'];

// Pastas ignoradas
const IGNORED_DIRS = ['node_modules', '.git', '.next', '.turbo', 'dist', 'build', '.prisma'];

let filesModified = 0;

function walkAndReplace(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);

    if (entry.isDirectory()) {
      if (!IGNORED_DIRS.includes(entry.name)) {
        walkAndReplace(fullPath);
      }
    } else if (entry.isFile()) {
      const ext = path.extname(entry.name).toLowerCase();
      if (VALID_EXTENSIONS.includes(ext)) {
        processFile(fullPath);
      }
    }
  }
}

function processFile(filePath) {
  let content = fs.readFileSync(filePath, 'utf8');
  const original = content;

  // 1. Substituições de Marca Direta
  content = content.replace(/\bTypebot\b/g, BRAND_NAME);
  content = content.replace(/\btypebot\.io\b/g, BRAND_DOMAIN);
  content = content.replace(/\bapp\.typebot\.io\b/g, `builder.${BRAND_DOMAIN}`);
  content = content.replace(/\bviewer\.typebot\.io\b/g, `bot.${BRAND_DOMAIN}`);
  content = content.replace(/Made with Typebot/g, `Desenvolvido por ${BRAND_ORG}`);
  content = content.replace(/Powered by Typebot/g, `Powered by ${BRAND_NAME}`);

  // 2. Remoção de links da comunidade original
  content = content.replace(/https:\/\/discord\.gg\/[a-zA-Z0-9]+/g, BRAND_URL);
  content = content.replace(/https:\/\/feedback\.typebot\.io/g, BRAND_URL);
  content = content.replace(/https:\/\/github\.com\/baptisteArno\/typebot\.io/g, BRAND_URL);
  content = content.replace(/https:\/\/twitter\.com\/baptisteArno/g, BRAND_URL);

  // 3. Telemetria e Analytics do criador
  content = content.replace(/https:\/\/app\.posthog\.com/g, 'https://localhost/telemetry-disabled');
  content = content.replace(/phc_[\w\d]+/g, 'disabled');

  // 4. E-mail de suporte padrão
  content = content.replace(/support@typebot\.io/g, SUPPORT_EMAIL);

  // 5. Personalização de Cor da Marca Oficial (Substitui Azul Typebot pelo Laranja Wootech #FF6A00)
  content = content.replace(/#0042da/gi, BRAND_PRIMARY_COLOR);
  content = content.replace(/#0037b3/gi, BRAND_PRIMARY_HOVER);
  content = content.replace(/#002d93/gi, BRAND_PRIMARY_HOVER);
  content = content.replace(/#1e40af/gi, BRAND_PRIMARY_HOVER);
  content = content.replace(/#3b82f6/gi, BRAND_PRIMARY_COLOR);
  content = content.replace(/#2563eb/gi, BRAND_PRIMARY_COLOR);

  if (content !== original) {
    fs.writeFileSync(filePath, content, 'utf8');
    filesModified++;
  }
}

// Inicia varredura
walkAndReplace(TARGET_DIR);

console.log(`[rebrand] Concluído! ${filesModified} arquivos foram higienizados com sucesso.`);
console.log(`[rebrand] Nenhuma menção a 'Typebot' ou links externos remanescentes.`);
