#!/usr/bin/env node
/* Builds the client-side search index for the wiki.
 *
 *   node tools/build-search-index.js [repoRoot]
 *
 * GitHub Pages runs Jekyll in `build_type: legacy`, so there is no plugin step
 * that could index the pages at build time. Instead this script walks the
 * generated markdown and writes a static JSON file that assets/js/search.js
 * fetches once and filters in the browser.
 *
 * The index holds titles, headings, a short excerpt and the page text, capped
 * per page so the download stays reasonable: the corpus is ~670 KB of markdown,
 * far too much for a sidebar search box, while a 4000-character body per page is
 * ~300 KB raw / ~95 KB gzipped and covers 144 of the 172 pages in full. The file
 * is fetched lazily, only once the visitor actually types something.
 */

const fs = require('fs');
const path = require('path');
const { loadVars } = require('./load-vars');

const repoRoot = process.argv[2] || path.resolve(__dirname, '..');
const vars = loadVars(repoRoot);
const wikiDir = path.join(repoRoot, 'wiki');
const outPath = path.join(repoRoot, 'assets', 'js', 'search-index.json');
const EXCERPT_LENGTH = 160;
// Most body text kept per page for full-text matching. Chosen so the index stays
// under ~100 KB gzipped while covering the whole text of most pages.
const BODY_LENGTH = 4000;

function walk(dir, base = dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, base, out);
    else if (entry.name.endsWith('.md')) out.push(full);
  }
  return out;
}

function readFrontMatter(text) {
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!m) return [{}, text];
  const fm = {};
  for (const line of m[1].split(/\r?\n/)) {
    const kv = line.match(/^([A-Za-z0-9_]+):\s*(.*)$/);
    if (!kv) continue;
    let v = kv[2].trim();
    if (/^".*"$/.test(v) || /^'.*'$/.test(v)) v = v.slice(1, -1);
    fm[kv[1]] = v;
  }
  return [fm, text.slice(m[0].length)];
}

/** Substitutes `{{ site.data.vars.key }}` with its value from _data/vars.yml. */
function resolveLiquid(text) {
  return String(text).replace(
    /\{\{\s*site\.data\.vars\.([A-Za-z0-9_]+)\s*\}\}/g,
    (_m, key) => (key in vars ? vars[key] : _m)
  );
}

/** kramdown's `auto_ids` slug, used to link straight at a heading. */
function slugify(s) {
  return String(s)
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
}

/** Strip the wiki markup that would otherwise show up in results. */
function plain(text) {
  return String(text)
    .replace(/<[^>]+>/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[\[([^\]|]*\|)?([^\]]+)\]\]/g, '$2')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    // ATX heading markers, so "### Safety" indexes as "Safety".
    .replace(/^#{1,6}[ \t]+/gm, '')
    .replace(/[*_`>]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function buildEntry(file) {
  const raw = fs.readFileSync(file, 'utf8');
  const [fm, source] = readFrontMatter(raw);
  if (!fm.permalink) return null;

  // Resolve Liquid before indexing, so the body text a visitor can search for is
  // the rendered value rather than the `{{ site.data.vars.* }}` template.
  const body = resolveLiquid(source);

  const headings = [];
  for (const m of body.matchAll(/^(#{2,3})\s+(.+?)\s*$/gm)) {
    const text = plain(m[2]);
    if (!text) continue;
    headings.push({ t: text, a: slugify(m[2]) });
  }

  // First block of real prose, skipping headings, tables, lists and html blocks.
  let excerpt = '';
  for (const block of body.split(/\r?\n\s*\r?\n/)) {
    const line = block.trim();
    if (!line) continue;
    if (/^(#{1,6}\s|\||<|\{|!|\*|-|\d+\.|===)/.test(line)) continue;
    excerpt = plain(line);
    if (excerpt) break;
  }
  if (excerpt.length > EXCERPT_LENGTH) excerpt = excerpt.slice(0, EXCERPT_LENGTH).trimEnd() + '…';

  // Whole-page text for full-text matching, capped so the index stays small.
  const bodyText = plain(body);

  return {
    u: fm.permalink,
    t: plain(fm.title || ''),
    h: headings,
    e: excerpt,
    x: bodyText.length > BODY_LENGTH ? bodyText.slice(0, BODY_LENGTH) : bodyText,
  };
}

function main() {
  const files = walk(wikiDir).sort();
  const entries = files.map(buildEntry).filter(Boolean);
  entries.sort((a, b) => a.u.localeCompare(b.u));
  const json = JSON.stringify(entries) + '\n';
  fs.writeFileSync(outPath, json);
  const full = entries.filter((e) => e.x.length < BODY_LENGTH).length;
  console.log(`pages:  ${entries.length}`);
  console.log(`headings: ${entries.reduce((n, e) => n + e.h.length, 0)}`);
  console.log(`body:   ${full}/${entries.length} pages indexed in full (cap ${BODY_LENGTH} chars)`);
  console.log(`size:   ${(json.length / 1024).toFixed(1)} KB -> ${path.relative(repoRoot, outPath)}`);
}

main();
