import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const VAULT = path.join(ROOT, 'vault');
const WEB_DATA_DIR = path.join(ROOT, 'web', 'public', 'data');
const PROJECTS_DIR = path.join(ROOT, 'projects');

function stripQuotes(s) {
  const t = s.trim();
  if ((t.startsWith('"') && t.endsWith('"')) || (t.startsWith("'") && t.endsWith("'"))) {
    return t.slice(1, -1);
  }
  return t;
}

function parseFrontmatter(content) {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) return { meta: {}, body: content };
  const rawYaml = match[1];
  const body = match[2];
  const meta = {};
  let currentListKey = null;
  for (const line of rawYaml.split(/\r?\n/)) {
    const listItem = line.match(/^\s+-\s+(.*)$/);
    if (listItem && currentListKey) {
      meta[currentListKey].push(stripQuotes(listItem[1]));
      continue;
    }
    const m = line.match(/^([a-zA-Z0-9_]+):\s*(.*)$/);
    if (!m) {
      currentListKey = null;
      continue;
    }
    const key = m[1];
    let val = m[2].trim();
    if (!val) {
      meta[key] = [];
      currentListKey = key;
      continue;
    }
    currentListKey = null;
    if (!val.startsWith('"') && !val.startsWith("'") && !val.startsWith('[')) {
      val = val.replace(/\s+#.*$/, '').trim();
    }
    if (val.startsWith('[') && val.endsWith(']')) {
      try {
        meta[key] = JSON.parse(val);
      } catch {
        meta[key] = val
          .slice(1, -1)
          .split(',')
          .map((s) => stripQuotes(s))
          .filter(Boolean);
      }
    } else {
      meta[key] = stripQuotes(val);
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

function readProjects() {
  if (!fs.existsSync(PROJECTS_DIR)) return [];
  return fs
    .readdirSync(PROJECTS_DIR)
    .filter((f) => f.endsWith('.md') && !f.startsWith('_') && f.toLowerCase() !== 'readme.md')
    .sort((a, b) => a.localeCompare(b, 'ru'))
    .map((file) => {
      const slug = file.replace(/\.md$/, '');
      const raw = fs.readFileSync(path.join(PROJECTS_DIR, file), 'utf8');
      const { meta, body } = parseFrontmatter(raw);
      const title = meta.title || extractTitle(body, slug);
      const sections = extractSections(body);
      const links = extractWikiLinks(raw);
      const toolsUsed = Array.isArray(meta.tools_used)
        ? meta.tools_used.map((t) => cleanWikiText(t)).filter(Boolean)
        : [];
      return {
        kind: 'project',
        id: meta.id || slug,
        slug,
        file: `projects/${file}`,
        title,
        date: meta.date || '',
        status: meta.status || 'draft',
        toolsUsed,
        tags: Array.isArray(meta.tags) ? meta.tags : [],
        sections,
        links,
        body: body.trim(),
      };
    });
}

const projects = readProjects();

const allDocs = [...systemNotes, ...categories, ...tools, ...tasks];
const knownSlugs = new Set(allDocs.map((d) => d.slug));

// Validate wiki-links and required tool metadata
const warnings = [];
for (const doc of [...allDocs, ...projects]) {
  for (const link of doc.links) {
    if (!knownSlugs.has(link)) {
      warnings.push(`Broken link [[${link}]] in ${doc.file}`);
    }
  }
}

const seenIds = new Map();
const allowedRf = new Set(['Без VPN', 'Нужен VPN', 'Локально / Open-Source', 'Зависит от региона / API']);
for (const tool of tools) {
  const tid = tool.meta.id;
  if (tid) {
    if (seenIds.has(tid)) warnings.push(`Duplicate id ${tid} in ${tool.file} and ${seenIds.get(tid)}`);
    seenIds.set(tid, tool.file);
  }
  if (tool.meta.rf_access && !allowedRf.has(tool.meta.rf_access)) {
    warnings.push(`Unknown rf_access "${tool.meta.rf_access}" in ${tool.file}`);
  }
  const taskSlugs = new Set(tasks.map((t) => t.slug));
  for (const ts of Array.isArray(tool.meta.tasks) ? tool.meta.tasks : []) {
    if (!taskSlugs.has(ts)) warnings.push(`Unknown task "${ts}" in ${tool.file}`);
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

// Убираем навигационный хвост и понижаем заголовки, чтобы не ломать иерархию RAG-файла
function demote(text) {
  return String(text || '')
    .replace(/\r?\n---\r?\nНазад:[\s\S]*$/m, '')
    .replace(/^(#{1,5})\s/gm, '#$1 ')
    .replace(/^#{7,}\s/gm, '###### ');
}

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
  ...categories.flatMap((c) => [`## ${c.slug}`, '', demote(c.body), '', '---', '']),
  '# 2. Типовые задачи',
  '',
  ...tasks.flatMap((t) => [`## ${t.slug}`, '', demote(t.body), '', '---', '']),
  '# 3. Проверенные кейсы и пайплайны (projects/)',
  '',
  ...projects.flatMap((p) => [`## [${p.id}] ${p.title}`, `- **Статус:** ${p.status} | **Инструменты:** ${p.toolsUsed.join(', ')}`, '', demote(p.body), '', '---', '']),
  '# 4. Карточки ИИ-инструментов',
  '',
  ...tools
    .slice()
    .sort((a, b) => String(a.meta.id || '').localeCompare(String(b.meta.id || ''), 'en', { numeric: true }))
    .flatMap((t) => [
      `## [${t.meta.id || 'TOOL'}] ${t.slug}`,
      `- **Тип:** ${t.meta.tool_type || ''}`,
      `- **Проф. области:** ${(t.meta.domains || []).join(', ')}`,
      `- **Доступ из РФ:** ${t.meta.rf_access || ''}`,
      `- **Тарифы:** ${t.meta.pricing || ''}`,
      '',
      demote(t.body),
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
    catId: cat.meta.id || '',
    level: cat.meta.level || '',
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
  .sort((a, b) => String(a.meta.id || '').localeCompare(String(b.meta.id || ''), 'en', { numeric: true }))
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
        projects: projects.length,
      },
      facets,
      nodes: nodes.map((n) => (Object.keys(n.sections || {}).length ? { ...n, body: undefined } : n)),
      edges,
      tools: toolItems,
      projects: projects.map((p) => ({
        id: p.id,
        slug: p.slug,
        kind: 'project',
        title: p.title,
        label: p.title,
        date: p.date,
        status: p.status,
        toolsUsed: p.toolsUsed,
        tags: p.tags,
        sections: p.sections,
        body: p.body,
      })),
    },
    null,
    2
  ),
  'utf8'
);

console.log(`Built AI_Encyclopedia_Full_RAG.md and web/public/data/kb.json (${categories.length} categories, ${tasks.length} tasks, ${tools.length} tools, ${projects.length} projects, ${edges.length} edges).`);
if (warnings.length > 0) {
  console.warn('Validation warnings:\n - ' + warnings.join('\n - '));
  process.exitCode = 1;
}
