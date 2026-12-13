import React, { useEffect, useRef, useState } from 'react';
import { ZoomIn, ZoomOut, RotateCcw } from 'lucide-react';

const LIGHT_COLORS = {
  category: '#7c3aed',
  task: '#d97706',
  tool: '#059669',
  domain: '#db2777',
};

const DARK_COLORS = {
  category: '#a78bfa',
  task: '#fbbf24',
  tool: '#34d399',
  domain: '#f472b6',
};

export default function GraphView({
  nodes,
  edges,
  onSelectNode,
  selectedId,
  layoutMode,
  groupBy,
  focusNodeId,
  theme,
}) {
  const canvasRef = useRef(null);
  const simRef = useRef({
    nodes: [],
    edges: [],
    transform: { x: 0, y: 0, k: 1 },
    alpha: 1,
  });
  const [hovered, setHovered] = useState(null);
  const dragRef = useRef({ mode: null, node: null, startX: 0, startY: 0, moved: false });
  const themeRef = useRef(theme);
  themeRef.current = theme;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const width = canvas.clientWidth || 900;
    const height = canvas.clientHeight || 620;
    const cx = width / 2;
    const cy = height / 2;

    // Count degree (number of connections) for node sizing
    const degreeMap = new Map();
    for (const e of edges) {
      degreeMap.set(e.source, (degreeMap.get(e.source) || 0) + 1);
      degreeMap.set(e.target, (degreeMap.get(e.target) || 0) + 1);
    }

    const rootKind =
      groupBy === 'category' ? 'category' : groupBy === 'task' ? 'task' : 'domain';
    const roots = nodes.filter((n) => n.kind === rootKind);
    const rootAngleMap = new Map();
    roots.forEach((r, idx) => {
      rootAngleMap.set(r.id, (idx / Math.max(1, roots.length)) * Math.PI * 2 - Math.PI / 2);
    });

    // Map each non-root node to its primary root in grouped mode
    const childAnchorMap = new Map();
    if (layoutMode === 'grouped') {
      for (const e of edges) {
        if (rootAngleMap.has(e.target) && !childAnchorMap.has(e.source)) {
          childAnchorMap.set(e.source, e.target);
        } else if (rootAngleMap.has(e.source) && !childAnchorMap.has(e.target)) {
          childAnchorMap.set(e.target, e.source);
        }
      }
    }

    const simNodes = nodes.map((n, i) => {
      const degree = degreeMap.get(n.id) || 0;
      const radius = Math.min(26, 6 + Math.sqrt(degree) * 3.8);

      let x = cx;
      let y = cy;
      let fixed = false;

      if (focusNodeId && n.id === focusNodeId) {
        x = cx;
        y = cy;
        fixed = true;
      } else if (focusNodeId) {
        const others = nodes.filter((o) => o.id !== focusNodeId);
        const idx = others.findIndex((o) => o.id === n.id);
        const angle = (idx / Math.max(1, others.length)) * Math.PI * 2;
        const ring = Math.min(width, height) * 0.34;
        x = cx + Math.cos(angle) * ring;
        y = cy + Math.sin(angle) * ring;
      } else if (layoutMode === 'grouped') {
        if (rootAngleMap.has(n.id)) {
          const a = rootAngleMap.get(n.id);
          const ring = Math.min(width, height) * 0.25;
          x = cx + Math.cos(a) * ring;
          y = cy + Math.sin(a) * ring;
          fixed = true;
        } else {
          const anchorId = childAnchorMap.get(n.id);
          const baseAngle = anchorId ? rootAngleMap.get(anchorId) : (i / Math.max(1, nodes.length)) * Math.PI * 2;
          const jitter = ((i % 7) - 3) * 0.16;
          const ring = Math.min(width, height) * 0.44;
          x = cx + Math.cos(baseAngle + jitter) * ring;
          y = cy + Math.sin(baseAngle + jitter) * ring;
        }
      } else {
        const angle = (i / Math.max(1, nodes.length)) * Math.PI * 2;
        const spread = n.kind === 'category' ? 120 : n.kind === 'task' ? 210 : 290;
        x = cx + Math.cos(angle) * spread;
        y = cy + Math.sin(angle) * spread;
      }

      return {
        ...n,
        degree,
        radius,
        x,
        y,
        vx: 0,
        vy: 0,
        fixed,
      };
    });

    const nodeMap = new Map(simNodes.map((n) => [n.id, n]));
    const simEdges = edges
      .map((e) => ({
        ...e,
        sourceNode: nodeMap.get(e.source),
        targetNode: nodeMap.get(e.target),
      }))
      .filter((e) => e.sourceNode && e.targetNode);

    simRef.current.nodes = simNodes;
    simRef.current.edges = simEdges;
    simRef.current.alpha = focusNodeId ? 0.5 : 1.0;
    simRef.current.transform = { x: 0, y: 0, k: 1 };
  }, [nodes, edges, layoutMode, groupBy, focusNodeId]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let animId;

    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      canvas.width = rect.width * dpr;
      canvas.height = rect.height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const tick = () => {
      const sim = simRef.current;
      const { nodes: sNodes, edges: sEdges, transform } = sim;
      const rect = canvas.getBoundingClientRect();
      const cx = rect.width / 2;
      const cy = rect.height / 2;

      // Cooling physics: settles completely to zero jitter
      if (sim.alpha > 0.012) {
        const aFactor = sim.alpha;
        for (let i = 0; i < sNodes.length; i++) {
          const a = sNodes[i];
          if (!a.fixed) {
            a.vx += (cx - a.x) * 0.0022 * aFactor;
            a.vy += (cy - a.y) * 0.0022 * aFactor;
          }
          for (let j = i + 1; j < sNodes.length; j++) {
            const b = sNodes[j];
            const dx = a.x - b.x;
            const dy = a.y - b.y;
            const distSq = dx * dx + dy * dy + 1;
            const minDist = a.radius + b.radius + 42;
            if (distSq < 95000) {
              const force = ((distSq < minDist * minDist ? 1400 : 520) / distSq) * aFactor;
              const fx = dx * force;
              const fy = dy * force;
              if (!a.fixed) {
                a.vx += fx;
                a.vy += fy;
              }
              if (!b.fixed) {
                b.vx -= fx;
                b.vy -= fy;
              }
            }
          }
        }

        for (const e of sEdges) {
          const a = e.sourceNode;
          const b = e.targetNode;
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dist = Math.sqrt(dx * dx + dy * dy) || 1;
          const targetDist = focusNodeId ? 175 : layoutMode === 'grouped' ? 115 : 135;
          const f = (dist - targetDist) * 0.018 * aFactor;
          const fx = (dx / dist) * f;
          const fy = (dy / dist) * f;
          if (!a.fixed) {
            a.vx += fx;
            a.vy += fy;
          }
          if (!b.fixed) {
            b.vx -= fx;
            b.vy -= fy;
          }
        }

        for (const n of sNodes) {
          if (n.fixed || (dragRef.current.node && dragRef.current.node.id === n.id)) continue;
          n.vx *= 0.72;
          n.vy *= 0.72;
          n.x += n.vx;
          n.y += n.vy;
        }
        sim.alpha *= 0.965;
      }

      const isLight = themeRef.current === 'light';
      const palette = isLight ? LIGHT_COLORS : DARK_COLORS;
      const edgeNormal = isLight ? 'rgba(51, 65, 85, 0.30)' : 'rgba(148, 163, 184, 0.35)';
      const edgeDim = isLight ? 'rgba(51, 65, 85, 0.07)' : 'rgba(148, 163, 184, 0.07)';
      const labelColor = isLight ? '#0f172a' : '#e6edf7';

      ctx.clearRect(0, 0, rect.width, rect.height);
      ctx.save();
      ctx.translate(transform.x, transform.y);
      ctx.scale(transform.k, transform.k);

      const activeId = hovered?.id || selectedId;
      const connectedSet = new Set();
      if (activeId) {
        connectedSet.add(activeId);
        for (const e of sEdges) {
          if (e.source === activeId) connectedSet.add(e.target);
          if (e.target === activeId) connectedSet.add(e.source);
        }
      }

      for (const e of sEdges) {
        const isHighlighted = !activeId || e.source === activeId || e.target === activeId;
        ctx.beginPath();
        ctx.moveTo(e.sourceNode.x, e.sourceNode.y);
        ctx.lineTo(e.targetNode.x, e.targetNode.y);
        ctx.strokeStyle = isHighlighted ? edgeNormal : edgeDim;
        ctx.lineWidth = isHighlighted && activeId ? 1.8 : 1;
        ctx.stroke();
      }

      for (const n of sNodes) {
        const r = n.radius;
        const dimmed = activeId && !connectedSet.has(n.id);
        ctx.globalAlpha = dimmed ? 0.2 : 1;

        ctx.beginPath();
        ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
        ctx.fillStyle = palette[n.kind] || '#38bdf8';
        ctx.fill();

        if (n.id === selectedId || n.id === hovered?.id || n.id === focusNodeId) {
          ctx.lineWidth = 2.5;
          ctx.strokeStyle = isLight ? '#0f172a' : '#ffffff';
          ctx.stroke();
        }

        ctx.font = n.kind === 'tool' ? '500 11px Inter, sans-serif' : '600 12px Inter, sans-serif';
        ctx.fillStyle = labelColor;
        ctx.textAlign = 'center';
        ctx.fillText(n.label, n.x, n.y + r + 13);
      }

      ctx.restore();
      ctx.globalAlpha = 1;
      animId = requestAnimationFrame(tick);
    };

    animId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', resize);
    };
  }, [hovered, selectedId, layoutMode, focusNodeId]);

  const toWorld = (clientX, clientY) => {
    const rect = canvasRef.current.getBoundingClientRect();
    const { x, y, k } = simRef.current.transform;
    return {
      x: (clientX - rect.left - x) / k,
      y: (clientY - rect.top - y) / k,
    };
  };

  const findNodeAt = (wx, wy) => {
    for (let i = simRef.current.nodes.length - 1; i >= 0; i--) {
      const n = simRef.current.nodes[i];
      const r = n.radius + 6;
      const dx = wx - n.x;
      const dy = wy - n.y;
      if (dx * dx + dy * dy <= r * r) return n;
    }
    return null;
  };

  const handlePointerDown = (e) => {
    const w = toWorld(e.clientX, e.clientY);
    const hit = findNodeAt(w.x, w.y);
    dragRef.current = {
      mode: hit ? 'node' : 'pan',
      node: hit,
      startX: e.clientX,
      startY: e.clientY,
      moved: false,
    };
  };

  const handlePointerMove = (e) => {
    const d = dragRef.current;
    if (!d.mode) {
      const w = toWorld(e.clientX, e.clientY);
      const hit = findNodeAt(w.x, w.y);
      setHovered(hit);
      return;
    }
    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) d.moved = true;

    if (d.mode === 'pan') {
      simRef.current.transform.x += dx;
      simRef.current.transform.y += dy;
      d.startX = e.clientX;
      d.startY = e.clientY;
    } else if (d.mode === 'node' && d.node) {
      const w = toWorld(e.clientX, e.clientY);
      d.node.x = w.x;
      d.node.y = w.y;
      simRef.current.alpha = Math.max(simRef.current.alpha, 0.25);
    }
  };

  const handlePointerUp = () => {
    const d = dragRef.current;
    if (d.mode === 'node' && d.node && !d.moved) {
      onSelectNode(d.node);
    }
    dragRef.current = { mode: null, node: null, startX: 0, startY: 0, moved: false };
  };

  const zoom = (factor) => {
    const t = simRef.current.transform;
    const rect = canvasRef.current.getBoundingClientRect();
    const cx = rect.width / 2;
    const cy = rect.height / 2;
    const nextK = Math.min(2.6, Math.max(0.4, t.k * factor));
    t.x = cx - ((cx - t.x) / t.k) * nextK;
    t.y = cy - ((cy - t.y) / t.k) * nextK;
    t.k = nextK;
  };

  const resetView = () => {
    simRef.current.transform = { x: 0, y: 0, k: 1 };
  };

  const palette = theme === 'light' ? LIGHT_COLORS : DARK_COLORS;

  return (
    <div className="graph-wrapper">
      <canvas
        ref={canvasRef}
        style={{ width: '100%', height: '100%', display: 'block', cursor: hovered ? 'pointer' : 'grab', touchAction: 'none' }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={() => {
          setHovered(null);
          dragRef.current.mode = null;
        }}
        onWheel={(e) => {
          e.preventDefault();
          zoom(e.deltaY < 0 ? 1.12 : 0.89);
        }}
      />
      <div className="graph-legend">
        <span className="legend-item"><span className="dot" style={{ background: palette.category }} /> Категории</span>
        <span className="legend-item"><span className="dot" style={{ background: palette.task }} /> Задачи</span>
        <span className="legend-item"><span className="dot" style={{ background: palette.tool }} /> Инструменты</span>
        {groupBy === 'domain' && layoutMode === 'grouped' && (
          <span className="legend-item"><span className="dot" style={{ background: palette.domain }} /> Проф. области</span>
        )}
        <span style={{ color: 'var(--muted)' }}>· Размер узла = число связей</span>
      </div>
      <div className="graph-actions">
        <button className="icon-btn" title="Приблизить" onClick={() => zoom(1.2)}><ZoomIn size={16} /></button>
        <button className="icon-btn" title="Отдалить" onClick={() => zoom(0.82)}><ZoomOut size={16} /></button>
        <button className="icon-btn" title="Сбросить масштаб" onClick={resetView}><RotateCcw size={16} /></button>
      </div>
    </div>
  );
}
