import assert from 'node:assert/strict';
import test from 'node:test';
import { getLibrevilleWeek } from '../lib/newsletter-schedule.mjs';

test('only opens the send window on Friday at exactly 17:00 Libreville time', () => {
  const before = getLibrevilleWeek(new Date('2026-11-27T15:59:00.000Z'));
  const scheduled = getLibrevilleWeek(new Date('2026-11-27T16:00:00.000Z'));
  const after = getLibrevilleWeek(new Date('2026-11-27T16:01:00.000Z'));

  assert.equal(before.isScheduledTime, false);
  assert.equal(scheduled.isScheduledTime, true);
  assert.equal(after.isScheduledTime, false);
  assert.equal(scheduled.weekOf, '2026-11-23');
});

test('never sends on Saturday', () => {
  const saturday = getLibrevilleWeek(new Date('2026-11-28T00:00:00.000Z'));

  assert.equal(saturday.isScheduledTime, false);
});
