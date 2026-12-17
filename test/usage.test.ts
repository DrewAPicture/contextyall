// The /usage reference pages. They need no database, so these always run.
import { describe, expect, it } from 'vitest';
import request from 'supertest';
import type { Knex } from 'knex';
import { createApp } from '../src/app';
import { categories } from '../src/usage/content';
import { describeBytes, href } from '../src/usage/render';

// The usage routes never touch the database.
const app = createApp({} as Knex, { maxEntryBytes: 2048 });
const pages = categories.flatMap((c) => c.pages);

describe('/usage', () => {
  it.each(pages.map((p) => [href(p)]))('serves %s', async (path) => {
    const res = await request(app).get(path).set('Host', 'docs.example.test');
    expect(res.status).toBe(200);
    expect(res.type).toBe('text/html');
    expect(res.text).toContain('aria-current="page"');
    // Placeholders are filled in.
    expect(res.text).not.toMatch(/\{\{[A-Z_]+\}\}/);
  });

  it('marks the current page and lists its sections in the nav', async () => {
    const res = await request(app).get('/usage/entries/edit');
    expect(res.text).toMatch(/<a href="\/usage\/entries\/edit" aria-current="page">Edit an entry<\/a><ul class="toc">/);
    expect(res.text).toContain('<a href="#if-match">Guard against lost updates</a>');
  });

  it('fills in the request origin and the configured entry size limit', async () => {
    const res = await request(app).get('/usage').set('Host', 'docs.example.test');
    expect(res.text).toContain('BASE=http://docs.example.test/v1/projects/my-app');
    const limits = await request(app).get('/usage/reference/limits');
    expect(limits.text).toContain(describeBytes(2048));
  });

  it('escapes the Host header', async () => {
    const res = await request(app).get('/usage').set('Host', 'x"><script>');
    expect(res.text).not.toContain('"><script>');
  });

  it('only prints an http(s) origin with a well-formed host, and keeps pages out of shared caches', async () => {
    const res = await request(app).get('/usage')
      .set('Host', 'docs.example.test')
      .set('X-Forwarded-Proto', 'https://attacker.example/x?');
    expect(res.text).toContain('BASE=https://docs.example.test/v1/projects/my-app');
    expect(res.text).not.toContain('attacker.example');
    const bad = await request(app).get('/usage').set('Host', 'attacker.example/x?');
    expect(bad.text).toContain('BASE=http://localhost/v1/projects/my-app');
    expect(res.headers['cache-control']).toBe('private, max-age=300');
    expect(res.headers.vary).toMatch(/Host/);
    expect(res.headers.vary).toMatch(/X-Forwarded-Host/);
  });

  it('prints the forwarded host when a proxy rewrites Host', async () => {
    const res = await request(app).get('/usage')
      .set('Host', '127.0.0.1:3000')
      .set('X-Forwarded-Host', 'app.example.test')
      .set('X-Forwarded-Proto', 'https');
    expect(res.text).toContain('BASE=https://app.example.test/v1/projects/my-app');
    expect(res.text).not.toContain('127.0.0.1');
    const bad = await request(app).get('/usage')
      .set('Host', 'docs.example.test')
      .set('X-Forwarded-Host', 'attacker.example/x?');
    expect(bad.text).toContain('BASE=http://localhost/v1/projects/my-app');
  });

  it('accepts a trailing slash', async () => {
    expect((await request(app).get('/usage/entries/store/')).status).toBe(200);
  });

  it('answers an unknown page with an HTML 404', async () => {
    const res = await request(app).get('/usage/nope');
    expect(res.status).toBe(404);
    expect(res.type).toBe('text/html');
    expect(res.text).toContain('Page not found');
  });

  it('serves the stylesheet and script', async () => {
    const css = await request(app).get('/usage/assets/usage.css');
    expect(css.status).toBe(200);
    expect(css.type).toBe('text/css');
    const js = await request(app).get('/usage/assets/usage.js');
    expect(js.status).toBe(200);
    expect(js.type).toBe('text/javascript');
  });

  it('only links to pages and sections that exist', async () => {
    const known = new Set(pages.flatMap((p) => [href(p), ...p.sections.map((s) => `${href(p)}#${s.id}`)]));
    for (const p of pages) {
      const res = await request(app).get(href(p));
      for (const [, link] of res.text.matchAll(/href="(\/usage[^"?]*)"/g)) {
        expect(known, `${href(p)} links to ${link}`).toContain(link);
      }
      for (const [, id] of res.text.matchAll(/href="#([^"]+)"/g)) {
        expect(res.text, `${href(p)} links to #${id}`).toContain(`id="${id}"`);
      }
    }
  });

  it('describes byte counts', () => {
    expect(describeBytes(1048576)).toBe('1 MiB (1,048,576 bytes)');
    expect(describeBytes(1024)).toBe('1 KiB (1,024 bytes)');
    expect(describeBytes(1000)).toBe('1,000 bytes');
  });
});
