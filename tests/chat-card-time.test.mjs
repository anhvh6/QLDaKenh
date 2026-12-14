import assert from 'node:assert/strict';
import test from 'node:test';
import {formatChatCardTime} from '../public/chat-card-time.js';

const now = Date.parse('2026-12-14T09:10:00Z');

test('chat cards show time today, time and Hôm qua yesterday, and DD/MM for older activity', () => {
 assert.equal(formatChatCardTime('2026-12-14T02:05:00Z', now), '09:05');
 assert.equal(formatChatCardTime('2026-12-13T01:09:00Z', now), '08:09 Hôm qua');
 assert.equal(formatChatCardTime('2026-12-12T15:00:00Z', now), '12/12');
 assert.equal(formatChatCardTime('2026-03-02T15:00:00Z', now), '02/03');
});

test('Vietnam midnight changes the label even while the UTC date stays the same', () => {
 const stamp = Date.parse('2026-12-14T16:59:00Z');
 assert.equal(formatChatCardTime(stamp, Date.parse('2026-12-14T16:59:59Z')), '23:59');
 assert.equal(formatChatCardTime(stamp, Date.parse('2026-12-14T17:00:00Z')), '23:59 Hôm qua');
 assert.equal(formatChatCardTime('2026-12-14T17:00:00Z', Date.parse('2026-12-14T17:00:00Z')), '00:00');
 assert.equal(formatChatCardTime('2026-12-13T16:59:00Z', Date.parse('2026-12-14T17:00:00Z')), '13/12');
});

test('yesterday crosses the Vietnam calendar year boundary', () => {
 assert.equal(formatChatCardTime('2026-12-31T16:58:00Z', new Date('2026-12-31T17:00:00Z')), '23:58 Hôm qua');
});

test('missing, invalid and unsynced timestamps produce no label', () => {
 for (const stamp of [undefined, '', 0, 'invalid']) {
  assert.equal(formatChatCardTime(stamp, now), '');
 }
});
