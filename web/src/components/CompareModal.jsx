import React from 'react';
import { X, ExternalLink, Trash2 } from 'lucide-react';
import { MarkdownContent } from '../utils/markdown.jsx';

const COMPARE_ROWS = [
  {
    key: 'pricing',
    label: 'Стоимость',
    getValue: (t) => t.pricing || '—',
  },
  {
    key: 'rfAccess',
    label: 'Доступ РФ',
    getValue: (t) => t.rfAccess || '—',
    isRfBadge: true,
  },
  {
    key: 'toolType',
    label: 'Тип',
    getValue: (t) => t.toolType || '—',
  },
  {
    key: 'io',
    label: 'Вход/Выход',
    getValue: (t) => t.sections?.['Входные и выходные данные'] || '—',
    isMarkdown: true,
  },
  {
    key: 'triggers',
    label: 'Триггеры',
    getValue: (t) => t.sections?.['Когда использовать (Триггеры)'] || '—',
    isMarkdown: true,
  },
  {
    key: 'limits',
    label: 'Анти-паттерны и лимиты',
    getValue: (t) => t.sections?.['Когда НЕ использовать (Анти-паттерны и лимиты)'] || '—',
    isMarkdown: true,
  },
];

export default function CompareModal({ tools, onClose, onRemove, onOpenTool }) {
  if (!tools || tools.length < 2) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="compare-modal" onClick={(e) => e.stopPropagation()}>
        <div className="compare-modal-header">
          <div>
            <h2>Сравнение инструментов ({tools.length})</h2>
            <p className="compare-subtitle">Ключевые параметры, ограничения и доступность из РФ</p>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Закрыть сравнение">
            <X size={18} />
          </button>
        </div>

        <div className="compare-table-wrap">
          <table className="compare-table">
            <thead>
              <tr>
                <th className="compare-field-col">Параметр</th>
                {tools.map((t) => (
                  <th key={t.id} className="compare-tool-col">
                    <div className="compare-tool-head">
                      <div>
                        <div className="compare-tool-name">{t.slug}</div>
                        <span className="badge">{t.id}</span>
                      </div>
                      <div style={{ display: 'flex', gap: 4 }}>
                        <button
                          className="icon-btn"
                          style={{ width: 28, height: 28 }}
                          onClick={() => {
                            onClose();
                            onOpenTool(t.slug);
                          }}
                          title="Открыть карточку"
                        >
                          <ExternalLink size={13} />
                        </button>
                        <button
                          className="icon-btn"
                          style={{ width: 28, height: 28 }}
                          onClick={() => onRemove(t.id)}
                          title="Убрать из сравнения"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {COMPARE_ROWS.map((row) => (
                <tr key={row.key}>
                  <td className="compare-field-cell">{row.label}</td>
                  {tools.map((t) => {
                    const val = row.getValue(t);
                    const rfClass =
                      t.rfAccess === 'Без VPN'
                        ? 'rf-ok'
                        : t.rfAccess === 'Нужен VPN'
                        ? 'rf-vpn'
                        : 'rf-local';
                    return (
                      <td key={`${t.id}-${row.key}`} className="compare-val-cell">
                        {row.isRfBadge ? (
                          <span className={`badge ${rfClass}`}>{val}</span>
                        ) : row.isMarkdown ? (
                          <MarkdownContent
                            content={val}
                            onJump={(slug) => {
                              onClose();
                              onOpenTool(slug);
                            }}
                          />
                        ) : (
                          <span>{val}</span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
