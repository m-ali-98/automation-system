'use client';

// Single-stroke icon set (24×24, currentColor). One place for every glyph used in the app.
const PATHS = {
  dashboard: <><rect x="3" y="3" width="7.5" height="9" rx="1.2" /><rect x="13.5" y="3" width="7.5" height="5" rx="1.2" /><rect x="13.5" y="11" width="7.5" height="10" rx="1.2" /><rect x="3" y="15" width="7.5" height="6" rx="1.2" /></>,
  letters: <><path d="M6 3h8l4 4v14H6z" /><path d="M14 3v4h4" /><path d="M9 12h6M9 16h6" /></>,
  inbox: <><path d="M3 13l2.5-8h13L21 13v6H3z" /><path d="M3 13h5l1.5 2.5h5L16 13h5" /></>,
  tasks: <><rect x="4" y="4" width="16" height="16" rx="2" /><path d="M8 12l3 3 5-6" /></>,
  archive: <><rect x="3" y="4" width="18" height="4" rx="1" /><path d="M5 8v12h14V8" /><path d="M10 12h4" /></>,
  bell: <><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z" /><path d="M10 20a2 2 0 0 0 4 0" /></>,
  workflow: <><circle cx="6" cy="6" r="2.5" /><circle cx="18" cy="12" r="2.5" /><circle cx="6" cy="18" r="2.5" /><path d="M8.5 6h4a3 3 0 0 1 3 3v0M8.5 18h4a3 3 0 0 0 3-3v0" /></>,
  template: <><path d="M5 3h10l4 4v14H5z" /><path d="M8 11h8M8 15h8M8 7h4" /></>,
  numbering: <><path d="M4 8h16M4 16h16" /><path d="M10 4l-2 16M16 4l-2 16" /></>,
  users: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0" /><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6.5 6.5 0 0 1 3.5 6" /></>,
  reports: <><path d="M4 20V4" /><path d="M4 20h16" /><rect x="7" y="11" width="3" height="6" /><rect x="12" y="7" width="3" height="10" /><rect x="17" y="13" width="2" height="4" /></>,
  audit: <><circle cx="11" cy="11" r="6.5" /><path d="M16 16l5 5" /><path d="M8 11h6" /></>,
  search: <><circle cx="11" cy="11" r="6.5" /><path d="M16 16l5 5" /></>,
  logout: <><path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4" /><path d="M10 8l-4 4 4 4M6 12h10" /></>,
  user: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
  lock: <><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></>,
  arrow: <><path d="M5 12h14M13 6l6 6-6 6" /></>,
  plus: <><path d="M12 5v14M5 12h14" /></>,
  check: <><path d="M5 12.5l4.5 4.5L19 7.5" /></>,
  quote: <><path d="M5 17v-4.5c0-3 1.5-5 4-5.5M5 11.5h4v5.5H5z" /><path d="M14 17v-4.5c0-3 1.5-5 4-5.5M14 11.5h4v5.5h-4z" /></>,
  listUl: <><circle cx="4.5" cy="7" r="1" /><circle cx="4.5" cy="12" r="1" /><circle cx="4.5" cy="17" r="1" /><path d="M9 7h11M9 12h11M9 17h11" /></>,
  listOl: <><path d="M10 7h10M10 12h10M10 17h10" /><path d="M3.5 5.5L5 4.8V10M3 14.2c0-1 .8-1.7 1.8-1.7s1.7.6 1.7 1.5c0 1.4-3.5 2.2-3.5 4h3.6" /></>,
  alignStart: <><path d="M4 6h16M4 10h10M4 14h16M4 18h10" /></>,
  alignCenter: <><path d="M4 6h16M7 10h10M4 14h16M7 18h10" /></>,
  alignEnd: <><path d="M4 6h16M10 10h10M4 14h16M10 18h10" /></>,
  alignJustify: <><path d="M4 6h16M4 10h16M4 14h16M4 18h16" /></>,
  link: <><path d="M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1" /><path d="M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1" /></>,
  unlink: <><path d="M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1" /><path d="M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1" /><path d="M3 3l18 18" /></>,
  highlight: <><path d="M9 11l-5 5 4 4 5-5" /><path d="M14 4l6 6-8 8-6-6z" /></>,
  table: <><rect x="3" y="4" width="18" height="16" rx="1.5" /><path d="M3 10h18M3 15h18M9 4v16" /></>,
  rule: <><path d="M3 12h18" /><circle cx="6" cy="12" r="0.8" /><circle cx="12" cy="12" r="0.8" /><circle cx="18" cy="12" r="0.8" /></>,
  undo: <><path d="M9 14L4 9l5-5" /><path d="M4 9h10a6 6 0 0 1 0 12h-3" /></>,
  redo: <><path d="M15 14l5-5-5-5" /><path d="M20 9H10a6 6 0 0 0 0 12h3" /></>,
  eraser: <><path d="M7 20h10" /><path d="M5.5 14.5l7-7a2 2 0 0 1 2.8 0l3.2 3.2a2 2 0 0 1 0 2.8L13 19H8.5z" /></>,
  rowAdd: <><rect x="3" y="4" width="18" height="16" rx="1.5" /><path d="M3 10h18M3 15h18" /><path d="M12 16v-2" /></>,
  colAdd: <><rect x="3" y="4" width="18" height="16" rx="1.5" /><path d="M9 4v16M15 4v16" /></>,
  trash: <><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" /></>,
  x: <><path d="M6 6l12 12M18 6L6 18" /></>,
};

export default function Icon({ name, size = 18, className = '', title }) {
  const body = PATHS[name];
  if (!body) return null;
  return (
    <svg
      className={`icon ${className}`}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden={title ? undefined : 'true'}
      role={title ? 'img' : undefined}
      focusable="false"
    >
      {title && <title>{title}</title>}
      {body}
    </svg>
  );
}
