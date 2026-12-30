'use client';

import { forwardRef, useImperativeHandle, useState } from 'react';
import { EditorContent, useEditor, useEditorState } from '@tiptap/react';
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

function buildExtensions() {
  return [
    StarterKit.configure({
      heading: { levels: [1, 2, 3] },
      link: { openOnClick: false, autolink: true, HTMLAttributes: { rel: 'noopener noreferrer' } },
    }),
    TextAlign.configure({ types: ['heading', 'paragraph'] }),
    Placeholder.configure({ placeholder: 'متن مکاتبه را بنویسید…' }),
    CharacterCount,
    Highlight.configure({ multicolor: false }),
    Subscript,
    Superscript,
    Table.configure({ resizable: false }),
    TableRow,
    TableHeader,
    TableCell,
  ];
}

/**
 * Rich-text body editor for letters. Writes to a sheet of paper, keeps the
 * toolbar state in sync, and exposes an imperative API to the parent form.
 */
const RichEditor = forwardRef(function RichEditor({ initialHTML = '' }, ref) {
  const editor = useEditor({
    extensions: buildExtensions(),
    content: initialHTML,
    immediatelyRender: false,
    editorProps: {
      attributes: { class: 'rte-content', dir: 'rtl', lang: 'fa', spellcheck: 'true' },
    },
  });

  useImperativeHandle(ref, () => ({
    getHTML: () => editor?.getHTML() || '',
    getText: () => editor?.getText() || '',
    setHTML: html => editor?.commands.setContent(html, { emitUpdate: false }),
    insertText: text => editor?.chain().focus().insertContent(text).run(),
  }), [editor]);

  if (!editor) return <div className="rte rte-loading" aria-busy="true" />;
  return <Editor editor={editor} />;
});

export default RichEditor;

function Editor({ editor }) {
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkHref, setLinkHref] = useState('');

  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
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
    }),
  });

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
        <div className="rte-group">
          <Tool label="پیوند" title="افزودن یا ویرایش پیوند" active={s.link} onClick={openLink}><Icon name="link" size={17} /></Tool>
          {s.link && <Tool label="حذف پیوند" onClick={() => chain().extendMarkRange('link').unsetLink().run()}><Icon name="unlink" size={17} /></Tool>}
          <Tool label="جدول" active={s.table} onClick={() => chain().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}><Icon name="table" size={17} /></Tool>
        </div>
        {s.table && (
          <div className="rte-group rte-table-tools">
            <Tool label="افزودن ردیف" onClick={() => chain().addRowAfter().run()}><Icon name="rowAdd" size={17} /></Tool>
            <Tool label="افزودن ستون" onClick={() => chain().addColumnAfter().run()}><Icon name="colAdd" size={17} /></Tool>
            <Tool label="حذف ستون" onClick={() => chain().deleteColumn().run()}>−col</Tool>
            <Tool label="حذف ردیف" onClick={() => chain().deleteRow().run()}>−row</Tool>
            <Tool label="حذف جدول" onClick={() => chain().deleteTable().run()}><Icon name="trash" size={17} /></Tool>
          </div>
        )}
        <div className="rte-group rte-end">
          <Tool label="پاک‌سازی قالب" onClick={() => chain().unsetAllMarks().clearNodes().run()}><Icon name="eraser" size={17} /></Tool>
          <Tool label="بازگردانی" disabled={!s.canUndo} onClick={() => chain().undo().run()}><Icon name="undo" size={17} /></Tool>
          <Tool label="انجام مجدد" disabled={!s.canRedo} onClick={() => chain().redo().run()}><Icon name="redo" size={17} /></Tool>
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
      </div>
    </div>
  );
}
