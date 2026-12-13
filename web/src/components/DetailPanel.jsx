import React from 'react';
import { X, Crosshair } from 'lucide-react';

function renderRichText(text, onJump) {
  const parts = String(text || '').split(/(\[\[[^\]]+\]\])/g);
  return parts.map((part, i) => {
    const m = part.match(/^\[\[([^\]|]+)(?:\|([^\]]+))?\]\]$/);
    if (m) {
      const slug = m[1].trim();
      const label = (m[2] || m[1]).trim();
      return (
        <button key={i} className="wiki-link-btn" onClick={() => onJump(slug)}>
          {label}
        </button>
      );
    }
    return <React.Fragment key={i}>{part}</React.Fragment>;
  });
}

function SectionBlock({ title, content, onJump }) {
  const lines = content.split(/\r?\n/).filter((l) => l.trim() !== '');
  return (
    <div className="section-block">
      <h3>{title}</h3>
      {lines.map((line, idx) => {
        const clean = line.replace(/^\*\s+/, '').replace(/\*\*(.*?)\*\*/g, '$1');
        return <p key={idx}>{renderRichText(clean, onJump)}</p>;
      })}
    </div>
  );
}

export default function DetailPanel({ item, onClose, onJump, onFocusNode, isFocused }) {
  if (!item) return null;

  const rfClass =
    item.rfAccess === 'Без VPN'
      ? 'rf-ok'
      : item.rfAccess === 'Нужен VPN'
      ? 'rf-vpn'
      : 'rf-local';

  const sections = item.sections || {};

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <div className="drawer-panel" onClick={(e) => e.stopPropagation()}>
        <div className="drawer-header">
          <div>
            <h2>{item.label || item.title}</h2>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
              {item.toolId && <span className="badge">{item.toolId}</span>}
              {item.toolType && <span className="badge">{item.toolType}</span>}
              {item.rfAccess && <span className={`badge ${rfClass}`}>{item.rfAccess}</span>}
              {item.updated && <span className="badge">Обновлено: {item.updated}</span>}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              className="focus-pill"
              onClick={() => onFocusNode(isFocused ? null : item.id)}
              title="Показать в графе только связи этого узла"
            >
              <Crosshair size={14} />
              {isFocused ? 'Снять фокус' : 'Фокус на связях'}
            </button>
            <button className="icon-btn" onClick={onClose} aria-label="Закрыть">
              <X size={18} />
            </button>
          </div>
        </div>

        {item.pricing && (
          <div className="section-block">
            <h3>Стоимость</h3>
            <p>{item.pricing}</p>
          </div>
        )}

        {item.domains?.length > 0 && (
          <div className="section-block">
            <h3>Проф. области и задачи</h3>
            <div className="tags-row">
              {item.domains.map((d) => (
                <span key={d} className="tag-chip">{d}</span>
              ))}
              {item.tasks?.map((t) => (
                <button key={t} className="wiki-link-btn" onClick={() => onJump(t)}>
                  {t}
                </button>
              ))}
            </div>
          </div>
        )}

        {Object.entries(sections).map(([heading, content]) => (
          <SectionBlock key={heading} title={heading} content={content} onJump={onJump} />
        ))}

        {Object.keys(sections).length === 0 && item.body && (
          <div className="section-block">
            <h3>Описание</h3>
            {item.body.split(/\r?\n/).filter(Boolean).map((l, idx) => (
              <p key={idx}>{renderRichText(l.replace(/\*\*(.*?)\*\*/g, '$1'), onJump)}</p>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
