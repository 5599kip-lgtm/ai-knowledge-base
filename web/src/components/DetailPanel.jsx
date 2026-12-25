import React, { useState } from 'react';
import { X, Crosshair, Copy, Check } from 'lucide-react';
import { MarkdownContent } from '../utils/markdown.jsx';

function buildCopyText(item) {
  const lines = [`# ${item.label || item.title}`];
  const metaParts = [];
  if (item.toolId) metaParts.push(`ID: ${item.toolId}`);
  if (item.toolType) metaParts.push(`Тип: ${item.toolType}`);
  if (item.rfAccess) metaParts.push(`Доступ РФ: ${item.rfAccess}`);
  if (item.pricing) metaParts.push(`Стоимость: ${item.pricing}`);
  if (item.date) metaParts.push(`Дата: ${item.date}`);
  if (item.status) metaParts.push(`Статус: ${item.status}`);
  if (metaParts.length > 0) {
    lines.push('', metaParts.join(' | '));
  }

  const sections = item.sections || {};
  const entries = Object.entries(sections);
  if (entries.length > 0) {
    for (const [heading, content] of entries) {
      lines.push('', `## ${heading}`, content);
    }
  } else if (item.body) {
    lines.push('', item.body);
  }
  return lines.join('\n');
}

export default function DetailPanel({ item, onClose, onJump, onFocusNode, isFocused }) {
  const [copied, setCopied] = useState(false);

  if (!item) return null;

  const rfClass =
    item.rfAccess === 'Без VPN'
      ? 'rf-ok'
      : item.rfAccess === 'Нужен VPN'
      ? 'rf-vpn'
      : 'rf-local';

  const sections = item.sections || {};

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(buildCopyText(item));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback if clipboard API is unavailable
    }
  };

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <div className="drawer-panel" onClick={(e) => e.stopPropagation()}>
        <div className="drawer-header">
          <div>
            <h2>{item.label || item.title}</h2>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
              {item.toolId && <span className="badge">{item.toolId}</span>}
              {item.kind === 'project' && item.id && <span className="badge">{item.id}</span>}
              {item.toolType && <span className="badge">{item.toolType}</span>}
              {item.rfAccess && <span className={`badge ${rfClass}`}>{item.rfAccess}</span>}
              {item.status && <span className="badge">{item.status}</span>}
              {item.date && <span className="badge">{item.date}</span>}
              {item.updated && <span className="badge">Обновлено: {item.updated}</span>}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
            <button
              className="reset-btn"
              onClick={handleCopy}
              title="Копировать инструкцию / карточку в Markdown"
            >
              {copied ? <Check size={14} /> : <Copy size={14} />}
              {copied ? 'Скопировано' : 'Копировать'}
            </button>
            {item.kind !== 'project' && (
              <button
                className="focus-pill"
                onClick={() => onFocusNode(isFocused ? null : item.id)}
                title="Показать в графе только связи этого узла"
              >
                <Crosshair size={14} />
                {isFocused ? 'Снять фокус' : 'Фокус на связях'}
              </button>
            )}
            <button className="icon-btn" onClick={onClose} aria-label="Закрыть">
              <X size={18} />
            </button>
          </div>
        </div>

        {item.pricing && (
          <div className="section-block">
            <h3>Стоимость</h3>
            <MarkdownContent content={item.pricing} onJump={onJump} />
          </div>
        )}

        {(item.category || item.secondaryCategory) && (
          <div className="section-block">
            <h3>Категории</h3>
            <div className="tags-row">
              {[item.category, item.secondaryCategory].filter(Boolean).map((c) => (
                <button key={c} className="wiki-link-btn" onClick={() => onJump(c)}>
                  {c}
                </button>
              ))}
            </div>
          </div>
        )}

        {(item.domains?.length > 0 || item.tasks?.length > 0) && (
          <div className="section-block">
            <h3>Проф. области и задачи</h3>
            <div className="tags-row">
              {item.domains?.map((d) => (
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

        {item.toolsUsed?.length > 0 && (
          <div className="section-block">
            <h3>Используемые инструменты</h3>
            <div className="tags-row">
              {item.toolsUsed.map((t) => (
                <button key={t} className="wiki-link-btn" onClick={() => onJump(t)}>
                  {t}
                </button>
              ))}
            </div>
          </div>
        )}

        {Object.entries(sections).map(([heading, content]) => (
          <div key={heading} className="section-block">
            <h3>{heading}</h3>
            <MarkdownContent content={content} onJump={onJump} />
          </div>
        ))}

        {Object.keys(sections).length === 0 && item.body && (
          <div className="section-block">
            <h3>Описание</h3>
            <MarkdownContent content={item.body} onJump={onJump} />
          </div>
        )}
      </div>
    </div>
  );
}
