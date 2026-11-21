import fs from 'node:fs';
import path from 'node:path';
import XLSX from 'xlsx';

const outputDir = path.resolve('outputs/prospecting-validation-2026-11-21');
fs.mkdirSync(outputDir, { recursive: true });

const rows = [
  ['Empresa', 'Categoria', 'Endereço', 'Cidade', 'UF', 'Telefone / WhatsApp', 'Fonte pública', 'URL da fonte', 'Status de validação', 'Observação'],
  ['Pizzaria Hipopótamus', 'Pizzaria', 'Avenida Presidente Kennedy, 1281 - CEP 88102-401', 'São José', 'SC', '(48) 3247-1288 / WhatsApp (48) 99634-9896', 'Site oficial', 'https://www.pizzariahipopotamus.com.br/contato', 'Encontrada em fonte pública', 'Telefone, WhatsApp, e-mail e endereço publicados no site oficial.'],
  ['Parma Pizza Kobrasol', 'Pizzaria', 'Rua Maria Manchen de Souza, 454 - Kobrasol - CEP 88102-500', 'São José', 'SC', '(48) 3241-7661', 'SaborCidade / Acharei', 'https://saborcidade.com/sao-jose/pizzarias', 'Encontrada em duas fontes públicas', 'Endereço e telefone coincidem entre os diretórios consultados.'],
  ['Restaurante e Pizzaria Cheiro Verde', 'Restaurante e pizzaria', 'Avenida Lédio João Martins, 956', 'São José', 'SC', '(48) 3035-5909', 'SaborCidade', 'https://saborcidade.com/sao-jose/pizzarias', 'Encontrada em fonte pública', 'Conferir situação atual e canal de atendimento antes da abordagem.'],
  ['Pizzaria Juca Pato', 'Pizzaria', 'Rua Delamar José da Silva, 269 - Kobrasol - CEP 88102-100', 'São José', 'SC', '(48) 3259-3707', 'SaborCidade / LocalBrazil', 'https://saborcidade.com/sao-jose/pizzarias', 'Encontrada em fonte pública', 'O diretório confirma nome, categoria e endereço; telefone requer confirmação operacional.'],
  ['Pizzaria O Pizzaiolo Pizza Delivery', 'Pizzaria delivery', 'Rua São Pedro, 1265 - Areias - CEP 88113-250', 'São José', 'SC', '(48) 3346-0100', 'Acharei / SaborCidade', 'https://www.acharei.com.br/sc/sao_jose/empresas/bares_e_restaurantes/pizzarias', 'Encontrada em fonte pública', 'Há divergência de telefone entre diretórios; confirmar no Google Maps antes de usar.'],
];

const ws = XLSX.utils.aoa_to_sheet([
  ['Validação de prospecção — Pizzarias em São José (SC)'],
  ['Pesquisa pública realizada em 21/11/2026. Confirmar presença, telefone, CNPJ e consentimento antes de importar para o CRM.'],
  [],
  ...rows,
  [],
  ['Fontes consultadas', 'Observação'],
  ['SaborCidade', 'Lista pública de pizzarias em São José–SC, consultada em 21/11/2026.'],
  ['Acharei', 'Diretório público com páginas de empresas e telefones.'],
  ['Site oficial Hipopótamus', 'Página de contato oficial da empresa.'],
  ['Limitação', 'Dados públicos podem estar desatualizados e não substituem validação cadastral.'],
]);

ws['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 9 } }, { s: { r: 1, c: 0 }, e: { r: 1, c: 9 } }];
ws['!autofilter'] = { ref: 'A4:J9' };
ws['!freeze'] = { xSplit: 0, ySplit: 4 };
ws['!cols'] = [30, 21, 38, 14, 8, 27, 22, 48, 28, 50].map((wch) => ({ wch }));
ws['!rows'] = [{ hpt: 24 }, { hpt: 36 }, {}, { hpt: 30 }, ...Array.from({ length: 6 }, () => ({ hpt: 52 }))];

const headerStyle = { fill: { fgColor: { rgb: '0F766E' } }, font: { bold: true, color: { rgb: 'FFFFFF' } }, alignment: { wrapText: true, vertical: 'center' } };
const titleStyle = { fill: { fgColor: { rgb: '1F4E78' } }, font: { bold: true, color: { rgb: 'FFFFFF' }, sz: 14 }, alignment: { horizontal: 'center', vertical: 'center' } };
const noteStyle = { fill: { fgColor: { rgb: 'D9EAF7' } }, alignment: { wrapText: true, vertical: 'center' }, font: { italic: true, color: { rgb: '1F2937' } } };
ws.A1.s = titleStyle;
ws.A2.s = noteStyle;
for (let c = 0; c < 10; c++) ws[XLSX.utils.encode_cell({ r: 3, c })].s = headerStyle;

const wb = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(wb, ws, 'Pizzarias São José SC');
const output = path.join(outputDir, 'pizzarias-sao-jose-sc-validacao.xlsx');
XLSX.writeFile(wb, output);
console.log(output);
