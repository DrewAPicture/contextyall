// Stylesheet and script for the /usage pages. They're served as files from
// /usage/assets/ so the pages work under Helmet's default Content Security
// Policy, which blocks inline scripts.

export const css = String.raw`
:root {
  color-scheme: light;
  --bg: #ffffff;
  --side: #f2f5f3;
  --ink: #18201b;
  --muted: #4f5b54;
  --line: #d9e1db;
  --accent: #1d6a48;
  --accent-soft: #e2efe7;
  --code-bg: #142019;
  --code-ink: #dfe9e2;
  --code-dim: #8ea597;
  --code-head: #1c2b22;
  --inline-code: #eef2ef;
  --note-bg: #eef5f1;
  --note-line: #bcd6c6;
  --warn-bg: #fbf3e4;
  --warn-line: #e3c88f;
  --warn-ink: #6b4a06;
  --get: #1f5fae;
  --get-bg: #e6eefa;
  --put: #8a5300;
  --put-bg: #fbf0dc;
  --delete: #a1302a;
  --delete-bg: #fbe8e6;
  --sans: system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
  --mono: ui-monospace, "SF Mono", SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace;
}
@media (prefers-color-scheme: dark) {
  :root {
    color-scheme: dark;
    --bg: #111613;
    --side: #151b17;
    --ink: #e2e9e4;
    --muted: #9eaaa2;
    --line: #29332d;
    --accent: #72cf9f;
    --accent-soft: #1b2e23;
    --code-bg: #0b100d;
    --code-ink: #dfe9e2;
    --code-dim: #849a8c;
    --code-head: #131c16;
    --inline-code: #1c241f;
    --note-bg: #14231a;
    --note-line: #2b4636;
    --warn-bg: #261f10;
    --warn-line: #5a4719;
    --warn-ink: #ecc977;
    --get: #8db8f2;
    --get-bg: #172338;
    --put: #ecc06e;
    --put-bg: #2c2312;
    --delete: #f29a92;
    --delete-bg: #341a18;
  }
}

*, *::before, *::after { box-sizing: border-box; }
html { -webkit-text-size-adjust: 100%; scroll-padding-top: 1.5rem; }
body {
  margin: 0;
  background: var(--bg);
  color: var(--ink);
  font: 1rem/1.65 var(--sans);
  scrollbar-color: var(--line) transparent;
}
::selection { background: var(--accent); color: var(--bg); }
a { color: var(--accent); text-decoration-thickness: 1px; text-underline-offset: 0.2em; }
a:hover { text-decoration-thickness: 2px; }
:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; border-radius: 3px; }

.skip { position: absolute; left: 1rem; top: -3rem; padding: 0.5rem 0.75rem; background: var(--accent); color: var(--bg); border-radius: 6px; z-index: 10; }
.skip:focus { top: 1rem; }

.shell { display: grid; grid-template-columns: 17rem minmax(0, 1fr); min-height: 100vh; }

/* Sidebar */
.sidebar {
  position: sticky; top: 0; height: 100vh; overflow-y: auto;
  background: var(--side); border-right: 1px solid var(--line);
  padding: 1.5rem 1rem 2rem;
}
.brand { display: block; padding: 0 0.625rem; color: var(--ink); text-decoration: none; font-weight: 700; font-size: 1.0625rem; letter-spacing: -0.01em; }
.brand span { display: block; color: var(--muted); font-weight: 400; font-size: 0.8125rem; letter-spacing: 0; }
.nav-group { margin-top: 1.75rem; }
.nav-heading { margin: 0 0 0.375rem; padding: 0 0.625rem; font-size: 0.75rem; font-weight: 600; text-transform: uppercase; letter-spacing: 0.06em; color: var(--muted); }
nav ul { list-style: none; margin: 0; padding: 0; }
nav li a {
  display: block; padding: 0.3125rem 0.625rem; border-radius: 6px;
  color: var(--ink); text-decoration: none; font-size: 0.9375rem; line-height: 1.4;
}
nav li a:hover { background: var(--accent-soft); }
nav li a[aria-current="page"] { background: var(--accent-soft); color: var(--accent); font-weight: 600; }
nav .toc { margin: 0.25rem 0 0.5rem 0.625rem; }
nav .toc a { font-size: 0.875rem; color: var(--muted); padding: 0.1875rem 0.625rem; }
nav .toc a:hover { color: var(--ink); }

/* Small screens: a top bar with a menu instead of the sidebar */
.topbar { display: none; }
@media (max-width: 56rem) {
  .shell { grid-template-columns: minmax(0, 1fr); }
  .sidebar { display: none; }
  .topbar {
    display: flex; align-items: flex-start; justify-content: space-between; gap: 1rem;
    position: sticky; top: 0; z-index: 5;
    background: var(--side); border-bottom: 1px solid var(--line);
    padding: 0.75rem 1rem;
  }
  .topbar .brand { padding: 0; }
  .mobile-nav summary {
    display: inline-flex; align-items: center; gap: 0.375rem; cursor: pointer; list-style: none;
    padding: 0.375rem 0.75rem; border: 1px solid var(--line); border-radius: 6px; background: var(--bg);
    font-size: 0.875rem; font-weight: 600;
  }
  .mobile-nav summary::-webkit-details-marker { display: none; }
  .mobile-nav[open] summary { background: var(--accent-soft); color: var(--accent); border-color: var(--note-line); }
  .mobile-nav nav {
    position: absolute; left: 0; right: 0; top: 100%;
    max-height: calc(100vh - 4rem); overflow-y: auto;
    background: var(--side); border-bottom: 1px solid var(--line);
    padding: 0 1rem 1.25rem; box-shadow: 0 12px 24px -12px rgb(0 0 0 / 0.25);
  }
  html { scroll-padding-top: 5rem; }
}

/* Content */
.content { padding: 2.5rem clamp(1.25rem, 5vw, 4rem) 3rem; }
article { max-width: 46rem; }
h1 { margin: 0 0 0.75rem; font-size: 2.125rem; line-height: 1.15; letter-spacing: -0.02em; text-wrap: balance; }
.lead { margin: 0 0 2rem; font-size: 1.125rem; color: var(--muted); max-width: 40rem; }
section { margin-top: 2.75rem; }
section:first-of-type { margin-top: 0; }
h2 { position: relative; margin: 0 0 0.75rem; font-size: 1.375rem; line-height: 1.3; letter-spacing: -0.01em; text-wrap: balance; }
h2 .anchor {
  position: absolute; left: -1.5rem; top: 0.25em; padding: 0.125rem;
  color: var(--muted); opacity: 0; transition: opacity 150ms ease-out;
}
h2:hover .anchor, h2 .anchor:focus-visible { opacity: 1; }
h2:target { animation: target 1.6s cubic-bezier(0.16, 1, 0.3, 1); }
@keyframes target { from { color: var(--accent); } }
p, ul, ol { margin: 0 0 1rem; max-width: 42rem; }
li + li { margin-top: 0.375rem; }
strong { font-weight: 650; }
code { font-family: var(--mono); font-size: 0.875em; }
:not(pre) > code { background: var(--inline-code); padding: 0.1em 0.35em; border-radius: 4px; overflow-wrap: anywhere; }
/* Keep short inline code such as If-Match on one line in running text. */
p > code, li > code { white-space: nowrap; }
p > code.wrap, li > code.wrap { white-space: normal; }

/* Endpoint signature */
.endpoint {
  display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem 0.75rem;
  margin: 0 0 1.25rem; padding: 0.625rem 0.875rem;
  border: 1px solid var(--line); border-radius: 8px; background: var(--side);
}
.ep-path { font-size: 0.9375rem; overflow-wrap: anywhere; }
.endpoint .ep-path { background: none; padding: 0; }
.ep-scope { margin-left: auto; font-size: 0.8125rem; color: var(--muted); }
.method {
  display: inline-block; min-width: 3.75rem; padding: 0.125rem 0.4rem; border-radius: 4px;
  font: 700 0.75rem/1.5 var(--mono); letter-spacing: 0.02em; text-align: center; border: 1px solid;
}
.m-get { color: var(--get); background: var(--get-bg); border-color: color-mix(in srgb, var(--get) 35%, transparent); }
.m-put { color: var(--put); background: var(--put-bg); border-color: color-mix(in srgb, var(--put) 35%, transparent); }
.m-delete { color: var(--delete); background: var(--delete-bg); border-color: color-mix(in srgb, var(--delete) 35%, transparent); }
td .method + .method { margin-left: 0.25rem; }

/* Code blocks */
.codeblock { margin: 0 0 1.25rem; border-radius: 8px; overflow: hidden; background: var(--code-bg); border: 1px solid var(--code-head); }
.code-head {
  display: flex; align-items: center; justify-content: space-between;
  padding: 0.25rem 0.5rem 0.25rem 0.875rem; background: var(--code-head);
  font: 0.75rem/1.75rem var(--mono); color: var(--code-dim);
}
.copy {
  display: inline-flex; align-items: center; gap: 0.375rem;
  font: 600 0.75rem/1 var(--sans); color: var(--code-ink); background: transparent;
  border: 1px solid transparent; border-radius: 5px; padding: 0.375rem 0.5rem; cursor: pointer;
  transition: background-color 150ms ease-out, border-color 150ms ease-out;
}
.copy:hover { background: rgb(255 255 255 / 0.08); border-color: rgb(255 255 255 / 0.12); }
.copy[data-state="done"] { color: #9fe0bb; }
pre { margin: 0; padding: 0.875rem 1rem 1rem; overflow-x: auto; color: var(--code-ink); font-size: 0.875rem; line-height: 1.6; scrollbar-color: rgb(255 255 255 / 0.2) transparent; }
pre code { font-size: inherit; }
pre ::selection { background: #3c6b52; color: #fff; }
pre .c { color: var(--code-dim); }

/* Tables */
.table-wrap { overflow-x: auto; margin: 0 0 1.25rem; border: 1px solid var(--line); border-radius: 8px; }
table { width: 100%; border-collapse: collapse; font-size: 0.9375rem; line-height: 1.5; }
th, td { text-align: left; vertical-align: top; padding: 0.5625rem 0.875rem; border-bottom: 1px solid var(--line); }
tbody tr:last-child td { border-bottom: 0; }
th { background: var(--side); font-size: 0.8125rem; font-weight: 600; color: var(--muted); white-space: nowrap; }
td.num { font-variant-numeric: tabular-nums; white-space: nowrap; }
td:first-child code { white-space: nowrap; }

/* Callouts */
.callout { margin: 0 0 1.25rem; padding: 0.75rem 1rem; border: 1px solid var(--note-line); border-radius: 8px; background: var(--note-bg); }
.callout p { margin: 0; }
.callout p + p { margin-top: 0.5rem; }
.callout-label { font-size: 0.8125rem; font-weight: 700; color: var(--accent); }
.callout-warn { background: var(--warn-bg); border-color: var(--warn-line); }
.callout-warn .callout-label { color: var(--warn-ink); }

/* Previous and next */
.pager { display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; margin-top: 3.5rem; padding-top: 1.5rem; border-top: 1px solid var(--line); }
.pager a {
  display: block; padding: 0.75rem 1rem; border: 1px solid var(--line); border-radius: 8px;
  text-decoration: none; font-weight: 600; transition: border-color 150ms ease-out, background-color 150ms ease-out;
}
.pager a:hover { border-color: var(--accent); background: var(--accent-soft); }
.pager span { display: block; font-size: 0.8125rem; font-weight: 400; color: var(--muted); }
.pager-next { grid-column: 2; text-align: right; }
.foot { max-width: 46rem; margin-top: 2.5rem; font-size: 0.8125rem; color: var(--muted); }

@media (max-width: 36rem) {
  h1 { font-size: 1.75rem; }
  .content { padding-top: 1.75rem; }
  .ep-scope { margin-left: 0; width: 100%; }
}
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { animation: none !important; transition: none !important; }
}
`;

export const js = String.raw`
(function () {
  var COPY = '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><rect x="5.5" y="5.5" width="8" height="8" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M10.5 3.5v-.5A1.5 1.5 0 0 0 9 1.5H4A1.5 1.5 0 0 0 2.5 3v5A1.5 1.5 0 0 0 4 9.5h.5" fill="none" stroke="currentColor" stroke-width="1.4"/></svg>';
  // Copy buttons only where the Clipboard API exists (it needs a secure context).
  if (navigator.clipboard) document.querySelectorAll('.codeblock').forEach(function (block) {
    var head = block.querySelector('.code-head');
    var code = block.querySelector('pre code');
    if (!head || !code) return;
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'copy';
    btn.innerHTML = COPY + '<span>Copy</span>';
    var label = btn.querySelector('span');
    var timer;
    btn.addEventListener('click', function () {
      navigator.clipboard.writeText(code.textContent).then(function () {
        btn.dataset.state = 'done';
        label.textContent = 'Copied';
      }, function () {
        label.textContent = 'Copy failed';
      });
      clearTimeout(timer);
      timer = setTimeout(function () { btn.removeAttribute('data-state'); label.textContent = 'Copy'; }, 1800);
    });
    head.appendChild(btn);
  });
  // Close the small-screen menu after picking a section on the same page.
  var menu = document.querySelector('.mobile-nav');
  if (menu) menu.addEventListener('click', function (e) {
    if (e.target.closest('a')) menu.open = false;
  });
})();
`;
