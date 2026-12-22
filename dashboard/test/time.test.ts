import { describe, expect, it } from 'vitest';
import { duration, toInstant, weekStart } from '../src/lib/time';

describe('time', () => {
  it('formats durations', () => {
    expect(duration(0)).toBe('0m');
    expect(duration(480)).toBe('8h');
    expect(duration(485)).toBe('8h 05m');
  });

  it('starts weeks on Sunday', () => expect(weekStart('2026-12-24')).toBe('2026-12-20'));

  it('converts company time to UTC in winter and summer', () => {
    expect(toInstant('2026-12-21', '09:00', 'Africa/Cairo')).toBe('2026-12-21T07:00:00.000Z');
    expect(toInstant('2026-07-21', '09:00', 'Africa/Cairo')).toBe('2026-07-21T06:00:00.000Z');
    // Clocks go forward at midnight on Friday 24 April 2026.
    expect(toInstant('2026-04-24', '01:30', 'Africa/Cairo')).toBe('2026-04-23T22:30:00.000Z');
  });
});

import { matchState, passwordIsValid } from '../src/lib/password';

describe('new password', () => {
  it('follows the same rules as the API', () => {
    expect(passwordIsValid('TimeTracker-2026')).toBe(true);
    expect(passwordIsValid('lettersonly')).toBe(false);
    expect(passwordIsValid('12345678')).toBe(false);
  });
  it('must be confirmed exactly', () => {
    expect(matchState('Reset-2026', '')).toBe('empty');
    expect(matchState('Reset-2026', 'Reset')).toBe('typing');
    expect(matchState('Reset-2026', 'Reset-2027')).toBe('mismatch');
    expect(matchState('Reset-2026', 'Reset-2026')).toBe('match');
  });
});
