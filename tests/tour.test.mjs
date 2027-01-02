// The walkthrough's steps (1.41.0, story 10.11): every step names a screen, a control on it, a title and what to say;
// the controls exist in the page; the ones that wait for a tap are the tabs and buttons that move between screens.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TOURS, tourOf } from '../js/tour.js';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

test('each layout has its tour; an unknown layout gets the dressmaker\'s', () => {
  assert.equal(tourOf('designer'), TOURS.designer);
  assert.equal(tourOf('dressmaker'), TOURS.dressmaker);
  assert.equal(tourOf('studio'), TOURS.studio);
  assert.equal(tourOf('tailor'), TOURS.dressmaker);
  assert.ok(Object.isFrozen(TOURS) && Object.values(TOURS).every((t) => Object.isFrozen(t)));
});

test('every step: a screen and a control in the page, a short title, plain text; the last says how to see it again', () => {
  for (const [name, steps] of Object.entries(TOURS)) {
    assert.ok(steps.length >= 6 && steps.length <= 12, name);
    for (const s of steps) {
      assert.match(s.view, /^view-[a-z0-9-]+$/); assert.ok(html.includes(`id="${s.view}"`), s.view);
      const id = /^#([a-z0-9-]+)/.exec(s.target)?.[1], view = /data-view="([a-z0-9-]+)"/.exec(s.target)?.[1];
      const screen = html.slice(html.indexOf(`id="${s.view}"`), html.indexOf('</section>', html.indexOf(`id="${s.view}"`)));
      assert.ok((id && screen.includes(`id="${id}"`)) || (view && html.includes(`data-view="${view}"`)), `${s.target} on ${s.view}`);
      assert.ok(s.title.length <= 24 && s.text.length <= 180, s.title);
      assert.ok(!/[<>]/.test(s.text + s.title), 'text only');
      assert.ok(s.act === undefined || s.act === 'click', s.title); assert.ok(!s.tab || html.includes(`data-view="${s.tab}"`), s.title);
      if (s.act) assert.match(s.target, /^\.tab\[|^#btn-|^#[a-z-]+$/, 'only taps that move between screens are waited for');
    }
    assert.match(steps.at(-1).text, /About › Take the tour shows it again/);
  }
});
