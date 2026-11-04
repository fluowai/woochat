// One-off: add the n8n webhook-header validation messages to every
// locale. Run with `node scripts/add-n8n-header-messages.mjs`.
import fs from 'node:fs';

const MESSAGES = {
  en: {
    headerNameInvalid: 'The header name is not a valid HTTP header name',
    headerNameRequired:
      'The header name is required when a header value is set',
    headerValueInvalid:
      'The header value contains characters that are not allowed',
    headerValueRequired:
      'The header value is required when the header has a name',
    headerValueStored: 'stored value — type a new one to replace it',
  },
  pt: {
    headerNameInvalid:
      'O nome do cabeçalho não é um nome de cabeçalho HTTP válido',
    headerNameRequired:
      'O nome do cabeçalho é obrigatório quando há um valor definido',
    headerValueInvalid:
      'O valor do cabeçalho contém caracteres que não são permitidos',
    headerValueRequired:
      'O valor do cabeçalho é obrigatório quando o cabeçalho tem nome',
    headerValueStored: 'valor guardado — escreva um novo para o substituir',
  },
  es: {
    headerNameInvalid:
      'El nombre de la cabecera no es un nombre de cabecera HTTP válido',
    headerNameRequired:
      'El nombre de la cabecera es obligatorio cuando hay un valor definido',
    headerValueInvalid:
      'El valor de la cabecera contiene caracteres que no están permitidos',
    headerValueRequired:
      'El valor de la cabecera es obligatorio cuando la cabecera tiene nombre',
    headerValueStored: 'valor guardado — escribe uno nuevo para sustituirlo',
  },
  ko: {
    headerNameInvalid: '헤더 이름이 유효한 HTTP 헤더 이름이 아닙니다',
    headerNameRequired: '헤더 값이 설정되면 헤더 이름이 필수입니다',
    headerValueInvalid: '헤더 값에 허용되지 않는 문자가 포함되어 있습니다',
    headerValueRequired: '헤더에 이름이 있으면 헤더 값이 필수입니다',
    headerValueStored: '저장된 값 — 새 값을 입력하면 교체됩니다',
  },
};

for (const [locale, strings] of Object.entries(MESSAGES)) {
  const file = `messages/${locale}.json`;
  const json = JSON.parse(fs.readFileSync(file, 'utf8'));

  json.Api.n8n.headerNameInvalid = strings.headerNameInvalid;
  json.Api.n8n.headerNameRequired = strings.headerNameRequired;
  json.Api.n8n.headerValueInvalid = strings.headerValueInvalid;
  json.Api.n8n.headerValueRequired = strings.headerValueRequired;
  json.Settings.n8n.headerValueStored = strings.headerValueStored;

  fs.writeFileSync(file, `${JSON.stringify(json, null, 2)}\n`, 'utf8');
  console.log(`updated ${file}`);
}
