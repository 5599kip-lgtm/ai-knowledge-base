import React, { useEffect, useMemo, useState } from 'react';
import {
  Network,
  LayoutGrid,
  Workflow,
  Search,
  Sun,
  Moon,
  GitFork,
  X,
  Crosshair,
  ExternalLink,
  SlidersHorizontal,
  GitCompareArrows,
  Check,
  Loader2,
} from 'lucide-react';
import GraphView from './components/GraphView.jsx';
import DetailPanel from './components/DetailPanel.jsx';
import CompareModal from './components/CompareModal.jsx';

const NO_VPN = '__no_vpn';
const NO_VPN_VALUES = ['Без VPN', 'Локально / Open-Source'];

export default function App() {
  const [kb, setKb] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);

  const [theme, setTheme] = useState('light');
  const [view, setView] = useState(() =>
    typeof window !== 'undefined' && window.innerWidth < 768 ? 'catalog' : 'graph'
  );
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const [layoutMode, setLayoutMode] = useState('grouped');
  const [groupBy, setGroupBy] = useState('category');
  const [focusNodeId, setFocusNodeId] = useState(null);

  // Visible node layers
  const [layers, setLayers] = useState({
    category: true,
    task: true,
    domain: false,
    tool: true,
  });

  const [query, setQuery] = useState('');
  const [domain, setDomain] = useState('');
  const [category, setCategory] = useState('');
  const [task, setTask] = useState('');
  const [toolType, setToolType] = useState('');
  const [rfAccess, setRfAccess] = useState('');

  // Single-click highlights a node; double-click or button opens DetailPanel
  const [highlightedNode, setHighlightedNode] = useState(null);
  const [openedNode, setOpenedNode] = useState(null);

  // Tool comparison (up to 3 tools)
  const [compareIds, setCompareIds] = useState([]);
  const [compareOpen, setCompareOpen] = useState(false);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      if (compareOpen) setCompareOpen(false);
      else if (openedNode) setOpenedNode(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [compareOpen, openedNode]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetch('./data/kb.json')
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((data) => {
        if (!cancelled) {
          setKb(data);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setLoadError(err.message || 'Ошибка загрузки базы знаний');
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const toggleLayer = (key) => {
    setLayers((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  // Auto-enable domain layer if user groups by domain
  const effectiveLayers = useMemo(() => {
    if (layoutMode === 'grouped' && groupBy === 'domain' && !layers.domain) {
      return { ...layers, domain: true };
    }
    return layers;
  }, [layers, layoutMode, groupBy]);

  const filteredTools = useMemo(() => {
    if (!kb) return [];
    const q = query.trim().toLowerCase();
    return kb.tools.filter((t) => {
      if (domain && !t.domains.includes(domain)) return false;
      if (task && !t.tasks.includes(task)) return false;
      if (toolType && t.toolType !== toolType) return false;
      if (category && t.category !== category && t.secondaryCategory !== category) return false;
      if (rfAccess === NO_VPN) {
        if (!NO_VPN_VALUES.includes(t.rfAccess)) return false;
      } else if (rfAccess && t.rfAccess !== rfAccess) return false;
      if (q) {
        const hay = [
          t.id,
          t.slug,
          t.category,
          t.secondaryCategory,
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
  }, [kb, query, domain, category, task, toolType, rfAccess]);

  const filteredProjects = useMemo(() => {
    if (!kb || !kb.projects) return [];
    const q = query.trim().toLowerCase();
    if (!q) return kb.projects;
    return kb.projects.filter((p) => {
      const hay = [
        p.id,
        p.title,
        p.status,
        ...(p.toolsUsed || []),
        ...(p.tags || []),
        ...Object.values(p.sections || {}),
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [kb, query]);

  const { graphNodes, graphEdges } = useMemo(() => {
    if (!kb) return { graphNodes: [], graphEdges: [] };
    const toolNodeIds = new Set(filteredTools.map((t) => `tool:${t.slug}`));

    const domainNodes = kb.facets.domains.map((d) => ({
      id: `domain:${d}`,
      slug: d,
      label: d,
      kind: 'domain',
      title: d,
      body: `Инструменты в профессиональной области «${d}».`,
      sections: {},
    }));

    const domainEdges = filteredTools.flatMap((t) =>
      t.domains.map((d) => ({
        source: `tool:${t.slug}`,
        target: `domain:${d}`,
        kind: 'in_domain',
      }))
    );

    const allNodes = [...kb.nodes, ...domainNodes];
    const allEdges = [
      ...kb.edges.filter((e) => toolNodeIds.has(e.source)),
      ...domainEdges,
    ];

    // Strict filtering: don't pull in unrelated tasks/domains when user filtered by a specific one
    let candidateNodes = allNodes.filter((n) => {
      if (!effectiveLayers[n.kind]) return false;
      if (n.kind === 'tool') return toolNodeIds.has(n.id);
      if (n.kind === 'task' && task) return n.slug === task;
      if (n.kind === 'domain' && domain) return n.slug === domain;
      return true;
    });

    const candidateIds = new Set(candidateNodes.map((n) => n.id));
    let candidateEdges = allEdges.filter(
      (e) => candidateIds.has(e.source) && candidateIds.has(e.target)
    );

    // Drop orphan non-tool nodes that have 0 edges after tool filtering
    const connectedIds = new Set();
    for (const e of candidateEdges) {
      connectedIds.add(e.source);
      connectedIds.add(e.target);
    }
    // (only when tools are shown: without the tool layer no edges exist, keep the nodes)
    if (effectiveLayers.tool) {
      candidateNodes = candidateNodes.filter(
        (n) => n.kind === 'tool' || connectedIds.has(n.id)
      );
    }

    // Focus mode: keep only focused node + its direct neighbors
    if (focusNodeId) {
      const directEdges = candidateEdges.filter(
        (e) => e.source === focusNodeId || e.target === focusNodeId
      );
      const keep = new Set([focusNodeId]);
      for (const e of directEdges) {
        keep.add(e.source);
        keep.add(e.target);
      }
      return {
        graphNodes: candidateNodes.filter((n) => keep.has(n.id)),
        graphEdges: directEdges,
      };
    }

    return {
      graphNodes: candidateNodes,
      graphEdges: candidateEdges,
    };
  }, [kb, filteredTools, effectiveLayers, task, domain, focusNodeId]);

  const activeFiltersCount = [domain, category, task, toolType, rfAccess].filter(Boolean).length;
  const hasFilters = Boolean(query || domain || category || task || toolType || rfAccess);

  const resetFilters = () => {
    setQuery('');
    setDomain('');
    setCategory('');
    setTask('');
    setToolType('');
    setRfAccess('');
    setFocusNodeId(null);
    setHighlightedNode(null);
  };

  const handleJump = (slug) => {
    if (!kb) return;
    const found = kb.nodes.find((n) => n.slug === slug || n.label === slug);
    if (found) setOpenedNode(found);
  };

  const toggleCompare = (toolId) => {
    setCompareIds((prev) => {
      if (prev.includes(toolId)) {
        const next = prev.filter((id) => id !== toolId);
        if (next.length < 2) setCompareOpen(false);
        return next;
      }
      if (prev.length >= 3) return prev;
      return [...prev, toolId];
    });
  };

  const compareTools = useMemo(() => {
    if (!kb) return [];
    return compareIds.map((id) => kb.tools.find((t) => t.id === id)).filter(Boolean);
  }, [kb, compareIds]);

  const focusedLabel = useMemo(() => {
    if (!focusNodeId || !kb) return '';
    const n = kb.nodes.find((x) => x.id === focusNodeId);
    return n ? n.label : focusNodeId.replace(/^domain:/, '');
  }, [focusNodeId, kb]);

  const filterSignature = `${domain}|${category}|${task}|${toolType}|${rfAccess}|${query}|${JSON.stringify(effectiveLayers)}`;

  if (loading) {
    return (
      <div className="app-shell loading-screen">
        <Loader2 size={28} className="spin-icon" />
        <p>Загрузка базы знаний…</p>
      </div>
    );
  }

  if (loadError || !kb) {
    return (
      <div className="app-shell loading-screen">
        <p>Не удалось загрузить базу знаний: {loadError || 'неизвестная ошибка'}</p>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <h1>🧭 База знаний ИИ-инструментов</h1>
          <p>
            Инструментов: {filteredTools.length} из {kb.stats.tools} · Пайплайнов: {kb.stats.projects ?? (kb.projects?.length || 0)} · Узлов: {graphNodes.length}
          </p>
        </div>

        <div className="controls-row">
          <div className="search-box">
            <Search size={15} />
            <input
              type="text"
              placeholder={view === 'pipelines' ? 'Поиск по пайплайнам...' : 'Поиск по инструментам, триггерам...'}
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
            <button className={`view-tab ${view === 'pipelines' ? 'active' : ''}`} onClick={() => setView('pipelines')}>
              <Workflow size={15} /> Пайплайны
            </button>
          </div>

          {view !== 'pipelines' && (
            <button
              className={`mobile-filters-toggle ${mobileFiltersOpen ? 'active' : ''}`}
              onClick={() => setMobileFiltersOpen((v) => !v)}
            >
              <SlidersHorizontal size={15} />
              Фильтры
              {activeFiltersCount > 0 && <span className="filter-count-badge">{activeFiltersCount}</span>}
            </button>
          )}

          <button
            className="icon-btn"
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            title={theme === 'dark' ? 'Светлая тема' : 'Тёмная тема'}
          >
            {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
          </button>
        </div>
      </header>

      {view !== 'pipelines' && (
        <div className={`filters-bar ${mobileFiltersOpen ? 'mobile-open' : 'mobile-collapsed'}`}>
          <select className="filter-select" value={domain} onChange={(e) => setDomain(e.target.value)}>
            <option value="">Проф. область: Все</option>
            {kb.facets.domains.map((d) => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>

          <select className="filter-select" value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">Категория: Все</option>
            {kb.facets.categories.map((c) => (
              <option key={c} value={c}>{c}</option>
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
            <option value={NO_VPN}>Работает без VPN (РФ-облако + локально)</option>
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

              <div className="layer-toggles" title="Какие типы узлов показывать на графе">
                <button className={`layer-chip ${effectiveLayers.category ? 'active' : ''}`} onClick={() => toggleLayer('category')}>
                  Категории
                </button>
                <button className={`layer-chip ${effectiveLayers.task ? 'active' : ''}`} onClick={() => toggleLayer('task')}>
                  Задачи
                </button>
                <button className={`layer-chip ${effectiveLayers.domain ? 'active' : ''}`} onClick={() => toggleLayer('domain')}>
                  Проф. области
                </button>
                <button className={`layer-chip ${effectiveLayers.tool ? 'active' : ''}`} onClick={() => toggleLayer('tool')}>
                  Инструменты
                </button>
              </div>

              {focusNodeId && (
                <button className="focus-pill" onClick={() => setFocusNodeId(null)}>
                  Фокус: {focusedLabel} <X size={14} />
                </button>
              )}

              {highlightedNode && (
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginLeft: 'auto', flexWrap: 'wrap' }}>
                  <span className="badge" style={{ fontWeight: 600 }}>{highlightedNode.label}</span>
                  <button className="focus-pill" onClick={() => setOpenedNode(highlightedNode)}>
                    <ExternalLink size={13} /> Карточка
                  </button>
                  <button
                    className="reset-btn"
                    onClick={() => setFocusNodeId(focusNodeId === highlightedNode.id ? null : highlightedNode.id)}
                  >
                    <Crosshair size={13} /> {focusNodeId === highlightedNode.id ? 'Снять фокус' : 'Фокус'}
                  </button>
                  <button className="icon-btn" style={{ width: 26, height: 26 }} onClick={() => setHighlightedNode(null)} title="Снять выделение">
                    <X size={13} />
                  </button>
                </div>
              )}
            </>
          )}

          {(hasFilters || focusNodeId) && (
            <button className="reset-btn" onClick={resetFilters}>
              Сбросить
            </button>
          )}
        </div>
      )}

      <main className="main-area">
        {view === 'graph' && (
          <GraphView
            nodes={graphNodes}
            edges={graphEdges}
            selectedId={highlightedNode?.id}
            onHighlightNode={setHighlightedNode}
            onOpenNode={setOpenedNode}
            layoutMode={layoutMode}
            groupBy={groupBy}
            focusNodeId={focusNodeId}
            theme={theme}
            filterSignature={filterSignature}
          />
        )}

        {view === 'catalog' && (
          <div className="catalog-wrapper">
            {compareTools.length > 0 && (
              <div className="compare-bar">
                <div className="compare-bar-items">
                  <span className="compare-bar-label">К сравнению ({compareTools.length}/3):</span>
                  {compareTools.map((ct) => (
                    <span key={ct.id} className="compare-chip">
                      {ct.slug}
                      <button
                        type="button"
                        className="compare-chip-rm"
                        onClick={() => toggleCompare(ct.id)}
                        aria-label={`Убрать ${ct.slug}`}
                      >
                        <X size={12} />
                      </button>
                    </span>
                  ))}
                </div>
                <div className="compare-bar-actions">
                  <button
                    className="focus-pill"
                    disabled={compareTools.length < 2}
                    onClick={() => setCompareOpen(true)}
                    title={compareTools.length < 2 ? 'Выберите минимум 2 инструмента' : 'Открыть таблицу сравнения'}
                  >
                    <GitCompareArrows size={14} /> Сравнить ({compareTools.length})
                  </button>
                  <button className="reset-btn" onClick={() => setCompareIds([])}>
                    Очистить
                  </button>
                </div>
              </div>
            )}

            <div className="cards-grid">
              {filteredTools.map((t) => {
                const rfClass =
                  t.rfAccess === 'Без VPN'
                    ? 'rf-ok'
                    : t.rfAccess === 'Нужен VPN'
                    ? 'rf-vpn'
                    : 'rf-local';
                const isCompared = compareIds.includes(t.id);
                const compareDisabled = !isCompared && compareIds.length >= 3;
                return (
                  <div
                    key={t.id}
                    className={`tool-card ${isCompared ? 'compared' : ''}`}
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
                    <div className="card-footer-row">
                      <div className="tags-row">
                        {t.domains.map((d) => (
                          <span key={d} className="tag-chip">{d}</span>
                        ))}
                      </div>
                      <button
                        type="button"
                        className={`compare-toggle-btn ${isCompared ? 'active' : ''}`}
                        disabled={compareDisabled}
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleCompare(t.id);
                        }}
                        title={compareDisabled ? 'Можно сравнить до 3 инструментов' : 'Добавить или убрать из сравнения'}
                      >
                        {isCompared ? <Check size={13} /> : <GitCompareArrows size={13} />}
                        {isCompared ? 'В сравнении' : 'Сравнить'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {view === 'pipelines' && (
          <div className="catalog-wrapper">
            <div className="pipelines-header">
              <h2>Практические пайплайны и кейсы ({filteredProjects.length})</h2>
              <p>Проверенные связки инструментов из раздела <code>projects/</code></p>
            </div>
            <div className="cards-grid">
              {filteredProjects.map((p) => {
                const statusClass =
                  p.status === 'completed'
                    ? 'rf-ok'
                    : p.status === 'active'
                    ? 'rf-local'
                    : '';
                const problemPreview = p.sections?.['Исходная проблема'] || '';
                return (
                  <div
                    key={p.id}
                    className="tool-card pipeline-card"
                    onClick={() => setOpenedNode(p)}
                  >
                    <div className="card-head">
                      <h3 className="card-title">{p.title}</h3>
                      <span className={`badge ${statusClass}`}>{p.status}</span>
                    </div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <span className="badge">{p.id}</span>
                      {p.date && <span className="badge">{p.date}</span>}
                    </div>
                    {problemPreview && (
                      <div className="card-pricing">{problemPreview}</div>
                    )}
                    <div className="tags-row">
                      {(p.toolsUsed || []).map((toolName) => (
                        <button
                          key={toolName}
                          type="button"
                          className="wiki-link-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleJump(toolName);
                          }}
                        >
                          {toolName}
                        </button>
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
        item={openedNode}
        onClose={() => setOpenedNode(null)}
        onJump={handleJump}
        isFocused={Boolean(openedNode && focusNodeId === openedNode.id)}
        onFocusNode={(id) => {
          setFocusNodeId(id);
          if (id) {
            setView('graph');
            setOpenedNode(null);
          }
        }}
      />

      {compareOpen && (
        <CompareModal
          tools={compareTools}
          onClose={() => setCompareOpen(false)}
          onRemove={(id) => toggleCompare(id)}
          onOpenTool={handleJump}
        />
      )}
    </div>
  );
}
