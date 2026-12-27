import test from 'node:test';
import assert from 'node:assert/strict';
import { today } from '../js/day.js';

test('today: the day where the person is, not the UTC one', () => {
  const was = process.env.TZ, morning = new Date('2026-12-26T22:30:00Z'); // 6:30 in the morning of the 27th in Manila
  try {
    process.env.TZ = 'Asia/Manila'; assert.equal(today(morning), '2026-12-27');
    process.env.TZ = 'America/New_York'; assert.equal(today(morning), '2026-12-26');
    assert.equal(today(new Date(2026, 0, 5)), '2026-01-05');
  } finally { if (was === undefined) delete process.env.TZ; else process.env.TZ = was; }
  assert.match(today(), /^\d{4}-\d\d-\d\d$/);
});
