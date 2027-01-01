import { isHintModeSetting, resolveHintMode } from './hint-mode';

describe('hint mode resolution', () => {
  it('shows the answer on a challenge until the gold star is won', () => {
    expect(
      resolveHintMode({
        setting: 'auto',
        override: null,
        isChallenge: true,
        hasClearedChallenge: false,
        level: 1,
      }),
    ).toBe('show');
  });

  it('switches a challenge to find-it mode once the gold star is won', () => {
    expect(
      resolveHintMode({
        setting: 'auto',
        override: null,
        isChallenge: true,
        hasClearedChallenge: true,
        level: 1,
      }),
    ).toBe('find');
  });

  it('shows the answer on level 1 of an ordinary round and hides it above level 1', () => {
    expect(
      resolveHintMode({
        setting: 'auto',
        override: null,
        isChallenge: false,
        hasClearedChallenge: false,
        level: 1,
      }),
    ).toBe('show');

    expect(
      resolveHintMode({
        setting: 'auto',
        override: null,
        isChallenge: false,
        hasClearedChallenge: false,
        level: 2,
      }),
    ).toBe('find');
  });

  it('respects an explicit global setting over the automatic rule', () => {
    expect(
      resolveHintMode({
        setting: 'find',
        override: null,
        isChallenge: true,
        hasClearedChallenge: false,
        level: 1,
      }),
    ).toBe('find');

    expect(
      resolveHintMode({
        setting: 'show',
        override: null,
        isChallenge: true,
        hasClearedChallenge: true,
        level: 3,
      }),
    ).toBe('show');
  });

  it('lets the character toggle override both automatic and global settings', () => {
    expect(
      resolveHintMode({
        setting: 'auto',
        override: 'show',
        isChallenge: true,
        hasClearedChallenge: true,
        level: 3,
      }),
    ).toBe('show');

    expect(
      resolveHintMode({
        setting: 'show',
        override: 'find',
        isChallenge: true,
        hasClearedChallenge: false,
        level: 1,
      }),
    ).toBe('find');
  });

  it('validates stored hint mode settings', () => {
    expect(isHintModeSetting('auto')).toBe(true);
    expect(isHintModeSetting('show')).toBe(true);
    expect(isHintModeSetting('find')).toBe(true);
    expect(isHintModeSetting('invalid')).toBe(false);
    expect(isHintModeSetting(null)).toBe(false);
  });
});
