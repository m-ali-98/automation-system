'use client';

import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { EditorContent, useEditor, useEditorState } from '@tiptap/react';
import { Node, InputRule, mergeAttributes } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import TextAlign from '@tiptap/extension-text-align';
import Placeholder from '@tiptap/extension-placeholder';
import CharacterCount from '@tiptap/extension-character-count';
import Highlight from '@tiptap/extension-highlight';
import Subscript from '@tiptap/extension-subscript';
import Superscript from '@tiptap/extension-superscript';
import { Table, TableCell, TableHeader, TableRow } from '@tiptap/extension-table';
import Icon from './Icon';
import { toFa } from '../lib/format';
import { templateToEditorHtml } from '../lib/template';

const SLOT_RE = /\[[^\[\]\n]{1,80}\]/g;

function variableText(attrs) {
  return attrs.value || `[${attrs.label || attrs.key}]`;
}

/** Live variable chip. Stores the key and the last known value, so it can be refreshed. */
const Variable = Node.create({
  name: 'variable',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,

  addOptions() {
    return { resolve: () => ({ value: '', label: '' }) };
  },

  addAttributes() {
    return {
      key: { default: '' },
      value: { default: '' },
      label: { default: '' },
    };
  },

  parseHTML() {
    return [{
      tag: 'span[data-variable]',
      getAttrs: el => ({
        key: el.getAttribute('data-variable') || '',
        value: el.getAttribute('data-value') || '',
        label: el.getAttribute('data-label') || el.getAttribute('data-variable') || '',
      }),
    }];
  },

  renderHTML({ node, HTMLAttributes }) {
    const empty = !node.attrs.value;
    return ['span', mergeAttributes(HTMLAttributes, {
      'data-variable': node.attrs.key,
      'data-value': node.attrs.value,
      'data-label': node.attrs.label,
      class: empty ? 'rte-var is-empty' : 'rte-var',
    }), variableText(node.attrs)];
  },

  renderText({ node }) {
    return variableText(node.attrs);
  },

  addInputRules() {
    // Typing {{key}} turns it into a live variable chip.
    return [new InputRule({
      find: /\{\{(\w+)\}\}$/,
      handler: ({ state, range, match }) => {
        const key = match[1];
        const info = this.options.resolve(key);
        const node = state.schema.nodes.variable.create({ key, value: info.value, label: info.label });
        state.tr.replaceWith(range.from, range.to, node);
      },
    })];
  },
});

function buildExtensions(resolve) {
  return [
    StarterKit.configure({
      heading: { levels: [1, 2, 3] },
      link: { openOnClick: false, autolink: true, HTMLAttributes: { rel: 'noopener noreferrer' } },
    }),
    TextAlign.configure({ types: ['heading', 'paragraph'] }),
    Placeholder.configure({ placeholder: 'متن مکاتبه را بنویسید یا از قالب شروع کنید…' }),
    CharacterCount,
    Highlight.configure({ multicolor: false }),
    Subscript,
    Superscript,
    Table.configure({ resizable: false }),
    TableRow,
    TableHeader,
    TableCell,
    Variable.configure({ resolve }),
  ];
}

/** Walks the document and returns variable nodes plus fill-in slot positions. */
function scanDoc(doc) {
  const variables = [];
  let slots = 0;
  doc.descendants(node => {
    if (node.type.name === 'variable') variables.push(node);
    if (node.isText && node.text) {
      const m = node.text.match(SLOT_RE);
      if (m) slots += m.length;
    }
  });
  return { variables, slots };
}

function refreshVariables(editor, map) {
  const { state } = editor;
  const tr = state.tr;
  let changed = false;
  state.doc.descendants((node, pos) => {
    if (node.type.name !== 'variable') return;
    const info = map[node.attrs.key];
    if (!info) return;
    const value = info.value || '';
    const label = info.label || node.attrs.label;
    if (value !== node.attrs.value || label !== node.attrs.label) {
      tr.setNodeMarkup(pos, undefined, { ...node.attrs, value, label });
      changed = true;
    }
  });
  if (changed) {
    tr.setMeta('addToHistory', false);
    editor.view.dispatch(tr);
  }
}

/**
 * Rich-text body editor for letters. Owns variable chips, fill-in slots and
 * the template insertion path. The parent passes the current variable values.
 */
const RichEditor = forwardRef(function RichEditor({ initialHTML = '', variables = [] }, ref) {
  const varsRef = useRef({});
  varsRef.current = toMap(variables);

  const editor = useEditor({
    extensions: buildExtensions(key => {
      const info = varsRef.current[key];
      return { value: info?.value || '', label: info?.label || key };
    }),
    content: initialHTML,
    immediatelyRender: false,
    editorProps: {
      attributes: { class: 'rte-content', dir: 'rtl', lang: 'fa', spellcheck: 'true' },
    },
  });

  useEffect(() => {
    if (editor) refreshVariables(editor, varsRef.current);
  }, [editor, variables]);

  useImperativeHandle(ref, () => ({
    getHTML: () => editor?.getHTML() || '',
    getText: () => editor?.getText() || '',
    isEmpty: () => !editor || editor.isEmpty || editor.getText().trim() === '',
    setHTML: html => editor?.commands.setContent(html, { emitUpdate: false }),
    insertText: text => editor?.chain().focus().insertContent(text).run(),
    insertVariable: key => {
      const info = varsRef.current[key] || { label: key, value: '' };
      editor?.chain().focus().insertContent({
        type: 'variable',
        attrs: { key, value: info.value || '', label: info.label || key },
      }).insertContent(' ').run();
    },
    /** mode: 'replace' overwrites the body, 'insert' adds at the cursor. */
    insertTemplate: (html, mode = 'insert') => {
      if (!editor) return;
      const resolved = templateToEditorHtml(html, varsRef.current);
      if (mode === 'replace') editor.chain().focus().setContent(resolved, { emitUpdate: true }).run();
      else editor.chain().focus().insertContent(resolved).run();
    },
    selectNextSlot: () => {
      if (!editor) return false;
      const slots = [];
      editor.state.doc.descendants((node, pos) => {
        if (!node.isText || !node.text) return;
        for (const m of node.text.matchAll(SLOT_RE)) slots.push({ from: pos + m.index, to: pos + m.index + m[0].length });
      });
      if (!slots.length) return false;
      const after = editor.state.selection.to;
      const next = slots.find(s => s.from >= after) || slots[0];
      editor.chain().focus().setTextSelection({ from: next.from, to: next.to }).scrollIntoView().run();
      return true;
    },
  }), [editor]);

  if (!editor) return <div className="rte rte-loading" aria-busy="true" />;
  return <Editor editor={editor} variables={variables} />;
});

export default RichEditor;

function toMap(list) {
  const map = {};
  for (const v of list || []) map[v.key] = { label: v.label, value: v.value };
  return map;
}

function Editor({ editor, variables }) {
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkHref, setLinkHref] = useState('');
  const [varOpen, setVarOpen] = useState(false);
  const varWrap = useRef(null);

  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => {
      const { variables: vars, slots } = scanDoc(e.state.doc);
      return {
        bold: e.isActive('bold'),
        italic: e.isActive('italic'),
        underline: e.isActive('underline'),
        strike: e.isActive('strike'),
        sub: e.isActive('subscript'),
        sup: e.isActive('superscript'),
        highlight: e.isActive('highlight'),
        h1: e.isActive('heading', { level: 1 }),
        h2: e.isActive('heading', { level: 2 }),
        h3: e.isActive('heading', { level: 3 }),
        para: e.isActive('paragraph'),
        bullet: e.isActive('bulletList'),
        ordered: e.isActive('orderedList'),
        quote: e.isActive('blockquote'),
        link: e.isActive('link'),
        table: e.isActive('table'),
        alignStart: e.isActive({ textAlign: 'right' }),
        alignCenter: e.isActive({ textAlign: 'center' }),
        alignEnd: e.isActive({ textAlign: 'left' }),
        alignJustify: e.isActive({ textAlign: 'justify' }),
        canUndo: e.can().undo(),
        canRedo: e.can().redo(),
        words: e.storage.characterCount?.words?.() ?? 0,
        chars: e.storage.characterCount?.characters?.() ?? 0,
        slots,
        missing: vars.filter(n => !n.attrs.value).length,
      };
    },
  });

  // Close the variable menu on outside click or Escape.
  useEffect(() => {
    if (!varOpen) return;
    const onDown = e => { if (varWrap.current && !varWrap.current.contains(e.target)) setVarOpen(false); };
    const onKey = e => { if (e.key === 'Escape') setVarOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [varOpen]);

  const chain = () => editor.chain().focus();

  function openLink() {
    setLinkHref(editor.getAttributes('link').href || '');
    setLinkOpen(true);
  }

  function applyLink(e) {
    e?.preventDefault?.();
    const href = linkHref.trim();
    if (!href) { chain().extendMarkRange('link').unsetLink().run(); }
    else { chain().extendMarkRange('link').setLink({ href: /^(https?:|mailto:)/i.test(href) ? href : `https://${href}` }).run(); }
    setLinkOpen(false);
  }

  function pickVariable(key) {
    const v = variables.find(x => x.key === key);
    editor.chain().focus().insertContent({
      type: 'variable',
      attrs: { key, value: v?.value || '', label: v?.label || key },
    }).insertContent(' ').run();
    setVarOpen(false);
  }

  function nextSlot() {
    if (!s.slots) return;
    const { state } = editor;
    const slots = [];
    state.doc.descendants((node, pos) => {
      if (!node.isText || !node.text) return;
      for (const m of node.text.matchAll(SLOT_RE)) slots.push({ from: pos + m.index, to: pos + m.index + m[0].length });
    });
    const after = state.selection.to;
    const next = slots.find(x => x.from >= after) || slots[0];
    chain().setTextSelection({ from: next.from, to: next.to }).scrollIntoView().run();
  }

  const groups = [...new Set(variables.map(v => v.group))].map(g => ({
    name: g,
    items: variables.filter(v => v.group === g),
  }));

  const Tool = ({ label, title, active, disabled, onClick, children }) => (
    <button
      type="button"
      className="rte-tool"
      title={title || label}
      aria-label={label}
      aria-pressed={active === undefined ? undefined : !!active}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </button>
  );

  return (
    <div className="rte">
      <div className="rte-bar" role="toolbar" aria-label="ابزار متن">
        <div className="rte-row">
        <div className="rte-group">
          <Tool label="پاراگراف" active={s.para} onClick={() => chain().setParagraph().run()}>¶</Tool>
          <Tool label="عنوان ۱" title="عنوان بزرگ" active={s.h1} onClick={() => chain().toggleHeading({ level: 1 }).run()}>H1</Tool>
          <Tool label="عنوان ۲" active={s.h2} onClick={() => chain().toggleHeading({ level: 2 }).run()}>H2</Tool>
          <Tool label="عنوان ۳" active={s.h3} onClick={() => chain().toggleHeading({ level: 3 }).run()}>H3</Tool>
        </div>
        <div className="rte-group">
          <Tool label="ضخیم" title="ضخیم (Ctrl+B)" active={s.bold} onClick={() => chain().toggleBold().run()}><b>B</b></Tool>
          <Tool label="مورب" title="مورب (Ctrl+I)" active={s.italic} onClick={() => chain().toggleItalic().run()}><i>I</i></Tool>
          <Tool label="زیرخط" title="زیرخط (Ctrl+U)" active={s.underline} onClick={() => chain().toggleUnderline().run()}><u>U</u></Tool>
          <Tool label="خط‌خورده" active={s.strike} onClick={() => chain().toggleStrike().run()}><s>S</s></Tool>
          <Tool label="هایلایت" active={s.highlight} onClick={() => chain().toggleHighlight().run()}><Icon name="highlight" size={16} /></Tool>
          <Tool label="زیرنویس" active={s.sub} onClick={() => chain().toggleSubscript().run()}>x₂</Tool>
          <Tool label="بالانویس" active={s.sup} onClick={() => chain().toggleSuperscript().run()}>x²</Tool>
        </div>
        <div className="rte-group">
          <Tool label="فهرست نقطه‌ای" active={s.bullet} onClick={() => chain().toggleBulletList().run()}><Icon name="listUl" size={17} /></Tool>
          <Tool label="فهرست شماره‌دار" active={s.ordered} onClick={() => chain().toggleOrderedList().run()}><Icon name="listOl" size={17} /></Tool>
          <Tool label="نقل قول" active={s.quote} onClick={() => chain().toggleBlockquote().run()}><Icon name="quote" size={17} /></Tool>
          <Tool label="خط جداکننده" onClick={() => chain().setHorizontalRule().run()}><Icon name="rule" size={17} /></Tool>
        </div>
        <div className="rte-group">
          <Tool label="راست‌چین" active={s.alignStart} onClick={() => chain().setTextAlign('right').run()}><Icon name="alignStart" size={17} /></Tool>
          <Tool label="وسط‌چین" active={s.alignCenter} onClick={() => chain().setTextAlign('center').run()}><Icon name="alignCenter" size={17} /></Tool>
          <Tool label="چپ‌چین" active={s.alignEnd} onClick={() => chain().setTextAlign('left').run()}><Icon name="alignEnd" size={17} /></Tool>
          <Tool label="تراز دوطرفه" active={s.alignJustify} onClick={() => chain().setTextAlign('justify').run()}><Icon name="alignJustify" size={17} /></Tool>
        </div>
        </div>
        <div className="rte-row">
        <div className="rte-group">
          <Tool label="پیوند" title="افزودن یا ویرایش پیوند" active={s.link} onClick={openLink}><Icon name="link" size={17} /></Tool>
          {s.link && <Tool label="حذف پیوند" onClick={() => chain().extendMarkRange('link').unsetLink().run()}><Icon name="unlink" size={17} /></Tool>}
          <Tool label="جدول" active={s.table} onClick={() => chain().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}><Icon name="table" size={17} /></Tool>
        </div>
        {s.table && (
          <div className="rte-group rte-table-tools">
            <Tool label="افزودن ردیف" onClick={() => chain().addRowAfter().run()}><Icon name="rowAdd" size={17} /></Tool>
            <Tool label="افزودن ستون" onClick={() => chain().addColumnAfter().run()}><Icon name="colAdd" size={17} /></Tool>
            <Tool label="حذف ستون" onClick={() => chain().deleteColumn().run()}>−ستون</Tool>
            <Tool label="حذف ردیف" onClick={() => chain().deleteRow().run()}>−ردیف</Tool>
            <Tool label="حذف جدول" onClick={() => chain().deleteTable().run()}><Icon name="trash" size={17} /></Tool>
          </div>
        )}
        <div className="rte-group rte-insert">
          <div className="rte-menu-wrap" ref={varWrap}>
            <Tool label="درج متغیر" title="درج متغیر (یا {{کلید}} را تایپ کنید)" active={varOpen} onClick={() => setVarOpen(o => !o)}>
              <span className="rte-glyph" aria-hidden="true">{'{ }'}</span>
              <span className="rte-tool-text">متغیر</span>
            </Tool>
            {varOpen && (
              <div className="rte-menu" role="menu" aria-label="متغیرها">
                {groups.map(g => (
                  <div key={g.name} className="rte-menu-group">
                    <div className="rte-menu-h">{g.name}</div>
                    {g.items.map(v => (
                      <button key={v.key} type="button" role="menuitem" className="rte-menu-item" onClick={() => pickVariable(v.key)}>
                        <span>{v.label}</span>
                        <small className={v.value ? '' : 'is-empty'}>{v.value || 'بدون مقدار'}</small>
                      </button>
                    ))}
                  </div>
                ))}
              </div>
            )}
          </div>
          <Tool label="جای خالی بعدی" title="رفتن به جای خالی بعدی در متن ([…])" disabled={!s.slots} onClick={nextSlot}>
            <span className="rte-glyph" aria-hidden="true">[ ]</span>
            <span className="rte-tool-text">جای خالی{s.slots ? ` (${toFa(s.slots)})` : ''}</span>
          </Tool>
        </div>
        <div className="rte-group rte-end">
          <Tool label="پاک‌سازی قالب" onClick={() => chain().unsetAllMarks().clearNodes().run()}><Icon name="eraser" size={17} /></Tool>
          <Tool label="بازگردانی" disabled={!s.canUndo} onClick={() => chain().undo().run()}><Icon name="undo" size={17} /></Tool>
          <Tool label="انجام مجدد" disabled={!s.canRedo} onClick={() => chain().redo().run()}><Icon name="redo" size={17} /></Tool>
        </div>
        </div>
        {linkOpen && (
          <div className="rte-link" role="group" aria-label="پیوند">
            <Icon name="link" size={16} />
            <input
              className="input"
              dir="ltr"
              autoFocus
              placeholder="https://"
              value={linkHref}
              onChange={e => setLinkHref(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') applyLink(e); if (e.key === 'Escape') { e.preventDefault(); setLinkOpen(false); } }}
              aria-label="نشانی پیوند"
            />
            <button className="btn btn-primary btn-sm" type="button" onClick={applyLink}>ثبت</button>
            <button className="btn btn-ghost btn-sm" type="button" onClick={() => setLinkOpen(false)}>بستن</button>
          </div>
        )}
      </div>

      <div className="rte-desk">
        <div className="rte-page">
          <EditorContent editor={editor} />
        </div>
      </div>

      <div className="rte-foot">
        <span>{toFa(s.words)} واژه</span>
        <span>{toFa(s.chars)} نویسه</span>
        {s.slots > 0 && <span>{toFa(s.slots)} جای خالی</span>}
        {s.missing > 0 && <span className="rte-warn">{toFa(s.missing)} متغیر بدون مقدار</span>}
      </div>
    </div>
  );
}
