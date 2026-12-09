const test = require('node:test');
const assert = require('node:assert/strict');
const { toMinutes, hasTimeOverlap, isValidReview } = require('../utils/bookingRules');

test('toMinutes converts valid time', () => {
    assert.equal(toMinutes('09:30'), 570);
    assert.equal(toMinutes('20:00'), 1200);
});

test('toMinutes rejects invalid time', () => {
    assert.equal(toMinutes('24:00'), null);
    assert.equal(toMinutes('12:60'), null);
    assert.equal(toMinutes('9:00'), null);
    assert.equal(toMinutes('text'), null);
});

test('booking overlap detects intersection', () => {
    assert.equal(hasTimeOverlap('10:30', 60, [{ servingTime: '10:00', duration: 60 }]), true);
});

test('booking overlap allows adjacent slots', () => {
    assert.equal(hasTimeOverlap('11:00', 60, [{ servingTime: '10:00', duration: 60 }]), false);
});

test('booking overlap detects a booking inside requested interval', () => {
    assert.equal(hasTimeOverlap('10:00', 120, [{ servingTime: '11:00', duration: 30 }]), true);
});

test('invalid requested time is treated as unavailable', () => {
    assert.equal(hasTimeOverlap('25:00', 30, []), true);
});

test('review accepts valid rating and comment', () => {
    assert.equal(isValidReview(5, 'Отличная услуга'), true);
});

test('review rejects rating below range', () => {
    assert.equal(isValidReview(0, 'Хорошо'), false);
});

test('review rejects rating above range', () => {
    assert.equal(isValidReview(6, 'Хорошо'), false);
});

test('review rejects short or empty comment', () => {
    assert.equal(isValidReview(4, '  '), false);
    assert.equal(isValidReview(4, 'ок'), false);
});

test('review rejects too long comment', () => {
    assert.equal(isValidReview(4, 'а'.repeat(1501)), false);
});
