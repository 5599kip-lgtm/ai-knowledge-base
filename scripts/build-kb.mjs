import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const VAULT = path.join(ROOT, 'vault');
const WEB_DATA_DIR = path.join(ROOT, 'web', 'src', 'data');

function parseFrontmatter(content) {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) return { meta: {}, body: content };
  const rawYaml = match[1];
  const body = match[2];
  const meta = {};
  for (const line of rawYaml.split(/\r?\n/)) {
    const m = line.match(/^([a-zA-Z0-9_]+):\s*(.*)$/);
    if (!m) continue;
    const key = m[1];
    let val = m[2].trim();
    if (val.startsWith('[') && val.endsWith(']')) {
      try {
        meta[key] = JSON.parse(val);
      } catch {
        meta[key] = val
          .slice(1, -1)
          .split(',')
          .map((s) => s.trim().replace(/^["']|["']$/g, ''))
          .filter(Boolean);
      }
    } else if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      meta[key] = val.slice(1, -1);
    } else {
      meta[key] = val;
    }
  }
  return { meta, body };
}

function extractTitle(body, fallback) {
  const m = body.match(/^#\s+(.+)$/m);
  return m ? m[1].trim() : fallback;
}

function extractSections(body) {
  const sections = {};
  const parts = body.split(/\r?\n##\s+/);
  for (let i = 1; i < parts.length; i++) {
    const idx = parts[i].search(/\r?\n/);
    if (idx === -1) continue;
    const heading = parts[i].slice(0, idx).trim();
    const text = parts[i].slice(idx + 1).replace(/\r?\n---\r?\nНазад:[\s\S]*$/m, '').trim();
    sections[heading] = text;
  }
  return sections;
}

function extractWikiLinks(text) {
  const links = new Set();
  for (const m of text.matchAll(/\[\[([^\]|#]+)(?:\|[^\]]+)?\]\]/g)) {
    links.add(m[1].trim());
  }
  return [...links];
}

function cleanWikiText(val) {
  return String(val || '').replace(/\[\[([^\]]+)\]\]/g, '$1').trim();
}

function readFolder(subDir, kind) {
  const dir = path.join(VAULT, subDir);
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.md'))
    .sort((a, b) => a.localeCompare(b, 'ru'))
    .map((file) => {
      const slug = file.replace(/\.md$/, '');
      const raw = fs.readFileSync(path.join(dir, file), 'utf8');
      const { meta, body } = parseFrontmatter(raw);
      const title = extractTitle(body, slug);
      const sections = extractSections(body);
      const links = extractWikiLinks(raw);
      return {
        kind,
        slug,
        file: `${subDir}/${file}`,
        title,
        meta,
        sections,
        links,
        body: body.trim(),
        raw: raw.trim(),
      };
    });
}

const systemNotes = readFolder('00_System', 'system');
const categories = readFolder('01_Categories', 'category');
const tools = readFolder('02_Tools', 'tool');
const tasks = readFolder('03_Tasks', 'task');

const allDocs = [...systemNotes, ...categories, ...tools, ...tasks];
const knownSlugs = new Set(allDocs.map((d) => d.slug));

// Validate wiki-links and required tool metadata
const warnings = [];
for (const doc of allDocs) {
  for (const link of doc.links) {
    if (!knownSlugs.has(link)) {
      warnings.push(`Broken link [[${link}]] in ${doc.file}`);
    }
  }
}

const requiredToolFields = ['id', 'category', 'tool_type', 'domains', 'tasks', 'pricing', 'rf_access', 'updated'];
for (const tool of tools) {
  for (const field of requiredToolFields) {
    if (!tool.meta[field] || (Array.isArray(tool.meta[field]) && tool.meta[field].length === 0)) {
      warnings.push(`Missing/empty field "${field}" in ${tool.file}`);
    }
  }
}

// Build AI_Encyclopedia_Full_RAG.md
const indexPath = path.join(ROOT, 'INDEX.md');
const indexContent = fs.existsSync(indexPath) ? fs.readFileSync(indexPath, 'utf8').trim() : '';

const ragParts = [
  '# AI Encyclopedia — Full RAG Context',
  '',
  `> Сгенерировано автоматически: ${new Date().toISOString().slice(0, 10)} | Категорий: ${categories.length} | Инструментов: ${tools.length} | Задач: ${tasks.length}`,
  '',
  '---',
  '',
  indexContent,
  '',
  '---',
  '',
  '# 1. Категории инструментов',
  '',
  ...categories.flatMap((c) => [`## ${c.slug}`, '', c.body, '', '---', '']),
  '# 2. Типовые задачи',
  '',
  ...tasks.flatMap((t) => [`## ${t.slug}`, '', t.body, '', '---', '']),
  '# 3. Карточки ИИ-инструментов',
  '',
  ...tools
    .slice()
    .sort((a, b) => String(a.meta.id || '').localeCompare(String(b.meta.id || '')))
    .flatMap((t) => [
      `## [${t.meta.id || 'TOOL'}] ${t.slug}`,
      `- **Тип:** ${t.meta.tool_type || ''}`,
      `- **Проф. области:** ${(t.meta.domains || []).join(', ')}`,
      `- **Доступ из РФ:** ${t.meta.rf_access || ''}`,
      `- **Тарифы:** ${t.meta.pricing || ''}`,
      '',
      t.body,
      '',
      '---',
      '',
    ]),
];

fs.writeFileSync(path.join(ROOT, 'AI_Encyclopedia_Full_RAG.md'), ragParts.join('\n'), 'utf8');

// Build web/src/data/kb.json
const nodes = [];
const edges = [];
const edgeSet = new Set();

function addEdge(source, target, kind) {
  const key = `${source}->${target}:${kind}`;
  if (!edgeSet.has(key)) {
    edgeSet.add(key);
    edges.push({ source, target, kind });
  }
}

for (const cat of categories) {
  nodes.push({
    id: `cat:${cat.slug}`,
    slug: cat.slug,
    label: cat.slug,
    kind: 'category',
    title: cat.title,
    body: cat.body,
    sections: cat.sections,
  });
}

for (const task of tasks) {
  nodes.push({
    id: `task:${task.slug}`,
    slug: task.slug,
    label: task.slug,
    kind: 'task',
    title: task.title,
    body: task.body,
    sections: task.sections,
  });
}

const toolItems = tools
  .slice()
  .sort((a, b) => String(a.meta.id || '').localeCompare(String(b.meta.id || '')))
  .map((t) => {
    const primaryCat = cleanWikiText(t.meta.category);
    const secondaryCat = cleanWikiText(t.meta.secondary_category);
    const toolTasks = Array.isArray(t.meta.tasks) ? t.meta.tasks : [];
    const domains = Array.isArray(t.meta.domains) ? t.meta.domains : [];
    const toolId = `tool:${t.slug}`;

    nodes.push({
      id: toolId,
      toolId: t.meta.id || '',
      slug: t.slug,
      label: t.slug,
      kind: 'tool',
      title: t.title,
      category: primaryCat,
      secondaryCategory: secondaryCat,
      toolType: t.meta.tool_type || '',
      domains,
      tasks: toolTasks,
      pricing: t.meta.pricing || '',
      rfAccess: t.meta.rf_access || '',
      updated: t.meta.updated || '',
      sections: t.sections,
      body: t.body,
    });

    if (primaryCat && knownSlugs.has(primaryCat)) {
      addEdge(toolId, `cat:${primaryCat}`, 'primary_category');
    }
    if (secondaryCat && knownSlugs.has(secondaryCat)) {
      addEdge(toolId, `cat:${secondaryCat}`, 'secondary_category');
    }
    for (const taskSlug of toolTasks) {
      if (knownSlugs.has(taskSlug)) {
        addEdge(toolId, `task:${taskSlug}`, 'solves_task');
      }
    }

    return {
      id: t.meta.id || '',
      slug: t.slug,
      title: t.title,
      category: primaryCat,
      secondaryCategory: secondaryCat,
      toolType: t.meta.tool_type || '',
      domains,
      tasks: toolTasks,
      pricing: t.meta.pricing || '',
      rfAccess: t.meta.rf_access || '',
      updated: t.meta.updated || '',
      sections: t.sections,
    };
  });

const facets = {
  domains: [...new Set(toolItems.flatMap((t) => t.domains))].sort((a, b) => a.localeCompare(b, 'ru')),
  tasks: tasks.map((t) => t.slug),
  toolTypes: [...new Set(toolItems.map((t) => t.toolType).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ru')),
  categories: categories.map((c) => c.slug),
  rfAccess: [...new Set(toolItems.map((t) => t.rfAccess).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ru')),
};

fs.mkdirSync(WEB_DATA_DIR, { recursive: true });
fs.writeFileSync(
  path.join(WEB_DATA_DIR, 'kb.json'),
  JSON.stringify(
    {
      generatedAt: new Date().toISOString(),
      stats: {
        categories: categories.length,
        tasks: tasks.length,
        tools: toolItems.length,
        edges: edges.length,
      },
      facets,
      nodes,
      edges,
      tools: toolItems,
      categories: categories.map((c) => ({ slug: c.slug, title: c.title, body: c.body, sections: c.sections })),
      tasks: tasks.map((t) => ({ slug: t.slug, title: t.title, body: t.body, sections: t.sections })),
    },
    null,
    2
  ),
  'utf8'
);

console.log(`Built AI_Encyclopedia_Full_RAG.md and web/src/data/kb.json (${categories.length} categories, ${tasks.length} tasks, ${tools.length} tools, ${edges.length} edges).`);
if (warnings.length > 0) {
  console.warn('Validation warnings:\n - ' + warnings.join('\n - '));
  process.exitCode = 1;
}
