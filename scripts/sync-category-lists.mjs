// Синхронизирует раздел "Инструменты этого класса в базе" в vault/01_Categories
// со списком карточек, у которых category = данная категория (primary).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CAT_DIR = path.join(ROOT, 'vault', '01_Categories');
const TOOL_DIR = path.join(ROOT, 'vault', '02_Tools');
const HEADING = '## Инструменты этого класса в базе';

const byCategory = {};
for (const f of fs.readdirSync(TOOL_DIR).filter((x) => x.endsWith('.md'))) {
  const raw = fs.readFileSync(path.join(TOOL_DIR, f), 'utf8');
  const id = (raw.match(/^id:\s*(\S+)/m) || [])[1] || '';
  const cat = (raw.match(/^category:\s*"\[\[([^\]]+)\]\]"/m) || [])[1];
  if (!cat) continue;
  (byCategory[cat] ||= []).push({ id, slug: f.replace(/\.md$/, '') });
}

for (const f of fs.readdirSync(CAT_DIR).filter((x) => x.endsWith('.md'))) {
  const slug = f.replace(/\.md$/, '');
  const p = path.join(CAT_DIR, f);
  let raw = fs.readFileSync(p, 'utf8');
  const eol = raw.includes('\r\n') ? '\r\n' : '\n';
  const list = (byCategory[slug] || [])
    .sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }))
    .map((t) => `* [[${t.slug}]]`)
    .join(eol);
  const block = `${HEADING}${eol}${list}${eol}`;
  const re = new RegExp(`${HEADING}[\\s\\S]*?(?=\\r?\\n---\\r?\\n|$)`);
  if (re.test(raw)) {
    raw = raw.replace(re, block.trimEnd());
  } else {
    raw = raw.trimEnd() + eol + eol + block.trimEnd();
  }
  if (!/Назад:\s*\[\[00_MOC_Навигатор\]\]/.test(raw)) {
    raw = raw.trimEnd() + eol + eol + '---' + eol + 'Назад: [[00_MOC_Навигатор]]' + eol;
  }
  fs.writeFileSync(p, raw, 'utf8');
  console.log(`${slug}: ${(byCategory[slug] || []).length} tools`);
}
