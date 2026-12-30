'use client';

import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import Icon from './Icon';
import { TYPE } from '../lib/labels';
import { templatePreviewHtml, resolvePlain } from '../lib/template';
import { sanitizeHtml } from '../lib/sanitize';
import { toFa } from '../lib/format';

/**
 * Template chooser: search, live preview with the letter's current variable
 * values, and a choice between replacing the body or inserting at the cursor.
 */
export default function TemplatePicker({ templates, loading, error, vars, onPick, onClose }) {
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState(null);
  const [mode, setMode] = useState('insert');

  const list = useMemo(() => {
    const q = query.trim();
    return (templates || []).filter(t => !q || [t.name, t.code, TYPE[t.type]].some(x => String(x || '').includes(q)));
  }, [templates, query]);

  const selected = list.find(t => t.id === selectedId) || list[0] || null;

  useEffect(() => {
    const onKey = e => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const varMap = useMemo(() => Object.fromEntries((vars || []).map(v => [v.key, v])), [vars]);

  const dialog = (
    <div className="tpl-overlay" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="tpl-dialog" role="dialog" aria-modal="true" aria-label="انتخاب قالب">
        <div className="tpl-head">
          <div className="tpl-title">قالب‌های مکاتبه</div>
          <input
            className="input tpl-search"
            placeholder="جستجوی نام، کد یا نوع"
            value={query}
            onChange={e => setQuery(e.target.value)}
            aria-label="جستجوی قالب"
            autoFocus
          />
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} aria-label="بستن"><Icon name="x" size={16} /></button>
        </div>

        <div className="tpl-split">
          <div className="tpl-list" role="listbox" aria-label="فهرست قالب‌ها">
            {loading && <div className="tpl-empty">در حال بارگذاری…</div>}
            {error && <div className="tpl-empty is-error">{error.message || 'بارگذاری قالب‌ها ناموفق بود.'}</div>}
            {!loading && !error && list.length === 0 && <div className="tpl-empty">قالبی پیدا نشد.</div>}
            {list.map(t => (
              <button
                key={t.id}
                type="button"
                role="option"
                aria-selected={selected?.id === t.id}
                className="tpl-item"
                onClick={() => setSelectedId(t.id)}
                onDoubleClick={() => onPick(t, mode)}
              >
                <span className="tpl-item-name">{t.name}</span>
                <span className="tpl-item-meta">{TYPE[t.type] || 'عمومی'} · {t.code}</span>
              </button>
            ))}
          </div>

          <div className="tpl-preview-pane">
            {selected ? (
              <>
                <div className="tpl-preview-head">
                  <div className="tpl-preview-name">{selected.name}</div>
                  {selected.subject && (
                    <div className="tpl-preview-subject">
                      موضوع: {resolvePlain(selected.subject.replace(/^\s*موضوع\s*:\s*/, ''), varMap) || '—'}
                    </div>
                  )}
                  <div className="tpl-preview-count">{toFa(countVars(selected.content))} متغیر · {toFa(countSlots(selected.content))} جای خالی</div>
                </div>
                <div className="tpl-preview" dir="rtl" dangerouslySetInnerHTML={{ __html: sanitizeHtml(templatePreviewHtml(selected.content, varMap)) }} />
              </>
            ) : (
              <div className="tpl-empty">یک قالب را انتخاب کنید.</div>
            )}
          </div>
        </div>

        <div className="tpl-foot">
          <div className="tpl-modes" role="radiogroup" aria-label="روش درج">
            <label className={`tpl-mode ${mode === 'insert' ? 'is-on' : ''}`}>
              <input type="radio" name="tpl-mode" checked={mode === 'insert'} onChange={() => setMode('insert')} />
              درج در محل نشانگر
            </label>
            <label className={`tpl-mode ${mode === 'replace' ? 'is-on' : ''}`}>
              <input type="radio" name="tpl-mode" checked={mode === 'replace'} onChange={() => setMode('replace')} />
              جایگزینی کل متن
            </label>
          </div>
          <div className="row">
            <button type="button" className="btn btn-ghost" onClick={onClose}>انصراف</button>
            <button type="button" className="btn btn-primary" disabled={!selected} onClick={() => selected && onPick(selected, mode)}>
              درج قالب
            </button>
          </div>
        </div>
      </div>
    </div>
  );
  // Portal: an ancestor with a transform would otherwise trap the fixed overlay.
  return typeof document === 'undefined' ? null : createPortal(dialog, document.body);
}

function countVars(html) {
  return (String(html || '').match(/\{\{\s*\w+\s*\}\}/g) || []).length;
}

function countSlots(html) {
  return (String(html || '').replace(/<[^>]+>/g, '').match(/\[[^\[\]\n]{1,80}\]/g) || []).length;
}
