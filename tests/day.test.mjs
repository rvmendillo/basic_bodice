import test from 'node:test';
import assert from 'node:assert/strict';
import { today, shortDay, clockTime, plusDays } from '../js/day.js';

test('today: the day where the person is, not the UTC one', () => {
  const was = process.env.TZ, morning = new Date('2026-12-26T22:30:00Z'); // 6:30 in the morning of the 27th in Manila
  try {
    process.env.TZ = 'Asia/Manila'; assert.equal(today(morning), '2026-12-27');
    process.env.TZ = 'America/New_York'; assert.equal(today(morning), '2026-12-26');
    assert.equal(today(new Date(2026, 0, 5)), '2026-01-05');
  } finally { if (was === undefined) delete process.env.TZ; else process.env.TZ = was; }
  assert.match(today(), /^\d{4}-\d\d-\d\d$/);
});
test('a day in a list: short, with its year only when it is another one', () => {
  assert.equal(shortDay('2027-01-05', '2027-12-27'), 'Jan 5'); assert.equal(shortDay('2026-12-27', '2027-01-05'), 'Dec 27, 2026');
  assert.equal(shortDay(''), ''); assert.equal(shortDay(null), ''); assert.match(shortDay(today()), /^[A-Z][a-z]{2} \d{1,2}$/);
});
test('a time of day as people say it', () => {
  assert.deepEqual(['00:05', '09:30', '12:00', '14:30', '23:59', '', null].map(clockTime), ['12:05 AM', '9:30 AM', '12:00 PM', '2:30 PM', '11:59 PM', '', '']);
});
test('days later and earlier, over months and years, whatever the time zone', () => {
  const was = process.env.TZ;
  try {
    for (const tz of ['Asia/Manila', 'America/New_York', 'UTC']) {
      process.env.TZ = tz;
      assert.equal(plusDays('2027-02-27', 2), '2027-03-01'); assert.equal(plusDays('2026-12-31', 1), '2027-01-01'); assert.equal(plusDays('2027-03-01', -1), '2027-02-28');
    }
  } finally { if (was === undefined) delete process.env.TZ; else process.env.TZ = was; }
});
