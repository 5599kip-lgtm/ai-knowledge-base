import React, { useEffect, useRef, useState } from 'react';
import { ZoomIn, ZoomOut, RotateCcw, Maximize2 } from 'lucide-react';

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
  selectedId,
  onHighlightNode,
  onOpenNode,
  layoutMode,
  groupBy,
  focusNodeId,
  theme,
  filterSignature,
}) {
  const canvasRef = useRef(null);
  const posCacheRef = useRef(new Map());
  const prevLayoutSigRef = useRef('');
  const simRef = useRef({
    nodes: [],
    edges: [],
    transform: { x: 0, y: 0, k: 1 },
    alpha: 0,
  });
  const [hovered, setHovered] = useState(null);
  const [tooltipPos, setTooltipPos] = useState({ x: 0, y: 0 });
  const dragRef = useRef({ mode: null, node: null, startX: 0, startY: 0, moved: false });
  const themeRef = useRef(theme);
  themeRef.current = theme;

  const fitToView = (targetNodes) => {
    const canvas = canvasRef.current;
    const list = targetNodes || simRef.current.nodes;
    if (!canvas || list.length === 0) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const n of list) {
      minX = Math.min(minX, n.x - 70);
      maxX = Math.max(maxX, n.x + 70);
      minY = Math.min(minY, n.y - 45);
      maxY = Math.max(maxY, n.y + 45);
    }
    const bw = Math.max(120, maxX - minX);
    const bh = Math.max(120, maxY - minY);
    const k = Math.min(1.25, Math.max(0.35, Math.min((rect.width - 90) / bw, (rect.height - 90) / bh)));
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    simRef.current.transform = {
      x: rect.width / 2 - cx * k,
      y: rect.height / 2 - cy * k,
      k,
    };
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const width = rect.width || 960;
    const height = rect.height || 640;
    const cx = width / 2;
    const cy = height / 2;

    const degreeMap = new Map();
    for (const e of edges) {
      degreeMap.set(e.source, (degreeMap.get(e.source) || 0) + 1);
      degreeMap.set(e.target, (degreeMap.get(e.target) || 0) + 1);
    }

    const layoutSig = `${layoutMode}|${groupBy}|${focusNodeId || ''}`;
    const layoutChanged = prevLayoutSigRef.current !== layoutSig;
    prevLayoutSigRef.current = layoutSig;

    const rootKind = groupBy === 'category' ? 'category' : groupBy === 'task' ? 'task' : 'domain';
    const roots = nodes.filter((n) => n.kind === rootKind);
    const singleCenter = focusNodeId
      ? nodes.find((n) => n.id === focusNodeId)
      : layoutMode === 'grouped' && roots.length === 1
      ? roots[0]
      : null;

    let simNodes;

    if (singleCenter) {
      const others = nodes.filter((n) => n.id !== singleCenter.id);
      const ringRadius = Math.max(150, Math.min(width, height) * 0.30);
      simNodes = nodes.map((n) => {
        const degree = degreeMap.get(n.id) || 0;
        const radius = Math.min(24, 7 + Math.sqrt(degree) * 3.5);
        if (n.id === singleCenter.id) {
          return { ...n, degree, radius: Math.max(16, radius), x: cx, y: cy, vx: 0, vy: 0, fixed: true };
        }
        const idx = others.findIndex((o) => o.id === n.id);
        const angle = (idx / Math.max(1, others.length)) * Math.PI * 2 - Math.PI / 2;
        return {
          ...n,
          degree,
          radius,
          x: cx + Math.cos(angle) * ringRadius,
          y: cy + Math.sin(angle) * ringRadius,
          vx: 0,
          vy: 0,
          fixed: true,
        };
      });
      simRef.current.alpha = 0;
    } else {
      // Place cluster centers in a balanced grid/spiral, and spawn children right around their own cluster!
      const rootPosMap = new Map();
      const cols = Math.max(2, Math.ceil(Math.sqrt(roots.length)));
      const rows = Math.max(1, Math.ceil(roots.length / cols));
      const cellW = 340;
      const cellH = 260;
      roots.forEach((r, idx) => {
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        const rx = cx + (col - (cols - 1) / 2) * cellW;
        const ry = cy + (row - (rows - 1) / 2) * cellH;
        rootPosMap.set(r.id, { x: rx, y: ry });
      });

      const childAnchorMap = new Map();
      if (layoutMode === 'grouped') {
        for (const e of edges) {
          if (rootPosMap.has(e.target) && !childAnchorMap.has(e.source)) {
            childAnchorMap.set(e.source, e.target);
          } else if (rootPosMap.has(e.source) && !childAnchorMap.has(e.target)) {
            childAnchorMap.set(e.target, e.source);
          }
        }
      }

      const clusterCount = new Map();
      let hasNewNodes = false;

      simNodes = nodes.map((n, i) => {
        const degree = degreeMap.get(n.id) || 0;
        const radius = Math.min(24, 6 + Math.sqrt(degree) * 3.4);
        const cached = !layoutChanged ? posCacheRef.current.get(n.id) : null;

        if (cached) {
          return {
            ...n,
            degree,
            radius,
            x: cached.x,
            y: cached.y,
            vx: 0,
            vy: 0,
            fixed: layoutMode === 'grouped' && rootPosMap.has(n.id),
          };
        }

        hasNewNodes = true;
        let x = cx;
        let y = cy;
        let fixed = false;

        if (layoutMode === 'grouped') {
          if (rootPosMap.has(n.id)) {
            const p = rootPosMap.get(n.id);
            x = p.x;
            y = p.y;
            fixed = true;
          } else {
            const anchorId = childAnchorMap.get(n.id);
            const anchorPos = anchorId ? rootPosMap.get(anchorId) : { x: cx, y: cy };
            const idxInCluster = clusterCount.get(anchorId || 'none') || 0;
            clusterCount.set(anchorId || 'none', idxInCluster + 1);
            const a = idxInCluster * 2.39996; // golden angle spiral around cluster center
            const rDist = 68 + Math.sqrt(idxInCluster) * 32;
            x = anchorPos.x + Math.cos(a) * rDist;
            y = anchorPos.y + Math.sin(a) * rDist;
          }
        } else {
          // Organic golden-angle spiral for free force-directed layout
          const a = i * 2.39996;
          const rDist = 55 + Math.sqrt(i) * 58;
          x = cx + Math.cos(a) * rDist;
          y = cy + Math.sin(a) * rDist;
        }

        return { ...n, degree, radius, x, y, vx: 0, vy: 0, fixed };
      });

      simRef.current.alpha = layoutChanged ? 0.95 : hasNewNodes ? 0.45 : 0;
    }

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

    for (const n of simNodes) {
      posCacheRef.current.set(n.id, { x: n.x, y: n.y });
    }

    if (layoutChanged || singleCenter) {
      fitToView(simNodes);
    }
  }, [nodes, edges, layoutMode, groupBy, focusNodeId, filterSignature]);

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

      if (sim.alpha > 0.012) {
        const aFactor = sim.alpha;
        for (let i = 0; i < sNodes.length; i++) {
          const a = sNodes[i];
          if (!a.fixed && layoutMode === 'free') {
            a.vx += (cx - a.x) * 0.0016 * aFactor;
            a.vy += (cy - a.y) * 0.0016 * aFactor;
          }
          for (let j = i + 1; j < sNodes.length; j++) {
            const b = sNodes[j];
            const dx = a.x - b.x;
            const dy = a.y - b.y;
            const distSq = dx * dx + dy * dy + 1;
            const minDist = a.radius + b.radius + 64;
            if (distSq < 110000) {
              const force = ((distSq < minDist * minDist ? 1800 : 480) / distSq) * aFactor;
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
          const targetDist = layoutMode === 'grouped' ? 95 : 150;
          const f = (dist - targetDist) * 0.02 * aFactor;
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
          posCacheRef.current.set(n.id, { x: n.x, y: n.y });
        }
        sim.alpha *= 0.96;
      }

      const isLight = themeRef.current === 'light';
      const palette = isLight ? LIGHT_COLORS : DARK_COLORS;
      const edgeNormal = isLight ? 'rgba(51, 65, 85, 0.24)' : 'rgba(148, 163, 184, 0.28)';
      const edgeActive = isLight ? 'rgba(2, 132, 199, 0.8)' : 'rgba(56, 189, 248, 0.85)';
      const edgeDim = isLight ? 'rgba(51, 65, 85, 0.05)' : 'rgba(148, 163, 184, 0.05)';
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
        const isHighlighted = activeId && (e.source === activeId || e.target === activeId);
        ctx.beginPath();
        ctx.moveTo(e.sourceNode.x, e.sourceNode.y);
        ctx.lineTo(e.targetNode.x, e.targetNode.y);
        ctx.strokeStyle = !activeId ? edgeNormal : isHighlighted ? edgeActive : edgeDim;
        ctx.lineWidth = isHighlighted ? 2 : 1;
        ctx.stroke();
      }

      for (const n of sNodes) {
        const r = n.radius;
        const dimmed = activeId && !connectedSet.has(n.id);
        ctx.globalAlpha = dimmed ? 0.16 : 1;

        ctx.beginPath();
        ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
        ctx.fillStyle = palette[n.kind] || '#38bdf8';
        ctx.fill();

        if (n.id === selectedId || n.id === hovered?.id || n.id === focusNodeId) {
          ctx.lineWidth = 2.5;
          ctx.strokeStyle = isLight ? '#0f172a' : '#ffffff';
          ctx.stroke();
        }

        const showLabel =
          !dimmed &&
          (sNodes.length <= 30 ||
            transform.k >= 0.72 ||
            n.kind !== 'tool' ||
            connectedSet.has(n.id));

        if (showLabel) {
          ctx.font = n.kind === 'tool' ? '500 11px Inter, sans-serif' : '600 12px Inter, sans-serif';
          ctx.fillStyle = labelColor;
          ctx.textAlign = 'center';
          ctx.fillText(n.label, n.x, n.y + r + 13);
        }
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
      const r = n.radius + 7;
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
      if (hit) setTooltipPos({ x: e.clientX + 14, y: e.clientY + 14 });
      return;
    }
    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) d.moved = true;

    if (d.mode === 'pan') {
      simRef.current.transform.x += dx;
      simRef.current.transform.y += dy;
      d.startX = e.clientX;
      d.startY = e.clientY;
    } else if (d.mode === 'node' && d.node) {
      const w = toWorld(e.clientX, e.clientY);
      d.node.x = w.x;
      d.node.y = w.y;
      posCacheRef.current.set(d.node.id, { x: w.x, y: w.y });
    }
  };

  const handlePointerUp = () => {
    const d = dragRef.current;
    if (d.mode === 'node' && d.node && !d.moved) {
      onHighlightNode(d.node);
    } else if (d.mode === 'pan' && !d.moved) {
      onHighlightNode(null);
    }
    dragRef.current = { mode: null, node: null, startX: 0, startY: 0, moved: false };
  };

  const handleDoubleClick = (e) => {
    const w = toWorld(e.clientX, e.clientY);
    const hit = findNodeAt(w.x, w.y);
    if (hit) {
      onHighlightNode(hit);
      onOpenNode(hit);
    }
  };

  const zoom = (factor) => {
    const t = simRef.current.transform;
    const rect = canvasRef.current.getBoundingClientRect();
    const cx = rect.width / 2;
    const cy = rect.height / 2;
    const nextK = Math.min(2.6, Math.max(0.3, t.k * factor));
    t.x = cx - ((cx - t.x) / t.k) * nextK;
    t.y = cy - ((cy - t.y) / t.k) * nextK;
    t.k = nextK;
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
        onDoubleClick={handleDoubleClick}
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
        <span className="legend-item"><span className="dot" style={{ background: palette.domain }} /> Проф. области</span>
        <span style={{ color: 'var(--muted)' }}>· Клик: выделить · 2×Клик: карточка</span>
      </div>
      <div className="graph-actions">
        <button className="icon-btn" title="Приблизить" onClick={() => zoom(1.2)}><ZoomIn size={16} /></button>
        <button className="icon-btn" title="Отдалить" onClick={() => zoom(0.82)}><ZoomOut size={16} /></button>
        <button className="icon-btn" title="Вписать в экран" onClick={() => fitToView()}><Maximize2 size={16} /></button>
        <button className="icon-btn" title="Сбросить масштаб" onClick={() => { simRef.current.transform = { x: 0, y: 0, k: 1 }; }}><RotateCcw size={16} /></button>
      </div>
      {hovered && (
        <div className="graph-tooltip" style={{ left: tooltipPos.x, top: tooltipPos.y }}>
          <strong>{hovered.label}</strong>
          {hovered.toolType && <div style={{ color: 'var(--muted)' }}>{hovered.toolType}</div>}
          {hovered.rfAccess && <div>РФ: {hovered.rfAccess}</div>}
        </div>
      )}
    </div>
  );
}
