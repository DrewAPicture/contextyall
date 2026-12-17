// Small helpers for writing the /usage pages as HTML strings.

const ENTITIES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ENTITIES[c]!);
}

/**
 * Placeholder for the API's origin in page content. It is replaced with the
 * origin of the request (escaped) when a page renders, so examples show the
 * host the reader is on.
 */
export const ORIGIN = '{{ORIGIN}}';

/** A code block. `text` is plain text; it is escaped here. */
export function code(lang: 'bash' | 'json' | 'http', text: string): string {
  const body = esc(text.replace(/^\n+|\s+$/g, ''))
    .split('\n')
    // Dim shell comments so the commands stand out.
    .map((line) => (lang === 'bash' && /^\s*#/.test(line) ? `<span class="c">${line}</span>` : line))
    .join('\n');
  return `<div class="codeblock"><div class="code-head"><span>${lang}</span></div><pre><code>${body}</code></pre></div>`;
}

export type Method = 'GET' | 'PUT' | 'DELETE';

/** An endpoint signature: method badge, path, and the permission it needs. */
export function endpoint(method: Method, path: string, scope?: 'read' | 'write' | 'none'): string {
  const needs = scope === undefined ? '' : `<span class="ep-scope">${scope === 'none' ? 'No key needed' : `Needs ${scope} permission`}</span>`;
  return `<div class="endpoint"><span class="method m-${method.toLowerCase()}">${method}</span><code class="ep-path">${esc(path).replaceAll('/', '/<wbr>')}</code>${needs}</div>`;
}

/** A method badge for use inside tables and prose. */
export function method(m: Method): string {
  return `<span class="method m-${m.toLowerCase()}">${m}</span>`;
}

/** A highlighted note. `kind` "warn" is for things that lose data or break callers. */
export function note(html: string, kind: 'note' | 'warn' = 'note'): string {
  const label = kind === 'warn' ? 'Watch out' : 'Note';
  return `<div class="callout callout-${kind}" role="note"><p class="callout-label">${label}</p>${html}</div>`;
}
