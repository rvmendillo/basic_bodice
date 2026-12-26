// The 3D person's look and the colour picker's colour maths.
import { existsSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanLook, DEFAULT_LOOK, HAIRSTYLES, PRESETS } from '../js/look.js';
import { parseColor, toHex, toRgbaText, rgbToHsv, hsvToRgb } from '../js/colorpicker.js';
import { sanitize } from '../js/profiles.js';

test('a look: anything stored becomes a valid one; bad fields fall back one by one', () => {
  assert.deepEqual(cleanLook(null), { ...DEFAULT_LOOK, face: {} });
  const l = cleanLook({ sex: 'male', hair: '', hairColor: '#ABCDEF80', skin: 'red', eyes: '#123', fabric: '#11223344', face: { 'nose-scale-horiz-incr': 2, 'chin-x': -0.3, 'Bad Key': 1, x: 'n' } });
  assert.deepEqual(l, { sex: 'male', hair: '', hairColor: '#abcdef80', skin: DEFAULT_LOOK.skin, eyes: DEFAULT_LOOK.eyes, fabric: '#11223344', face: { 'nose-scale-horiz-incr': 1, 'chin-x': -0.3 } });
  assert.equal(cleanLook({ hair: 'mohawk' }).hair, DEFAULT_LOOK.hair);
  assert.equal(cleanLook({ face: Object.fromEntries(Array.from({ length: 80 }, (_, i) => [`k${i}`, 0.1])) }).face.k59, 0.1);
  assert.equal(Object.keys(cleanLook({ face: Object.fromEntries(Array.from({ length: 120 }, (_, i) => [`k${i}`, 0.1])) }).face).length, 100);
  assert.ok(Object.keys(HAIRSTYLES).length === 65 && Object.keys(HAIRSTYLES).every((h) => existsSync(new URL(`../assets/hair-${h}.bin`, import.meta.url))) && PRESETS.skin.every((c) => /^#[0-9a-f]{8}$/.test(c)));
  const d = sanitize({ profiles: [{ name: 'A', look: { sex: 'male' } }, { name: 'B' }] });
  assert.equal(d.profiles[0].look.sex, 'male');
  assert.equal(d.profiles[1].look, undefined, 'a profile never customized has no look');
});

test('colours: hex with and without alpha, rgb() and rgba() with numbers or percentages; anything else refused', () => {
  assert.deepEqual(parseColor('#3D5A80'), { r: 61, g: 90, b: 128, a: 1 });
  assert.deepEqual(parseColor('#3d5a8080'), { r: 61, g: 90, b: 128, a: 128 / 255 });
  assert.deepEqual(parseColor('#fa0'), { r: 255, g: 170, b: 0, a: 1 });
  assert.deepEqual(parseColor('#fa08'), { r: 255, g: 170, b: 0, a: 136 / 255 });
  assert.deepEqual(parseColor('rgba(61, 90, 128, 0.5)'), { r: 61, g: 90, b: 128, a: 0.5 });
  assert.deepEqual(parseColor('rgb(100% 0% 50% / 25%)'), { r: 255, g: 0, b: 128, a: 0.25 });
  assert.deepEqual(parseColor(' RGB(1,2,3) '), { r: 1, g: 2, b: 3, a: 1 });
  for (const bad of ['', 'red', '#12', '#1234567', 'rgb(300, 0, 0)', 'rgba(0,0,0,2)', null]) assert.equal(parseColor(bad), null, String(bad));
  assert.equal(toHex({ r: 61, g: 90, b: 128, a: 0.5 }), '#3d5a8080');
  assert.equal(toHex({ r: 300, g: -4, b: 0 }), '#ff0000ff');
  assert.equal(toRgbaText({ r: 61, g: 90, b: 128, a: 0.501 }), 'rgba(61, 90, 128, 0.5)');
  assert.equal(toRgbaText({ r: 1, g: 2, b: 3 }), 'rgba(1, 2, 3, 1)');
});

test('colours: HSV round trip for every hue sector, greys and black', () => {
  for (const c of [{ r: 255, g: 0, b: 0 }, { r: 255, g: 200, b: 0 }, { r: 0, g: 255, b: 100 }, { r: 0, g: 120, b: 255 }, { r: 200, g: 0, b: 255 }, { r: 255, g: 0, b: 120 }, { r: 128, g: 128, b: 128 }, { r: 0, g: 0, b: 0 }]) {
    assert.deepEqual(hsvToRgb(rgbToHsv(c)), c);
  }
  assert.deepEqual(rgbToHsv({ r: 0, g: 0, b: 0 }), { h: 0, s: 0, v: 0 });
});
