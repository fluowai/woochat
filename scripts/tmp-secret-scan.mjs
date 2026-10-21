// Temporary: scan the staged files for credential-looking strings
// before the first public push.
import { execSync } from 'node:child_process';
import fs from 'node:fs';

const files = execSync('git ls-files', { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  .split('\n')
  .filter(Boolean);

const patterns = [
  ['supabase/jwt', /eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}/g],
  ['supabase-key', /sb_(?:secret|publishable)_[A-Za-z0-9_-]{20,}/g],
  ['resend', /re_[A-Za-z0-9]{16,}/g],
  ['openai', /sk-[A-Za-z0-9]{24,}/g],
  ['aws', /AKIA[0-9A-Z]{16}/g],
  ['github-token', /gh[pousr]_[A-Za-z0-9]{30,}/g],
  ['google', /AIza[0-9A-Za-z_-]{30,}/g],
  ['private-key', /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/g],
  ['url-with-password', /postgres(?:ql)?:\/\/[^\s:/@]+:[^\s:/@]{6,}@/g],
  ['bearer', /Bearer\s+[A-Za-z0-9._-]{30,}/g],
  ['meta-token', /\bEAA[A-Za-z0-9]{40,}\b/g],
  ['ngrok', /ngrok[a-z0-9-]*\.(?:io|app|dev)[^\s"']*/g],
];

let hits = 0;
for (const file of files) {
  let text;
  try {
    const stat = fs.statSync(file);
    if (!stat.isFile() || stat.size > 3 * 1024 * 1024) continue;
    text = fs.readFileSync(file, 'utf8');
  } catch {
    continue;
  }
  for (const [label, re] of patterns) {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(text)) !== null) {
      hits++;
      const line = text.slice(0, m.index).split('\n').length;
      console.log(
        `[${label}] ${file}:${line}  ${m[0].slice(0, 24)}… (len ${m[0].length})`
      );
    }
  }
}
console.log(`\nscanned ${files.length} files — ${hits} candidate(s)`);
