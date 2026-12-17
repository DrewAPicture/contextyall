import { categories, type Category, type Page } from './content';
import { esc } from './html';

export interface RenderContext {
  /** The request's origin, such as https://example.com. */
  origin: string;
  maxEntryBytes: number;
  version: string;
}

export interface FoundPage {
  page: Page;
  category: Category;
  prev?: Page;
  next?: Page;
}

const ordered: { page: Page; category: Category }[] = categories.flatMap((category) =>
  category.pages.map((page) => ({ page, category })),
);

export function findPage(slug: string): FoundPage | undefined {
  const i = ordered.findIndex((o) => o.page.slug === slug);
  if (i === -1) return undefined;
  return { ...ordered[i]!, prev: ordered[i - 1]?.page, next: ordered[i + 1]?.page };
}

export function href(page: Page): string {
  return page.slug ? `/usage/${page.slug}` : '/usage';
}

/** Describe a byte count the way the docs talk about it, e.g. "1 MiB (1,048,576 bytes)". */
export function describeBytes(n: number): string {
  const exact = `${n.toLocaleString('en-US')} bytes`;
  for (const [unit, size] of [['MiB', 1024 * 1024], ['KiB', 1024]] as const) {
    if (n >= size && n % size === 0) return `${n / size} ${unit} (${exact})`;
  }
  return exact;
}

function fill(html: string, ctx: RenderContext): string {
  return html
    .replaceAll('{{ORIGIN}}', esc(ctx.origin))
    .replaceAll('{{MAX_ENTRY}}', describeBytes(ctx.maxEntryBytes))
    // Inline code stays on one line in running text, except long snippets
    // that would overflow a phone screen.
    .replace(/(?<!<pre>)<code>([^<]{25,})<\/code>/g, '<code class="wrap">$1</code>');
}

function nav(current: Page | undefined): string {
  const groups = categories.map((cat) => {
    const items = cat.pages.map((p) => {
      const isCurrent = p === current;
      const sub = isCurrent && p.sections.length > 1
        ? `<ul class="toc">${p.sections.map((s) => `<li><a href="#${s.id}">${esc(s.title)}</a></li>`).join('')}</ul>`
        : '';
      return `<li><a href="${href(p)}"${isCurrent ? ' aria-current="page"' : ''}>${esc(p.title)}</a>${sub}</li>`;
    });
    return `<div class="nav-group"><p class="nav-heading">${esc(cat.title)}</p><ul>${items.join('')}</ul></div>`;
  });
  return groups.join('');
}

const ANCHOR_ICON = '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M6.5 9.5 9.5 6.5M7 4.5l1-1a2.5 2.5 0 0 1 3.5 3.5l-1 1M9 11.5l-1 1A2.5 2.5 0 0 1 4.5 9l1-1" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>';
const MENU_ICON = '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M2.5 4h11M2.5 8h11M2.5 12h11" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>';

function body(found: FoundPage): string {
  const { page, prev, next } = found;
  const sections = page.sections.map((s) => {
    // A page with one section uses the page title as its heading.
    const heading = page.sections.length > 1
      ? `<h2 id="${s.id}"><a class="anchor" href="#${s.id}" aria-label="Link to this section">${ANCHOR_ICON}</a>${esc(s.title)}</h2>`
      : '';
    return `<section aria-labelledby="${page.sections.length > 1 ? s.id : 'page-title'}">${heading}${s.html}</section>`;
  });
  const pager = `<nav class="pager" aria-label="Previous and next page">${
    prev ? `<a class="pager-prev" href="${href(prev)}"><span>Previous</span>${esc(prev.title)}</a>` : '<span></span>'
  }${next ? `<a class="pager-next" href="${href(next)}"><span>Next</span>${esc(next.title)}</a>` : ''}</nav>`;
  return `
<h1 id="page-title">${esc(page.title)}</h1>
<p class="lead">${page.lead}</p>
${sections.join('\n')}
${pager}`;
}

function notFoundBody(): string {
  return `
<h1 id="page-title">Page not found</h1>
<p class="lead">There's no usage page at this address. Pick a page from the menu, or start at the <a href="/usage">overview</a>.</p>`;
}

export function renderPage(found: FoundPage | undefined, ctx: RenderContext): string {
  const title = found ? (found.page.slug ? `${found.page.title} · ContextY'all API` : "ContextY'all API reference") : "Page not found · ContextY'all API";
  const navHtml = nav(found?.page);
  const main = found ? fill(body(found), ctx) : notFoundBody();
  // The lead is trusted HTML; the description is its text.
  const description = found ? fill(found.page.lead.replace(/<[^>]+>/g, ''), ctx) : '';
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
${description ? `<meta name="description" content="${esc(description)}">` : ''}
<meta name="color-scheme" content="light dark">
<link rel="stylesheet" href="/usage/assets/usage.css?v=${esc(ctx.version)}">
<script src="/usage/assets/usage.js?v=${esc(ctx.version)}" defer></script>
</head>
<body>
<a class="skip" href="#content">Skip to content</a>
<div class="shell">
<aside class="sidebar">
<a class="brand" href="/usage">ContextY'all<span>API v1 reference</span></a>
<nav aria-label="Usage guide">${navHtml}</nav>
</aside>
<header class="topbar">
<a class="brand" href="/usage">ContextY'all<span>API v1 reference</span></a>
<details class="mobile-nav">
<summary>${MENU_ICON}<span>Menu</span></summary>
<nav aria-label="Usage guide">${navHtml}</nav>
</details>
</header>
<main id="content" class="content">
<article>${main}</article>
<footer class="foot">ContextY'all ${esc(ctx.version)} · <a href="/health">Status</a></footer>
</main>
</div>
</body>
</html>
`;
}
