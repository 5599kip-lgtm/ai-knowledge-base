import React, { useEffect, useMemo, useState } from 'react';
import { Network, LayoutGrid, Search, Sun, Moon, GitFork, X } from 'lucide-react';
import kb from './data/kb.json';
import GraphView from './components/GraphView.jsx';
import DetailPanel from './components/DetailPanel.jsx';

export default function App() {
  const [theme, setTheme] = useState('light');
  const [view, setView] = useState('graph');
  const [layoutMode, setLayoutMode] = useState('grouped'); // 'free' | 'grouped'
  const [groupBy, setGroupBy] = useState('category'); // 'category' | 'task' | 'domain'
  const [focusNodeId, setFocusNodeId] = useState(null);

  const [query, setQuery] = useState('');
  const [domain, setDomain] = useState('');
  const [task, setTask] = useState('');
  const [toolType, setToolType] = useState('');
  const [rfAccess, setRfAccess] = useState('');
  const [selectedNode, setSelectedNode] = useState(null);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  const filteredTools = useMemo(() => {
    const q = query.trim().toLowerCase();
    return kb.tools.filter((t) => {
      if (domain && !t.domains.includes(domain)) return false;
      if (task && !t.tasks.includes(task)) return false;
      if (toolType && t.toolType !== toolType) return false;
      if (rfAccess && t.rfAccess !== rfAccess) return false;
      if (q) {
        const hay = [
          t.id,
          t.slug,
          t.toolType,
          t.pricing,
          t.rfAccess,
          ...(t.domains || []),
          ...(t.tasks || []),
          ...Object.values(t.sections || {}),
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [query, domain, task, toolType, rfAccess]);

  const { graphNodes, graphEdges } = useMemo(() => {
    const toolNodeIds = new Set(filteredTools.map((t) => `tool:${t.slug}`));

    // Include domain nodes when grouping by domain
    const extraDomainNodes =
      layoutMode === 'grouped' && groupBy === 'domain'
        ? kb.facets.domains.map((d) => ({
            id: `domain:${d}`,
            slug: d,
            label: d,
            kind: 'domain',
            title: d,
            body: `Инструменты в профессиональной области «${d}».`,
            sections: {},
          }))
        : [];

    const extraDomainEdges =
      layoutMode === 'grouped' && groupBy === 'domain'
        ? filteredTools.flatMap((t) =>
            t.domains.map((d) => ({
              source: `tool:${t.slug}`,
              target: `domain:${d}`,
              kind: 'in_domain',
            }))
          )
        : [];

    const allEdges = [
      ...kb.edges.filter((e) => toolNodeIds.has(e.source)),
      ...extraDomainEdges,
    ];

    const allNodes = [...kb.nodes, ...extraDomainNodes];

    // If focused on a single node, keep only that node and its direct neighbors
    if (focusNodeId) {
      const directEdges = allEdges.filter(
        (e) => e.source === focusNodeId || e.target === focusNodeId
      );
      const keep = new Set([focusNodeId]);
      for (const e of directEdges) {
        keep.add(e.source);
        keep.add(e.target);
      }
      return {
        graphNodes: allNodes.filter((n) => keep.has(n.id)),
        graphEdges: directEdges,
      };
    }

    const keepIds = new Set(toolNodeIds);
    for (const e of allEdges) {
      keepIds.add(e.target);
    }
    return {
      graphNodes: allNodes.filter((n) => keepIds.has(n.id)),
      graphEdges: allEdges,
    };
  }, [filteredTools, layoutMode, groupBy, focusNodeId]);

  const hasFilters = Boolean(query || domain || task || toolType || rfAccess);

  const resetFilters = () => {
    setQuery('');
    setDomain('');
    setTask('');
    setToolType('');
    setRfAccess('');
  };

  const handleJump = (slug) => {
    const found = kb.nodes.find((n) => n.slug === slug || n.label === slug);
    if (found) setSelectedNode(found);
  };

  const focusedLabel = useMemo(() => {
    if (!focusNodeId) return '';
    const n = kb.nodes.find((x) => x.id === focusNodeId);
    return n ? n.label : focusNodeId;
  }, [focusNodeId]);

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <h1>🧭 База знаний ИИ-инструментов</h1>
          <p>
            Показано {filteredTools.length} из {kb.stats.tools} инструментов · {kb.stats.categories} категорий · {kb.stats.tasks} задач
          </p>
        </div>

        <div className="controls-row">
          <div className="search-box">
            <Search size={15} />
            <input
              type="text"
              placeholder="Поиск по инструментам, триггерам..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>

          <div className="view-tabs">
            <button className={`view-tab ${view === 'graph' ? 'active' : ''}`} onClick={() => setView('graph')}>
              <Network size={15} /> Граф
            </button>
            <button className={`view-tab ${view === 'catalog' ? 'active' : ''}`} onClick={() => setView('catalog')}>
              <LayoutGrid size={15} /> Каталог
            </button>
          </div>

          <button
            className="icon-btn"
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            title={theme === 'dark' ? 'Светлая тема' : 'Тёмная тема'}
          >
            {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
          </button>
        </div>
      </header>

      <div className="filters-bar">
        <select className="filter-select" value={domain} onChange={(e) => setDomain(e.target.value)}>
          <option value="">Проф. область: Все</option>
          {kb.facets.domains.map((d) => (
            <option key={d} value={d}>{d}</option>
          ))}
        </select>

        <select className="filter-select" value={task} onChange={(e) => setTask(e.target.value)}>
          <option value="">Категория задач: Все</option>
          {kb.facets.tasks.map((t) => (
            <option key={t} value={t}>{t}</option>
          ))}
        </select>

        <select className="filter-select" value={toolType} onChange={(e) => setToolType(e.target.value)}>
          <option value="">Тип инструмента: Все</option>
          {kb.facets.toolTypes.map((tt) => (
            <option key={tt} value={tt}>{tt}</option>
          ))}
        </select>

        <select className="filter-select" value={rfAccess} onChange={(e) => setRfAccess(e.target.value)}>
          <option value="">Доступ РФ: Любой</option>
          {kb.facets.rfAccess.map((r) => (
            <option key={r} value={r}>{r}</option>
          ))}
        </select>

        {view === 'graph' && (
          <>
            <div className="view-tabs">
              <button
                className={`view-tab ${layoutMode === 'grouped' ? 'active' : ''}`}
                onClick={() => setLayoutMode('grouped')}
              >
                <GitFork size={14} /> Группы
              </button>
              <button
                className={`view-tab ${layoutMode === 'free' ? 'active' : ''}`}
                onClick={() => setLayoutMode('free')}
              >
                Свободный
              </button>
            </div>

            {layoutMode === 'grouped' && (
              <select className="filter-select" value={groupBy} onChange={(e) => setGroupBy(e.target.value)}>
                <option value="category">Центры: Категории</option>
                <option value="task">Центры: Задачи</option>
                <option value="domain">Центры: Проф. области</option>
              </select>
            )}

            {focusNodeId && (
              <button className="focus-pill" onClick={() => setFocusNodeId(null)}>
                Фокус: {focusedLabel} <X size={14} />
              </button>
            )}
          </>
        )}

        {hasFilters && (
          <button className="reset-btn" onClick={resetFilters}>
            Сбросить фильтры
          </button>
        )}
      </div>

      <main className="main-area">
        {view === 'graph' ? (
          <GraphView
            nodes={graphNodes}
            edges={graphEdges}
            selectedId={selectedNode?.id}
            onSelectNode={setSelectedNode}
            layoutMode={layoutMode}
            groupBy={groupBy}
            focusNodeId={focusNodeId}
            theme={theme}
          />
        ) : (
          <div className="catalog-wrapper">
            <div className="cards-grid">
              {filteredTools.map((t) => {
                const rfClass =
                  t.rfAccess === 'Без VPN'
                    ? 'rf-ok'
                    : t.rfAccess === 'Нужен VPN'
                    ? 'rf-vpn'
                    : 'rf-local';
                return (
                  <div
                    key={t.id}
                    className="tool-card"
                    onClick={() => handleJump(t.slug)}
                  >
                    <div className="card-head">
                      <h3 className="card-title">{t.slug}</h3>
                      <span className={`badge ${rfClass}`}>{t.rfAccess}</span>
                    </div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <span className="badge">{t.id}</span>
                      <span className="badge">{t.toolType}</span>
                    </div>
                    <div className="card-pricing">{t.pricing}</div>
                    <div className="tags-row">
                      {t.domains.map((d) => (
                        <span key={d} className="tag-chip">{d}</span>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </main>

      <DetailPanel
        item={selectedNode}
        onClose={() => setSelectedNode(null)}
        onJump={handleJump}
        isFocused={Boolean(selectedNode && focusNodeId === selectedNode.id)}
        onFocusNode={(id) => {
          setFocusNodeId(id);
          if (id) setSelectedNode(null);
        }}
      />
    </div>
  );
}
