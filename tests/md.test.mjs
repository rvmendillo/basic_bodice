import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseMarkdown } from '../js/md.js';

const t = (text) => ({ type: 'text', text });
const p = (...children) => ({ type: 'paragraph', children });
/** Inline content of a one-paragraph text. */
const inline = (s) => {
  const blocks = parseMarkdown(s);
  assert.equal(blocks.length, 1, s);
  assert.equal(blocks[0].type, 'paragraph', s);
  return blocks[0].children;
};
/** List items as nested arrays of their plain text: ['a', ['b']] */
const itemsOf = (list) => list.items.flatMap((it) => [it.children.map((c) => c.text).join(''), ...it.blocks.map(itemsOf)]);

test('md: headings # to ######, closing hashes dropped; anything else is a paragraph', () => {
  assert.deepEqual(parseMarkdown('# One\n###### Six\n## Closing ##\n#'), [
    { type: 'heading', level: 1, children: [t('One')] },
    { type: 'heading', level: 6, children: [t('Six')] },
    { type: 'heading', level: 2, children: [t('Closing')] },
    { type: 'heading', level: 1, children: [] },
  ]);
  assert.deepEqual(parseMarkdown('####### seven\n\n#tag'), [p(t('####### seven')), p(t('#tag'))]);
  assert.deepEqual(parseMarkdown('### C#'), [{ type: 'heading', level: 3, children: [t('C#')] }]);
});

test('md: paragraph lines are joined; a blank line ends a block; CRLF is fine', () => {
  assert.deepEqual(parseMarkdown('one\n  two  \nthree\n\nfour\r\nfive'), [p(t('one two three')), p(t('four five'))]);
  assert.deepEqual(parseMarkdown(''), []);
  assert.deepEqual(parseMarkdown('\n \n\t\n'), []);
});

test('md: lists with -, * or 1., nested by indent', () => {
  const [ul, ol] = parseMarkdown('- a\n* b\n1. c\n2. d');
  assert.deepEqual([ul.type, ul.ordered, itemsOf(ul)], ['list', false, ['a', 'b']]);
  assert.deepEqual([ol.ordered, ol.start, itemsOf(ol)], [true, 1, ['c', 'd']]);
  assert.equal(parseMarkdown('3. three\n4. four')[0].start, 3);
  // nesting: deeper indent (spaces or a tab) nests under the item above; less indent goes back out
  const [nest] = parseMarkdown('- a\n  - b\n    - c\n  - d\n- e\n\t- f');
  assert.deepEqual(itemsOf(nest), ['a', ['b', ['c'], 'd'], 'e', ['f']]);
  // the other kind at a nested depth: a second list in the same item; at the top: a new block
  const [mixed, after] = parseMarkdown('- a\n  - b\n  1. c\n- d\n1. e');
  assert.deepEqual(mixed.items[0].blocks.map((l) => [l.ordered, itemsOf(l)]), [[false, ['b']], [true, ['c']]]);
  assert.deepEqual([itemsOf(mixed), after.ordered, itemsOf(after)], [['a', ['b'], ['c'], 'd'], true, ['e']]);
  // an indent between two depths opens a list at that depth
  assert.deepEqual(itemsOf(parseMarkdown('- a\n    - b\n  - c')[0]), ['a', ['b'], ['c']]);
  // a line that starts no block carries the item on; a heading, a blank line or a quote ends the list
  assert.deepEqual(itemsOf(parseMarkdown('- a\n  goes on\nand on')[0]), ['a goes on and on']);
  assert.deepEqual(parseMarkdown('- a\n# H\n- b\n\n- c\n> q').map((b) => b.type), ['list', 'heading', 'list', 'list', 'quote']);
  // paragraphs end where a list starts
  assert.deepEqual(parseMarkdown('A heading line:\n- First').map((b) => b.type), ['paragraph', 'list']);
  // list item text is inline markdown
  assert.deepEqual(parseMarkdown('- **12 3/4**')[0].items[0].children, [{ type: 'strong', children: [t('12 3/4')] }]);
  // not lists: no space after the marker, or bold
  assert.deepEqual(parseMarkdown('-5 degrees\n**1. Bold start**').map((b) => b.type), ['paragraph']);
});

test('md: tables; the |---| row marks the header row above it', () => {
  const [tb] = parseMarkdown('|   | Left | Right |\n|---|:--:|---:|\n| Row A | 1 1/2 | **2 1/4** |\n| Row B | 3 | 4');
  assert.deepEqual(tb.head, [[], [t('Left')], [t('Right')]]);
  assert.deepEqual(tb.rows, [[[t('Row A')], [t('1 1/2')], [{ type: 'strong', children: [t('2 1/4')] }]], [[t('Row B')], [t('3')], [t('4')]]]);
  // no separator: no header row; \| is a pipe inside a cell
  assert.deepEqual(parseMarkdown('| a \\| b | c |\n| d | e |')[0], { type: 'table', head: null, rows: [[[t('a | b')], [t('c')]], [[t('d')], [t('e')]]] });
  // only the row right after the first is a separator: a later all-dash row ("| - |", meaning none) is data; an empty row is kept
  assert.deepEqual(parseMarkdown('| a |\n|---|\n| b |\n| - |\n| |')[0], { type: 'table', head: [[t('a')]], rows: [[[t('b')]], [[t('-')]], [[]]] });
  assert.deepEqual(parseMarkdown('|---|\n| x |')[0], { type: 'table', head: null, rows: [[[t('---')]], [[t('x')]]] });
  assert.deepEqual(parseMarkdown('text\n| a |').map((b) => b.type), ['paragraph', 'table']);
});

test('md: > quotes hold blocks, nested quotes too', () => {
  assert.deepEqual(parseMarkdown('> a\n> b\n>\n> # H\n> - x\n> > deep'), [{ type: 'quote', blocks: [
    p(t('a b')), { type: 'heading', level: 1, children: [t('H')] },
    { type: 'list', ordered: false, start: 1, items: [{ children: [t('x')], blocks: [] }] },
    { type: 'quote', blocks: [p(t('deep'))] },
  ] }]);
  assert.deepEqual(parseMarkdown('> a\nb').map((b) => b.type), ['quote', 'paragraph']);
});

test('md: inline bold, italic, code, link and image text only, escapes', () => {
  assert.deepEqual(inline('a **b** *c* `d` e'), [t('a '), { type: 'strong', children: [t('b')] }, t(' '), { type: 'em', children: [t('c')] }, t(' '), { type: 'code', text: 'd' }, t(' e')]);
  assert.deepEqual(inline('see the [user guide](user-guide.md#x "title") and ![a photo](x.png)'), [t('see the user guide and a photo')]);
  assert.deepEqual(inline('[`js/calc.js`](../js/calc.js)'), [{ type: 'code', text: 'js/calc.js' }]);
  assert.deepEqual(inline('**bold *italic* `co*de`**'), [{ type: 'strong', children: [t('bold '), { type: 'em', children: [t('italic')] }, t(' '), { type: 'code', text: 'co*de' }] }]);
  assert.deepEqual(inline('*a **b** c*'), [{ type: 'em', children: [t('a '), { type: 'strong', children: [t('b')] }, t(' c')] }]);
  assert.deepEqual(inline('*a `*` b*'), [{ type: 'em', children: [t('a '), { type: 'code', text: '*' }, t(' b')] }]);
  assert.deepEqual(inline('\\*not italic\\* \\[x](y) a\\b'), [t('*not italic* [x](y) a\\b')]);
  assert.deepEqual(inline('*a\\*b*'), [{ type: 'em', children: [t('a*b')] }]);
  assert.deepEqual(inline('x\\'), [t('x\\')]);
});

test('md: unclosed or spaced markers stay text', () => {
  for (const s of ['**bold', '**bold*', 'a ** b **', 'a * b * c', '*a**', '``', '`open', '[x](y', '[a [b] c](u)', '2 * 3', '**', '*']) {
    assert.deepEqual(inline(s).map((n) => n.type === 'text' ? n.text : `<${n.type}>`).join(''), s.replace('**bold*', '*<em>'), s);
  }
});

test('md: HTML is text, never markup: <script> and <img onerror> stay as typed', () => {
  const html = '<script>alert(1)</script> <img src=x onerror=alert(1)>';
  assert.deepEqual(parseMarkdown(html), [p(t(html))]);
  const tree = parseMarkdown(`# ${html}\n- ${html}\n| ${html} |\n> ${html}\n\n**${html}**`);
  const types = new Set();
  const texts = [];
  const walk = (x) => { if (Array.isArray(x)) x.forEach(walk); else if (x && typeof x === 'object') { if (x.type) types.add(x.type); if (typeof x.text === 'string') texts.push(x.text); Object.values(x).forEach(walk); } };
  walk(tree);
  assert.deepEqual([...types].sort(), ['heading', 'list', 'paragraph', 'quote', 'strong', 'table', 'text']);
  assert.equal(texts.filter((s) => s.includes(html)).length, 5);
});
