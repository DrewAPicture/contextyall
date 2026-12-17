// The pages of the /usage reference. Keep them in step with the code in
// src/routes/entries.ts and src/auth/: every status, header and limit here
// is what those files do.
//
// Placeholders filled in when a page renders: {{ORIGIN}} (the request's
// origin) and {{MAX_ENTRY}} (the configured MAX_ENTRY_BYTES, described).
import { code, endpoint, method, note } from './html';

export interface Section {
  id: string;
  title: string;
  html: string;
}

export interface Page {
  /** Path under /usage, '' for the overview. */
  slug: string;
  title: string;
  /** One sentence under the title, as HTML. */
  lead: string;
  sections: Section[];
}

export interface Category {
  title: string;
  pages: Page[];
}

const VARS = code('bash', String.raw`
BASE={{ORIGIN}}/v1/projects/my-app
KEY=cyall_YOUR_KEY_HERE
`);

const overview: Page = {
  slug: '',
  title: 'Overview',
  lead: 'ContextY\'all gives each of your apps its own key/value store for context: PR notes, security test results, roadmaps, conversation summaries, or any other text or JSON.',
  sections: [
    {
      id: 'first-request',
      title: 'Make your first request',
      html: `
<p>You need an API key for the project you want to use. Every example in this reference reads the base URL and the key from two shell variables, so set them first. The project key here is <code>my-app</code>; use your own.</p>
${VARS}
<p>Then store an entry, read it back, and list what's there:</p>
${code('bash', String.raw`
curl -X PUT "$BASE/entries/notes/hello" \
  -H "Authorization: Bearer $KEY" \
  -H "Content-Type: text/markdown" \
  --data-binary '# Hello from my-app'

curl "$BASE/entries/notes/hello" -H "Authorization: Bearer $KEY"

curl "$BASE/entries?prefix=notes/" -H "Authorization: Bearer $KEY"
`)}
${note('<p>The keys on this page are placeholders. Never put a real key in a document, a commit or a shared script.</p>')}`,
    },
    {
      id: 'how-it-works',
      title: 'How it works',
      html: `
<p>Each app is a <strong>project</strong>, named by a short project key such as <code>my-app</code> that appears in every URL. A project holds <strong>entries</strong>. An entry is a key like <code>prs/42</code>, a body of text or JSON, the body's <code>Content-Type</code>, and a version number that goes up by one on every write.</p>
<p>A write always replaces the whole body. There is no partial update, no history of old versions and no trash: the API keeps exactly one current copy of each entry.</p>
<p>Projects aren't created through the API. A project exists once an API key for it is configured on the server (see <a href="/usage/authentication#issuing-a-key">Issuing a key</a>).</p>`,
    },
    {
      id: 'endpoints',
      title: 'Endpoints',
      html: `
<p>Four endpoints do all the work, plus an unauthenticated health check.</p>
<div class="table-wrap"><table>
<thead><tr><th scope="col">Method</th><th scope="col">Path</th><th scope="col">Does</th><th scope="col">Permission</th></tr></thead>
<tbody>
<tr><td>${method('PUT')}</td><td><code>/v1/projects/{project}/entries/{key}</code></td><td><a href="/usage/entries/store">Create or replace</a> an entry</td><td>write</td></tr>
<tr><td>${method('GET')}</td><td><code>/v1/projects/{project}/entries/{key}</code></td><td><a href="/usage/entries/read">Read</a> one entry</td><td>read</td></tr>
<tr><td>${method('GET')}</td><td><code>/v1/projects/{project}/entries</code></td><td><a href="/usage/entries/list">List</a> entries, metadata only</td><td>read</td></tr>
<tr><td>${method('DELETE')}</td><td><code>/v1/projects/{project}/entries/{key}</code></td><td><a href="/usage/entries/delete">Delete</a> an entry</td><td>write</td></tr>
<tr><td>${method('GET')}</td><td><code>/health</code></td><td><a href="/usage/reference/errors#health-check">App and database status</a></td><td>none</td></tr>
</tbody></table></div>`,
    },
    {
      id: 'conventions',
      title: 'Conventions',
      html: `
<ul>
<li>The base URL is <code>{{ORIGIN}}</code>. All API paths start with <code>/v1</code>.</li>
<li>Bodies are stored and returned as UTF-8 text.</li>
<li>Every error is a JSON object with an <code>error</code> code, such as <code>{"error":"not_found"}</code>. Branch on the code, not on the status alone. See <a href="/usage/reference/errors">Errors</a>.</li>
<li>Timestamps are ISO 8601 in UTC.</li>
</ul>`,
    },
  ],
};

const authentication: Page = {
  slug: 'authentication',
  title: 'Authentication',
  lead: 'Every <code>/v1</code> request carries an API key. Each key belongs to one project and has a fixed set of permissions.',
  sections: [
    {
      id: 'sending-your-key',
      title: 'Sending your key',
      html: `
<p>Send the key as a bearer token in the <code>Authorization</code> header:</p>
${code('http', 'Authorization: Bearer cyall_YOUR_KEY_HERE')}
<p>A key only works for its own project. A key for <code>my-app</code> can reach <code>/v1/projects/my-app/…</code> and nothing else. Keys start with <code>cyall_</code>.</p>`,
    },
    {
      id: 'kinds-and-permissions',
      title: 'Kinds and permissions',
      html: `
<p>Each key has a kind, which says who is calling, and permissions, which say what it may do.</p>
<div class="table-wrap"><table>
<thead><tr><th scope="col">Setting</th><th scope="col">Value</th><th scope="col">Meaning</th></tr></thead>
<tbody>
<tr><td>Kind</td><td><code>agent</code></td><td>Autonomous agents, such as Claude Code or Cursor</td></tr>
<tr><td>Kind</td><td><code>consumer</code></td><td>Apps, scripts and CI jobs</td></tr>
<tr><td>Permissions</td><td><code>r</code></td><td>Read and list entries</td></tr>
<tr><td>Permissions</td><td><code>w</code></td><td>Create, replace and delete entries</td></tr>
<tr><td>Permissions</td><td><code>rw</code></td><td>Both</td></tr>
</tbody></table></div>
<p>Only the permissions decide what a key can do. The kind is recorded on the key so the two kinds of caller can be managed separately; today both kinds have the same abilities.</p>
${note('<p>A <code>w</code>-only key can write and delete, but it can\'t read back what it wrote. Give a caller <code>rw</code> if it needs to edit entries safely, since a safe edit starts with a read.</p>')}`,
    },
    {
      id: 'issuing-a-key',
      title: 'Issuing a key',
      html: `
<p>Keys are made on your own machine, from a checkout of the app's repository:</p>
${code('bash', String.raw`npm run key:new -- my-app agent rw "my-app agent"`)}
<p>The arguments are the project key, the kind, the permissions and an optional label. The command prints two things:</p>
<ol>
<li>The raw key. Hand it to the caller now: it's shown once and stored nowhere.</li>
<li>A line like <code>my-app:agent:rw:&lt;sha256&gt;:my-app agent</code>. Add it to the <code>API_KEYS</code> setting on the server, comma-separated with the others, and restart the app.</li>
</ol>
<p>Only the key's SHA-256 hash ever reaches the server. On boot the app creates any project it hasn't seen before, so the first key for a new project key is what creates that project.</p>
<p>A project key is 1 to 64 characters: lowercase letters, digits, <code>-</code> and <code>_</code>, starting with a letter or digit.</p>`,
    },
    {
      id: 'revoking-a-key',
      title: 'Revoking a key',
      html: `
<p>Remove the key's line from <code>API_KEYS</code> and restart the app. On boot it revokes every configured key that's no longer listed, and requests with that key get <code>401 invalid_token</code> from then on.</p>
<p>Revoking every key of a project stops access to it, but its entries stay in the database.</p>`,
    },
    {
      id: 'auth-errors',
      title: 'Authentication errors',
      html: `
<p>The checks run in this order, and the first one that fails answers:</p>
<div class="table-wrap"><table>
<thead><tr><th scope="col">Status</th><th scope="col">Body</th><th scope="col">Cause</th></tr></thead>
<tbody>
<tr><td class="num">401</td><td><code>{"error":"missing_token"}</code></td><td>No <code>Authorization: Bearer …</code> header</td></tr>
<tr><td class="num">401</td><td><code>{"error":"invalid_token"}</code></td><td>Unknown or revoked key</td></tr>
<tr><td class="num">404</td><td><code>{"error":"not_found"}</code></td><td>A valid key, but for another project</td></tr>
<tr><td class="num">403</td><td><code>{"error":"insufficient_scope","required":"entries:write"}</code></td><td>The key lacks the read or write permission; <code>required</code> names which</td></tr>
</tbody></table></div>
<p>The 404 for another project is deliberate. It looks the same as a project that doesn't exist, so a key can't be used to find out which projects are there.</p>`,
    },
  ],
};

const data: Page = {
  slug: 'entries/data',
  title: 'What you can store',
  lead: 'Any UTF-8 text up to {{MAX_ENTRY}}, stored exactly as sent and returned with the <code>Content-Type</code> you gave it.',
  sections: [
    {
      id: 'text-and-json',
      title: 'Text and JSON',
      html: `
<p>The app doesn't interpret what you store. Markdown, YAML, a log excerpt and JSON are all just text with a type. The type you send decides one thing: whether the body is checked as JSON.</p>
<div class="table-wrap"><table>
<thead><tr><th scope="col">You send <code>Content-Type</code></th><th scope="col">Stored as</th><th scope="col">Checked</th></tr></thead>
<tbody>
<tr><td><code>application/json</code> or any <code>*+json</code></td><td>JSON text, exactly as sent</td><td>Must parse, or <code>400 invalid_json</code></td></tr>
<tr><td>Any other <code>type/subtype</code>, such as <code>text/markdown</code> or <code>application/yaml</code></td><td>Text</td><td>Must be valid UTF-8</td></tr>
<tr><td>No header</td><td><code>text/plain</code></td><td>Must be valid UTF-8</td></tr>
</tbody></table></div>
<ul>
<li>JSON isn't re-serialised. Key order, spacing and large integers come back exactly as you wrote them.</li>
<li>The type is stored lowercased, without parameters. A <code>charset</code> other than <code>utf-8</code>, <code>utf8</code> or <code>us-ascii</code> gets <code>415 unsupported_charset</code>.</li>
<li>Bytes that aren't valid UTF-8 get <code>415 invalid_utf8</code>. Binary files such as images, PDFs or zips can't be stored directly; base64-encode them into a JSON field if you need to.</li>
<li>There's no querying inside a body. You fetch an entry by its key, or <a href="/usage/entries/list">list keys by prefix</a>.</li>
</ul>`,
    },
    {
      id: 'size-limit',
      title: 'Size limit',
      html: `
<p>A body can be at most {{MAX_ENTRY}} on this server (the <code>MAX_ENTRY_BYTES</code> setting). A larger body gets <code>413 entry_too_large</code> and nothing is stored.</p>
<p>The limit counts bytes, not characters. Accented letters take 2 bytes each and most emoji take 4.</p>`,
    },
    {
      id: 'naming-keys',
      title: 'Naming keys',
      html: `
<p>Keys work like file paths: use <code>/</code> to group related entries, then list a group by its prefix.</p>
<ul>
<li>Up to 255 characters, counted in UTF-16 code units: most emoji count as 2.</li>
<li>Case-sensitive: <code>Roadmap</code> and <code>roadmap</code> are two different entries. Keys sort byte by byte.</li>
<li>No empty path segments, so no leading or trailing <code>/</code> and no <code>//</code>.</li>
<li>No control characters and no trailing space.</li>
</ul>
<p>A key that breaks these rules gets <code>400 invalid_key</code>. Stick to letters, digits, <code>-</code>, <code>_</code>, <code>.</code> and <code>/</code>; anything else, such as a space, <code>?</code>, <code>#</code> or <code>%</code>, has to be percent-encoded in the URL.</p>`,
    },
    {
      id: 'suggested-layout',
      title: 'A suggested key layout',
      html: `
<p>Grouping by kind of context keeps each group one prefix away:</p>
<div class="table-wrap"><table>
<thead><tr><th scope="col">Context</th><th scope="col">Example keys</th><th scope="col">Type</th></tr></thead>
<tbody>
<tr><td>Pull requests</td><td><code>prs/42</code>, <code>prs/43</code></td><td>JSON</td></tr>
<tr><td>Security tests</td><td><code>security/2026-12-zap</code>, <code>security/2026-12-deps</code></td><td>JSON or Markdown</td></tr>
<tr><td>Roadmap</td><td><code>roadmap</code>, <code>roadmap/2027-q1</code></td><td>Markdown</td></tr>
<tr><td>Conversations</td><td><code>conversations/2026-12-16-deploy-fix</code></td><td>Markdown</td></tr>
<tr><td>Decisions</td><td><code>decisions/0001-use-mysql</code></td><td>Markdown</td></tr>
</tbody></table></div>
<p>Dates written as <code>YYYY-MM-DD</code> sort in date order, since keys sort byte by byte.</p>`,
    },
  ],
};

const META_JSON = String.raw`
{
  "key": "prs/42",
  "contentType": "application/json",
  "version": 1,
  "etag": "\"812-v1\"",
  "createdAt": "2026-12-17T03:40:00.000Z",
  "updatedAt": "2026-12-17T03:40:00.000Z"
}`;

const store: Page = {
  slug: 'entries/store',
  title: 'Store an entry',
  lead: '<code>PUT</code> a body to an entry\'s URL to create it, or to replace it if it already exists.',
  sections: [
    {
      id: 'create-or-replace',
      title: 'Create or replace',
      html: `
${endpoint('PUT', '/v1/projects/{project}/entries/{key}', 'write')}
<p>A new key answers <code>201 Created</code>. An existing key is replaced and answers <code>200 OK</code>. A plain <code>PUT</code> is an upsert where the last write wins; to stop it overwriting, see <a href="#create-only">Create only</a> and <a href="/usage/entries/edit">Edit an entry</a>.</p>
${code('bash', String.raw`
# JSON
curl -X PUT "$BASE/entries/prs/42" \
  -H "Authorization: Bearer $KEY" \
  -H "Content-Type: application/json" \
  --data-binary '{"title":"Add checkout flow","status":"in review"}'

# Markdown from a file
curl -X PUT "$BASE/entries/roadmap" \
  -H "Authorization: Bearer $KEY" \
  -H "Content-Type: text/markdown" \
  --data-binary @roadmap.md
`)}
${note('<p>Always send <code>Content-Type</code>. With <code>-d</code> and no type, curl sends <code>application/x-www-form-urlencoded</code>, and that is the type that gets stored. Use <code>--data-binary</code> rather than <code>-d</code> too: <code>-d @file</code> strips the file\'s newlines.</p>', 'warn')}`,
    },
    {
      id: 'the-response',
      title: 'The response',
      html: `
<p>The response body is the entry's metadata. The same ETag is in the <code>ETag</code> header.</p>
${code('json', META_JSON)}
<div class="table-wrap"><table>
<thead><tr><th scope="col">Field</th><th scope="col">Meaning</th></tr></thead>
<tbody>
<tr><td><code>key</code></td><td>The entry's key</td></tr>
<tr><td><code>contentType</code></td><td>The stored type, lowercased, without parameters</td></tr>
<tr><td><code>version</code></td><td>1 on create, then one more on every write</td></tr>
<tr><td><code>etag</code></td><td>The value to send as <code>If-Match</code> to edit or delete this version safely</td></tr>
<tr><td><code>createdAt</code>, <code>updatedAt</code></td><td>When the entry was created and last written, to the second</td></tr>
</tbody></table></div>`,
    },
    {
      id: 'create-only',
      title: 'Create only',
      html: `
<p>Add <code>If-None-Match: *</code> when a write must never overwrite an existing entry, for example when two agents might record <code>decisions/0002</code> at the same time. If the key already exists, the request gets <code>412</code> and nothing changes.</p>
${code('bash', String.raw`
curl -X PUT "$BASE/entries/decisions/0002-queue" \
  -H "Authorization: Bearer $KEY" \
  -H "Content-Type: text/markdown" \
  -H "If-None-Match: *" \
  --data-binary @decision.md
`)}
${code('json', '{"error":"precondition_failed","currentVersion":3}')}
<p>The <code>412</code> response also carries the existing entry's <code>ETag</code> header. <code>*</code> is the only value accepted; any other <code>If-None-Match</code> gets <code>400 invalid_if_none_match</code>.</p>`,
    },
  ],
};

const read: Page = {
  slug: 'entries/read',
  title: 'Read an entry',
  lead: '<code>GET</code> an entry\'s URL for its body as stored, or add <code>?meta=1</code> for the body together with its version and timestamps.',
  sections: [
    {
      id: 'raw-body',
      title: 'The raw body',
      html: `
${endpoint('GET', '/v1/projects/{project}/entries/{key}', 'read')}
${code('bash', String.raw`
curl "$BASE/entries/prs/42" -H "Authorization: Bearer $KEY"
# {"title":"Add checkout flow","status":"in review"}
`)}
<p>You get exactly what was stored, with its original <code>Content-Type</code> plus <code>; charset=utf-8</code>. The <code>ETag</code> and <code>Last-Modified</code> headers carry its version and when it was last written; add <code>-i</code> to curl to see them. A key that doesn't exist gets <code>404 {"error":"not_found"}</code>.</p>`,
    },
    {
      id: 'with-metadata',
      title: 'With metadata',
      html: `
${endpoint('GET', '/v1/projects/{project}/entries/{key}?meta=1', 'read')}
<p>Add <code>?meta=1</code> (or <code>?meta=true</code>) to get a JSON envelope: the same fields as a <a href="/usage/entries/store#the-response">write's response</a>, plus <code>value</code>.</p>
${code('bash', String.raw`curl "$BASE/entries/prs/42?meta=1" -H "Authorization: Bearer $KEY"`)}
${code('json', String.raw`
{
  "key": "prs/42",
  "contentType": "application/json",
  "version": 1,
  "etag": "\"812-v1\"",
  "createdAt": "2026-12-17T03:40:00.000Z",
  "updatedAt": "2026-12-17T03:40:00.000Z",
  "value": {"title":"Add checkout flow","status":"in review"}
}`)}
<p>A JSON entry's <code>value</code> is the JSON itself, exactly as stored. Any other type's <code>value</code> is a string. Read this way when you plan to <a href="/usage/entries/edit">edit</a> the entry next, since you need its ETag.</p>`,
    },
    {
      id: 'check-for-changes',
      title: 'Check for changes',
      html: `
<p>To check whether a copy you already hold is still current, send its ETag as <code>If-None-Match</code>. An unchanged entry answers <code>304 Not Modified</code> with no body; a changed one answers <code>200</code> with the new body and ETag.</p>
${code('bash', String.raw`
curl -i "$BASE/entries/prs/42" \
  -H "Authorization: Bearer $KEY" \
  -H 'If-None-Match: "812-v1"'
# HTTP/1.1 304 Not Modified
`)}
<p>Only the ETag decides this. <code>If-Modified-Since</code> is ignored, because <code>Last-Modified</code> is only precise to the second.</p>`,
    },
  ],
};

const list: Page = {
  slug: 'entries/list',
  title: 'List entries',
  lead: 'List a project\'s entries, or one group of them by key prefix, sorted by key. Lists return metadata only.',
  sections: [
    {
      id: 'filter-by-prefix',
      title: 'Filter by prefix',
      html: `
${endpoint('GET', '/v1/projects/{project}/entries?prefix=&limit=&after=', 'read')}
${code('bash', String.raw`curl "$BASE/entries?prefix=prs/&limit=50" -H "Authorization: Bearer $KEY"`)}
<ul>
<li><code>prefix</code> is a plain "starts with" match: <code>prs/</code> matches <code>prs/42</code> but not <code>prs-old</code>. There are no wildcards, so <code>%</code> and <code>_</code> match only themselves.</li>
<li>Leave <code>prefix</code> out to list every entry in the project.</li>
<li><code>limit</code> is how many entries a page holds: 100 by default, at most 1000.</li>
</ul>`,
    },
    {
      id: 'response',
      title: 'The response',
      html: `
${code('json', String.raw`
{
  "entries": [
    {
      "key": "prs/42",
      "contentType": "application/json",
      "version": 1,
      "etag": "\"812-v1\"",
      "createdAt": "2026-12-17T03:40:00.000Z",
      "updatedAt": "2026-12-17T03:40:00.000Z",
      "size": 52
    }
  ],
  "next": null
}`)}
<p>Each entry has the same metadata as a <a href="/usage/entries/store#the-response">write's response</a>, plus <code>size</code>, the body's length in bytes. Bodies are never included; <a href="/usage/entries/read">read</a> the ones you need by key.</p>`,
    },
    {
      id: 'pagination',
      title: 'Pagination',
      html: `
<p>When there are more entries than <code>limit</code>, <code>next</code> holds the last key on the page. Pass it as <code>after</code> to get the following page, and stop when <code>next</code> is <code>null</code>.</p>
${code('bash', String.raw`curl "$BASE/entries?prefix=prs/&after=prs/42" -H "Authorization: Bearer $KEY"`)}
<p>Because pages are cut by key, not by position, entries added or deleted while you page don't shift later pages: an entry that exists the whole time is never skipped or listed twice.</p>`,
    },
  ],
};

const edit: Page = {
  slug: 'entries/edit',
  title: 'Edit an entry',
  lead: 'An edit is a <code>PUT</code> of the whole new body. Send the ETag you read as <code>If-Match</code> so you never overwrite someone else\'s change.',
  sections: [
    {
      id: 'replace-the-body',
      title: 'Replace the body',
      html: `
${endpoint('PUT', '/v1/projects/{project}/entries/{key}', 'write')}
<p>There is no partial update. To change one field of a JSON entry, read the entry, change the field, and write the whole body back. Every write adds 1 to <code>version</code> and gives a new ETag. You can change the <code>Content-Type</code> in the same write.</p>`,
    },
    {
      id: 'if-match',
      title: 'Guard against lost updates',
      html: `
<p>A plain <code>PUT</code> overwrites whatever another caller wrote after you read. To prevent that, send the ETag you read as <code>If-Match</code>. If the entry has changed since, the write is refused with <code>412</code> and nothing is stored.</p>
<ol>
<li>Read the entry with <code>?meta=1</code> and keep its <code>etag</code>.</li>
<li>Make your change to the value.</li>
<li><code>PUT</code> the new body with <code>If-Match</code> set to that ETag.</li>
</ol>
${code('bash', String.raw`
# 1. Read. The ETag includes its double quotes, like "812-v1".
# Stop if the read fails: an empty If-Match would make curl drop the
# header and send an unguarded PUT.
if META=$(curl -sf "$BASE/entries/prs/42?meta=1" \
     -H "Authorization: Bearer $KEY") &&
   ETAG=$(printf '%s' "$META" | jq -re .etag); then
  # 2 and 3. Write back only if nobody else has written since.
  curl -X PUT "$BASE/entries/prs/42" \
    -H "Authorization: Bearer $KEY" \
    -H "Content-Type: application/json" \
    -H "If-Match: $ETAG" \
    --data-binary '{"title":"Add checkout flow","status":"merged"}'
else
  echo "Read failed; not writing" >&2
fi
`)}
<p>An ETag is the entry's internal id and its version, as in <code>"812-v3"</code>. An entry that's deleted and created again starts over at version 1 with a new id, so an old ETag never matches it. Weak ETags such as <code>W/"812-v3"</code> are accepted too.</p>`,
    },
    {
      id: 'handling-412',
      title: 'Handle a 412',
      html: `
<div class="table-wrap"><table>
<thead><tr><th scope="col">Outcome</th><th scope="col">Status</th><th scope="col">Body</th></tr></thead>
<tbody>
<tr><td>The ETag matched</td><td class="num">200</td><td>Metadata with the new version and ETag</td></tr>
<tr><td>Someone wrote first</td><td class="num">412</td><td><code>{"error":"precondition_failed","currentVersion":2}</code>, plus the current <code>ETag</code> header</td></tr>
<tr><td>The entry was deleted meanwhile</td><td class="num">412</td><td><code>{"error":"precondition_failed","currentVersion":null}</code></td></tr>
<tr><td>The <code>If-Match</code> value isn't an ETag</td><td class="num">400</td><td><code>{"error":"invalid_if_match"}</code></td></tr>
</tbody></table></div>
${note('<p>On a 412, read the entry again and redo your change on the fresh copy. Don\'t resend the same body with the new ETag: that overwrites the other caller\'s change, which is what <code>If-Match</code> is there to prevent.</p>', 'warn')}`,
    },
  ],
};

const del: Page = {
  slug: 'entries/delete',
  title: 'Delete an entry',
  lead: '<code>DELETE</code> an entry\'s URL to remove it. Deletes are permanent.',
  sections: [
    {
      id: 'delete',
      title: 'Delete',
      html: `
${endpoint('DELETE', '/v1/projects/{project}/entries/{key}', 'write')}
${code('bash', String.raw`curl -X DELETE "$BASE/entries/prs/42" -H "Authorization: Bearer $KEY"`)}
<p>A deleted entry answers <code>204 No Content</code>. A key that doesn't exist gets <code>404 not_found</code>.</p>
${note('<p>There is no trash and no version history. Once deleted, an entry can\'t be restored.</p>', 'warn')}`,
    },
    {
      id: 'delete-if-unchanged',
      title: 'Delete only if unchanged',
      html: `
<p>To delete only the version you looked at, send its ETag as <code>If-Match</code>. If the entry changed since, the request gets <code>412 {"error":"precondition_failed","currentVersion":N}</code> with the current <code>ETag</code> header, and the entry stays.</p>
${code('bash', String.raw`
curl -X DELETE "$BASE/entries/prs/42" \
  -H "Authorization: Bearer $KEY" \
  -H 'If-Match: "812-v3"'
`)}`,
    },
    {
      id: 'clear-a-group',
      title: 'Clear a group of entries',
      html: `
<p>There's no bulk delete. To clear every entry under a prefix, list it and delete each key. The list changes as you delete, so this loop lists again from the start each round rather than paging:</p>
${code('bash', String.raw`
while :; do
  LIST=$(curl -sf "$BASE/entries?prefix=scratch/&limit=1000" \
    -H "Authorization: Bearer $KEY") || { echo "List failed" >&2; break; }
  # Percent-encode each path segment, one key per line.
  KEYS=$(printf '%s' "$LIST" | jq -r '.entries[].key | split("/") | map(@uri) | join("/")')
  [ -z "$KEYS" ] && break
  deleted=0
  while IFS= read -r k; do
    curl -sf --path-as-is -o /dev/null -X DELETE "$BASE/entries/$k" \
      -H "Authorization: Bearer $KEY" && deleted=$((deleted + 1))
  done <<< "$KEYS"
  # Stop rather than retry forever if nothing could be deleted.
  [ "$deleted" -eq 0 ] && { echo "No deletes succeeded" >&2; break; }
done
`)}
<p>The loop percent-encodes each segment of a key, so keys with spaces, <code>#</code> or <code>%</code> work too, and <code>--path-as-is</code> stops curl from resolving a <code>..</code> segment into another key. It stops when a round deletes nothing, such as when every remaining delete fails, rather than listing the same keys forever.</p>`,
    },
  ],
};

const errors: Page = {
  slug: 'reference/errors',
  title: 'Errors',
  lead: 'Every error is a JSON object with an error code. Branch on the code, since several codes share a status.',
  sections: [
    {
      id: 'error-codes',
      title: 'Error codes',
      html: `
<div class="table-wrap"><table>
<thead><tr><th scope="col">Status</th><th scope="col"><code>error</code></th><th scope="col">When</th></tr></thead>
<tbody>
<tr><td class="num">400</td><td><code>invalid_key</code></td><td>The entry key breaks the <a href="/usage/entries/data#naming-keys">naming rules</a></td></tr>
<tr><td class="num">400</td><td><code>invalid_content_type</code></td><td><code>Content-Type</code> isn't a valid <code>type/subtype</code></td></tr>
<tr><td class="num">400</td><td><code>invalid_json</code></td><td>A JSON type was sent and the body doesn't parse</td></tr>
<tr><td class="num">400</td><td><code>invalid_if_match</code></td><td><code>If-Match</code> isn't an ETag like <code>"812-v3"</code></td></tr>
<tr><td class="num">400</td><td><code>invalid_if_none_match</code></td><td><code>If-None-Match</code> on a <code>PUT</code> is anything but <code>*</code></td></tr>
<tr><td class="num">400, 415</td><td><code>bad_request</code></td><td>The request couldn't be parsed, such as a malformed percent-encoding (400) or a <code>Content-Encoding</code> other than <code>gzip</code>, <code>deflate</code>, <code>br</code> or <code>zstd</code> (415)</td></tr>
<tr><td class="num">401</td><td><code>missing_token</code></td><td>No bearer token</td></tr>
<tr><td class="num">401</td><td><code>invalid_token</code></td><td>Unknown or revoked key</td></tr>
<tr><td class="num">403</td><td><code>insufficient_scope</code></td><td>The key lacks the read or write permission; <code>required</code> names which</td></tr>
<tr><td class="num">404</td><td><code>not_found</code></td><td>The entry doesn't exist, the key is for another project, or the path isn't an API route</td></tr>
<tr><td class="num">412</td><td><code>precondition_failed</code></td><td><code>If-Match</code> or <code>If-None-Match: *</code> failed; <code>currentVersion</code> is the version there now, or <code>null</code></td></tr>
<tr><td class="num">413</td><td><code>entry_too_large</code></td><td>The body is over {{MAX_ENTRY}}</td></tr>
<tr><td class="num">415</td><td><code>unsupported_charset</code></td><td>A <code>charset</code> other than UTF-8</td></tr>
<tr><td class="num">415</td><td><code>invalid_utf8</code></td><td>The body isn't valid UTF-8</td></tr>
<tr><td class="num">500</td><td><code>internal_error</code></td><td>A failure on the server. Reads are safe to retry; check an unguarded write with a read before retrying it</td></tr>
</tbody></table></div>`,
    },
    {
      id: 'health-check',
      title: 'Health check',
      html: `
${endpoint('GET', '/health', 'none')}
${code('bash', String.raw`curl {{ORIGIN}}/health`)}
<p>It answers <code>{"status":"ok","db":"ok"}</code>, or <code>503</code> with <code>{"status":"degraded","db":"unreachable"}</code> when the app can't reach its database. Check it first when every request is failing.</p>`,
    },
  ],
};

const headers: Page = {
  slug: 'reference/headers',
  title: 'Headers',
  lead: 'The request headers the API reads and the response headers it sets.',
  sections: [
    {
      id: 'request-headers',
      title: 'Request headers',
      html: `
<div class="table-wrap"><table>
<thead><tr><th scope="col">Header</th><th scope="col">On</th><th scope="col">Meaning</th></tr></thead>
<tbody>
<tr><td><code>Authorization</code></td><td>All <code>/v1</code> requests</td><td><code>Bearer &lt;key&gt;</code>. See <a href="/usage/authentication">Authentication</a></td></tr>
<tr><td><code>Content-Type</code></td><td>${method('PUT')}</td><td>The body's type, stored with it. Defaults to <code>text/plain</code></td></tr>
<tr><td><code>If-Match</code></td><td>${method('PUT')} ${method('DELETE')}</td><td>Only write or delete if the entry is still at this ETag</td></tr>
<tr><td><code>If-None-Match</code></td><td>${method('PUT')}</td><td><code>*</code> only: create, never replace</td></tr>
<tr><td><code>If-None-Match</code></td><td>${method('GET')}</td><td>An ETag: answer <code>304</code> if the entry is unchanged</td></tr>
</tbody></table></div>`,
    },
    {
      id: 'response-headers',
      title: 'Response headers',
      html: `
<div class="table-wrap"><table>
<thead><tr><th scope="col">Header</th><th scope="col">On</th><th scope="col">Meaning</th></tr></thead>
<tbody>
<tr><td><code>ETag</code></td><td>Reads, writes, and <code>412</code> responses</td><td>The entry's id and version, such as <code>"812-v3"</code></td></tr>
<tr><td><code>Last-Modified</code></td><td>Reads of one entry</td><td>When it was last written, to the second</td></tr>
<tr><td><code>Content-Type</code></td><td>Reads of one entry</td><td>The stored type with <code>; charset=utf-8</code> added; <code>application/json; charset=utf-8</code> with <code>?meta=1</code></td></tr>
<tr><td><code>WWW-Authenticate</code></td><td><code>401</code> responses</td><td><code>Bearer</code>, with <code>error="invalid_token"</code> for a bad key</td></tr>
</tbody></table></div>`,
    },
  ],
};

const limits: Page = {
  slug: 'reference/limits',
  title: 'Limits',
  lead: 'Sizes and counts the API enforces on this server.',
  sections: [
    {
      id: 'limits',
      title: 'Limits',
      html: `
<div class="table-wrap"><table>
<thead><tr><th scope="col">What</th><th scope="col">Limit</th><th scope="col">Over it</th></tr></thead>
<tbody>
<tr><td>Entry body</td><td>{{MAX_ENTRY}}</td><td><code>413 entry_too_large</code></td></tr>
<tr><td>Entry key</td><td class="num">255 UTF-16 code units</td><td><code>400 invalid_key</code></td></tr>
<tr><td>Project key</td><td class="num">64 characters</td><td><code>npm run key:new</code> refuses it, and the app won't start with it in <code>API_KEYS</code></td></tr>
<tr><td><code>Content-Type</code></td><td class="num">127 characters</td><td><code>400 invalid_content_type</code></td></tr>
<tr><td>Entries per list page</td><td class="num">100 by default, 1000 at most</td><td>Capped at 1000</td></tr>
<tr><td>Stored versions</td><td class="num">1, the current one</td><td>Older versions aren't kept</td></tr>
</tbody></table></div>`,
    },
  ],
};

export const categories: Category[] = [
  { title: 'Getting started', pages: [overview, authentication] },
  { title: 'Entries', pages: [data, store, read, list, edit, del] },
  { title: 'Reference', pages: [errors, headers, limits] },
];
