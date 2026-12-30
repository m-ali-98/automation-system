// Removes active content from rich-text letter bodies before they are rendered.
// Scripts, embedded frames, event handlers and javascript: URLs are stripped.

const DROP_WITH_CONTENT = /<(script|style|iframe|object|embed|applet|form|svg|math)\b[\s\S]*?<\/\1\s*>/gi;
const DROP_VOID = /<\/?(script|style|iframe|object|embed|applet|link|meta|base|form|input|button|textarea|select)\b[^>]*>/gi;
const EVENT_ATTR = /\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi;
const JS_URL = /\s+(href|src|xlink:href|formaction)\s*=\s*(?:"\s*javascript:[^"]*"|'\s*javascript:[^']*'|javascript:[^\s>]+)/gi;

export function sanitizeHtml(html) {
  let out = String(html || '');
  for (let i = 0; i < 3; i++) {
    const before = out;
    out = out.replace(DROP_WITH_CONTENT, '').replace(DROP_VOID, '').replace(EVENT_ATTR, '').replace(JS_URL, '');
    if (out === before) break;
  }
  return out;
}
