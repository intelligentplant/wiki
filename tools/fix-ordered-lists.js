#!/usr/bin/env node
// Re-join ordered lists that a left-margin block has split apart.
//
// Markdown closes a list the moment a block appears at the left margin. So a
// numbered list whose steps are separated by screenshots, or by bullet
// sub-lists written flush left, turns into one <ol> per step — and every <ol>
// restarts at 1, because `kramdown-parser-gfm` numbers list items by position
// and ignores the literal `2.`/`3.` in the source. The published page then
// reads 1, 1-2, 1, 1, 1... instead of 1-9.
//
// The DokuWiki source kept that content at the same indent as the step it
// belongs to, so the converter emitted it flush left. Indenting it by the
// step's marker width puts it back inside the item and the list stays whole.
//
// Used both as a CLI over `wiki/` and from `convert-dokuwiki.js`, which applies
// it to every page it generates.
//
// Usage: node tools/fix-ordered-lists.js [--dry-run]

const fs = require('fs');
const path = require('path');

// `1. ` / `1) ` at any indent. Group 1 is the leading whitespace.
const ITEM = /^( *)(\d+)[.)][ \t]+/;
const BULLET = /^( *)([-*])[ \t]+/;
const HTML = /^<[a-zA-Z/]/;
const FENCE = /^\s*(?:```|~~~)/;
// Things that mean the list has genuinely ended, so the gap after them is not
// the previous step's continuation and must be left alone: a heading, a quote,
// a table row, or a thematic break.
const STOP = /^(?:#{1,6}[ \t]|>|\||-{3,}$|\*{3,}$|_{3,}$)/;

/**
 * Indent the blocks that sit between two steps of the same ordered list.
 *
 * @param {string[]} lines markdown lines, no front matter
 * @returns {{ lines: string[], fixed: number }}
 */
function fixOrderedLists(lines) {
  const out = lines.slice();
  let fixed = 0;

  // Fence spans, so a code sample between two steps can be lifted into the step
  // whole. Maps the opening fence line to its closing one.
  const closes = new Map();
  {
    let open = -1;
    for (let i = 0; i < out.length; i++) {
      const m = FENCE.exec(out[i]);
      if (!m) continue;
      if (open < 0) open = i;
      else if (out[i].trim()[0] === out[open].trim()[0]) {
        closes.set(open, i);
        open = -1;
      }
    }
  }
  // Lines inside a code sample are never list items.
  const inCode = new Set();
  for (const [a, b] of closes) for (let i = a; i <= b; i++) inCode.add(i);

  const items = [];
  for (let i = 0; i < out.length; i++) {
    if (!inCode.has(i) && ITEM.test(out[i])) items.push(i);
  }

  for (let k = 0; k + 1 < items.length; k++) {
    const from = items[k];
    const to = items[k + 1];

    const prev = ITEM.exec(out[from]);
    const next = ITEM.exec(out[to]);
    // Only re-join within one list: same indent level, and no restart back to
    // 1 after a higher number. A list the converter emitted as all `1.` has
    // prev === next, which is not a restart.
    if (prev[1].length !== next[1].length) continue;
    if (next[2] === '1' && prev[2] !== '1') continue;

    // Everything between the two items has to be absorbable: blank, already
    // indented under the step, a flush-left bullet, a flush-left tag, a whole
    // code sample, or plain prose. A heading, quote, table or rule means the
    // list ended on purpose.
    let absorbable = true;
    for (let i = from + 1; i < to; i++) {
      const line = out[i];
      if (line.trim() === '' || /^\s/.test(line)) continue;
      if (closes.has(i)) {
        // A sample whose closing fence is past the next step is not the step's.
        if (closes.get(i) >= to) absorbable = false;
        i = closes.get(i);
        continue;
      }
      if (inCode.has(i)) continue;
      if (BULLET.test(line) || HTML.test(line)) continue;
      if (STOP.test(line)) {
        absorbable = false;
        break;
      }
    }
    if (!absorbable) continue;

    // Content indent of the step: its marker's full width, e.g. 3 for `1. `.
    // A line already indented that far is inside the item and stays as it is;
    // a line short of it — the converter's 2-space nesting is one space shy of
    // a `1. ` marker — is padded up rather than given a second indent.
    const width = prev[1].length + (prev[0].length - prev[1].length);
    let touched = false;
    for (let i = from + 1; i < to; i++) {
      const line = out[i];
      if (line.trim() === '') continue;
      const have = /^ */.exec(line)[0].length;
      if (have >= width) continue;
      // A code sample moves whole: indenting every line of it by the same
      // amount is what keeps the sample's own content byte-identical.
      const spanEnd = closes.has(i) ? closes.get(i) : i;
      const pad = ' '.repeat(width - have);
      for (let j = i; j <= spanEnd; j++) out[j] = pad + out[j];
      touched = true;
      i = spanEnd;
    }
    if (touched) fixed++;
  }

  return { lines: out, fixed };
}

module.exports = { fixOrderedLists };

if (require.main === module) {
  const root = path.join(__dirname, '..');
  const wikiDir = path.join(root, 'wiki');
  const dryRun = process.argv.includes('--dry-run');

  function walk(dir, found = []) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(p, found);
      else if (entry.name.endsWith('.md')) found.push(p);
    }
    return found;
  }

  let filesChanged = 0;
  let listsRejoined = 0;

  for (const file of walk(wikiDir).sort()) {
    const original = fs.readFileSync(file, 'utf8');
    const eol = original.includes('\r\n') ? '\r\n' : '\n';
    const match = original.match(/^---\r?\n[\s\S]*?\r?\n---\r?\n/);
    const front = match ? match[0] : '';
    const body = original.slice(front.length);

    const { lines, fixed } = fixOrderedLists(body.split(/\r?\n/));
    if (!fixed) continue;

    filesChanged++;
    listsRejoined += fixed;
    process.stdout.write(`${path.relative(root, file)}: ${fixed}\n`);
    if (!dryRun) fs.writeFileSync(file, front + lines.join(eol), 'utf8');
  }

  process.stdout.write(
    `\n${dryRun ? 'Would rejoin' : 'Rejoined'} ${listsRejoined} list(s) in ${filesChanged} file(s).\n`
  );
}
