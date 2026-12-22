import { describe, expect, it } from 'vitest';
import { checkRegistration, matchState, passwordChecks, passwordIsValid, registrationRequest } from '@/lib/validation';

const valid = { name: 'Omar Hassan', email: 'omar@example.com', password: 'Shift-2026', confirmPassword: 'Shift-2026' };

describe('password rules', () => {
  it('fill in while typing', () => {
    expect(passwordChecks('').map((check) => check.met)).toEqual([false, false, false]);
    expect(passwordChecks('abc').map((check) => check.met)).toEqual([false, true, false]);
    expect(passwordChecks('abcdefg1').map((check) => check.met)).toEqual([true, true, true]);
  });

  it('accept letters in any script and refuse more than 72 characters', () => {
    expect(passwordIsValid('كلمةالسر2026')).toBe(true);
    expect(passwordIsValid('12345678')).toBe(false);
    expect(passwordIsValid(`a1${'x'.repeat(71)}`)).toBe(false);
  });
});

describe('confirm password', () => {
  it('is neutral while empty or while the start still matches', () => {
    expect(matchState('Shift-2026', '')).toBe('empty');
    expect(matchState('Shift-2026', 'Shi')).toBe('typing');
  });

  it('says so as soon as it differs, and when it matches', () => {
    expect(matchState('Shift-2026', 'Shx')).toBe('mismatch');
    expect(matchState('Shift-2026', 'Shift-20266')).toBe('mismatch');
    expect(matchState('Shift-2026', 'Shift-2026')).toBe('match');
  });

  it('is case sensitive', () => expect(matchState('Shift-2026', 'shift-2026')).toBe('mismatch'));
});

describe('registration form', () => {
  it('has no problems when complete', () => expect(checkRegistration(valid)).toEqual({}));

  it('names every problem', () => {
    expect(checkRegistration({ name: ' A ', email: 'no-at-sign', password: 'short', confirmPassword: '' })).toEqual({
      name: 'Enter your full name.',
      email: 'Enter a valid email address.',
      password: 'Use at least 8 characters, with a letter and a digit.',
      confirmPassword: 'Enter your password again.',
    });
  });

  it('blocks submitting when the passwords differ', () => {
    expect(checkRegistration({ ...valid, confirmPassword: 'Shift-2027' })).toEqual({ confirmPassword: 'The passwords do not match.' });
  });

  it('never sends the confirmation', () => {
    const body = registrationRequest({ ...valid, name: '  Omar Hassan ', email: ' Omar@Example.com ' });
    expect(body).toEqual({ name: 'Omar Hassan', email: 'omar@example.com', password: 'Shift-2026' });
    expect(JSON.stringify(body)).not.toContain('confirm');
  });
});
