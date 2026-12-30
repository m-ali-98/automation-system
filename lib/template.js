// Helpers for turning stored template HTML into editor HTML.
// `{{key}}` becomes a variable span that the editor turns into a live variable node.
// `[text]` stays as plain text; the editor jumps between these fill-in slots.

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** vars: { key: { label, value } } */
export function templateToEditorHtml(html, vars = {}) {
  return String(html || '').replace(/\{\{\s*(\w+)\s*\}\}/g, (_, key) => {
    const info = vars[key] || {};
    const value = info.value ?? '';
    const label = info.label || key;
    return `<span data-variable="${esc(key)}" data-value="${esc(value)}" data-label="${esc(label)}"></span>`;
  });
}

/** Plain text of template HTML with variables resolved (for subjects and previews). */
export function resolvePlain(text, vars = {}) {
  return String(text || '').replace(/\{\{\s*(\w+)\s*\}\}/g, (_, key) => vars[key]?.value ?? '');
}

/** Preview HTML: variables shown with their current value, or [label] when empty. */
export function templatePreviewHtml(html, vars = {}) {
  return String(html || '').replace(/\{\{\s*(\w+)\s*\}\}/g, (_, key) => {
    const info = vars[key] || {};
    const text = info.value || `[${info.label || key}]`;
    return `<span class="rte-var${info.value ? '' : ' is-empty'}">${esc(text)}</span>`;
  });
}

/** Subject text from a template subject such as "موضوع: " or "اطلاعیه: {{subject}}". Empty when the template has no subject text. */
export function subjectFromTemplate(subject, vars = {}) {
  const plain = resolvePlain(subject, vars).trim();
  return plain.replace(/^[^:\n]{1,30}:\s*/, '').trim();
}
