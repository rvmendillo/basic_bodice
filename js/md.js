// Markdown subset for the typed class notes. Pure: it returns a block tree and never builds HTML. The app builds the
// page from the tree with createElement and text nodes, so markup in the text always shows as plain text.
//
// Blocks: # to ###### headings; paragraphs (lines joined); - * or 1. lists, nested by indent; | tables (a |---| row
// marks the row above it as the header); > quotes. A blank line ends a block.
// Inline: **bold**, *italic*, `code`; [text](url) and ![alt](src) give their text only; \ escapes punctuation.
//
// Block  = { type: 'heading', level, children } | { type: 'paragraph', children } | { type: 'quote', blocks }
//        | { type: 'list', ordered, start, items: [{ children, blocks }] } | { type: 'table', head, rows }
//          (head: Inline[][] or null; rows: Inline[][][]; blocks of an item: its nested lists)
// Inline = { type: 'text' | 'code', text } | { type: 'strong' | 'em', children }

const HEADING = /^ {0,3}(#{1,6})(?:[ \t]+(.*?))?(?:[ \t]+#+)?[ \t]*$/;
const ITEM = /^([ \t]*)(?:[-*]|(\d{1,9})\.)[ \t]+(.*)$/;
const QUOTE = /^ {0,3}>/;
const TABLE_ROW = /^ {0,3}\|/;
const SEP_CELL = /^:?-+:?$/;
const LINK = /^!?\[([^\]]*)\]\([^()\s]*(?:\s+"[^"]*")?\)/;
const PUNCT = /[!-/:-@[-`{-~]/; // ASCII punctuation, which \ escapes

const startsBlock = (line) => HEADING.test(line) || ITEM.test(line) || QUOTE.test(line) || TABLE_ROW.test(line);
const indentOf = (ws) => ws.replace(/\t/g, '    ').length;

/** Markdown text -> block tree. */
export function parseMarkdown(text) {
  return parseBlocks(String(text).replace(/\r\n?/g, '\n').split('\n'));
}

function parseBlocks(lines) {
  const blocks = [];
  for (let i = 0; i < lines.length;) {
    const line = lines[i];
    const h = HEADING.exec(line);
    if (!line.trim()) {
      i++;
    } else if (h) {
      blocks.push({ type: 'heading', level: h[1].length, children: parseInline(h[2] || '') });
      i++;
    } else if (QUOTE.test(line)) {
      const inner = [];
      for (; i < lines.length && QUOTE.test(lines[i]); i++) inner.push(lines[i].replace(/^ {0,3}> ?/, ''));
      blocks.push({ type: 'quote', blocks: parseBlocks(inner) });
    } else if (TABLE_ROW.test(line)) {
      const rows = [];
      for (; i < lines.length && TABLE_ROW.test(lines[i]); i++) rows.push(cells(lines[i]));
      blocks.push(table(rows));
    } else if (ITEM.test(line)) {
      const { list, next } = parseList(lines, i);
      blocks.push(list);
      i = next;
    } else {
      const text = [];
      for (; i < lines.length && lines[i].trim() && !startsBlock(lines[i]); i++) text.push(lines[i].trim());
      blocks.push({ type: 'paragraph', children: parseInline(text.join(' ')) });
    }
  }
  return blocks;
}

/** A list and the lists nested in it, from line i. Deeper indent nests; the other kind of list at the same depth starts a new list. */
function parseList(lines, i) {
  const newList = (m) => ({ type: 'list', ordered: m[2] !== undefined, start: m[2] === undefined ? 1 : Number(m[2]), items: [] });
  const first = ITEM.exec(lines[i]);
  const root = newList(first);
  const stack = [{ indent: indentOf(first[1]), list: root }];
  for (; i < lines.length && lines[i].trim(); i++) {
    const m = ITEM.exec(lines[i]);
    const top = stack[stack.length - 1];
    if (!m) {
      if (startsBlock(lines[i])) break; // a heading, quote or table
      const items = top.list.items;
      items[items.length - 1].text += ` ${lines[i].trim()}`; // the item's text goes on
      continue;
    }
    const indent = indentOf(m[1]);
    while (stack.length > 1 && indent < stack[stack.length - 1].indent) stack.pop();
    let at = stack[stack.length - 1];
    if (indent > at.indent || (m[2] !== undefined) !== at.list.ordered) {
      if (indent <= at.indent && stack.length === 1) break; // the other kind of list: a new block
      if (indent <= at.indent) stack.pop(); // the other kind, nested: a new list in the same item
      const parent = stack[stack.length - 1].list.items;
      at = { indent, list: newList(m) };
      parent[parent.length - 1].blocks.push(at.list);
      stack.push(at);
    }
    at.list.items.push({ text: m[3], blocks: [] });
  }
  const done = (list) => ({ ...list, items: list.items.map((it) => ({ children: parseInline(it.text), blocks: it.blocks.map(done) })) });
  return { list: done(root), next: i };
}

/** Cells of a | row: the outer pipes dropped, \| kept as a pipe. */
function cells(line) {
  const s = line.trim();
  const out = [];
  let cell = '';
  for (let i = 1; i < s.length; i++) {
    if (s[i] === '\\' && s[i + 1] === '|') { cell += '|'; i++; } else if (s[i] === '|') { out.push(cell.trim()); cell = ''; } else cell += s[i];
  }
  if (cell.trim()) out.push(cell.trim()); // a row without the closing pipe
  return out;
}

function table(rows) {
  const isSep = (r) => r.length > 0 && r.every((c) => SEP_CELL.test(c));
  const head = rows.length > 1 && isSep(rows[1]) ? rows[0] : null; // only the row after the first marks a header
  const body = rows.slice(head ? 2 : 0); // a later all-dash row ("| - | - |", meaning none) is data
  return { type: 'table', head: head && head.map(parseInline), rows: body.map((r) => r.map(parseInline)) };
}

/** Index of the * (n = 1) or ** (n = 2) that closes emphasis whose text starts at `from`, or -1. */
function closer(s, from, n) {
  if (from >= s.length || /\s/.test(s[from])) return -1;
  for (let j = from + 1; j < s.length; j++) {
    const code = s[j] === '`' ? s.indexOf('`', j + 1) : -1;
    if (s[j] === '\\' || code > j + 1) { j = Math.max(j + 1, code); continue; } // escapes and code spans
    if (s[j] !== '*' || /\s/.test(s[j - 1])) continue;
    if (n === 2 ? s[j + 1] === '*' : s[j + 1] !== '*' && s[j - 1] !== '*') return j;
  }
  return -1;
}

function parseInline(s) {
  const out = [];
  let text = '';
  const push = (node) => {
    if (node.type === 'text') { text += node.text; return; }
    if (text) out.push({ type: 'text', text });
    text = '';
    out.push(node);
  };
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    const code = c === '`' ? s.indexOf('`', i + 1) : -1;
    const n = c === '*' ? (s[i + 1] === '*' ? 2 : 1) : 0;
    const end = n ? closer(s, i + n, n) : -1;
    const link = c === '[' || (c === '!' && s[i + 1] === '[') ? LINK.exec(s.slice(i)) : null;
    if (c === '\\' && PUNCT.test(s[i + 1] || '')) {
      push({ type: 'text', text: s[++i] });
    } else if (code > i + 1) {
      push({ type: 'code', text: s.slice(i + 1, code) });
      i = code;
    } else if (end > 0) {
      push({ type: n === 2 ? 'strong' : 'em', children: parseInline(s.slice(i + n, end)) });
      i = end + n - 1;
    } else if (link) {
      parseInline(link[1]).forEach(push); // the text only: no link is ever made
      i += link[0].length - 1;
    } else {
      push({ type: 'text', text: c });
    }
  }
  if (text) out.push({ type: 'text', text });
  return out;
}
