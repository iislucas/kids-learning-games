import { describe, expect, it } from 'vitest';
import {
  angleFromPoint,
  applyDraggedHour,
  applyDraggedMinute,
  formatDigital,
  formatTimeEnglish,
  formatTimeFrench,
  handAngles,
  isValidClockTime,
  normaliseTime,
  sameClockTime,
  stepHours,
  stepMinutes,
} from './clock-time';

describe('clock-time math', () => {
  it('normalises hours into 1..12 and minutes into 0..59', () => {
    expect(normaliseTime(12, 0)).toEqual({ hours: 12, minutes: 0 });
    expect(normaliseTime(0, 15)).toEqual({ hours: 12, minutes: 15 });
    expect(normaliseTime(12, 60)).toEqual({ hours: 1, minutes: 0 });
    expect(normaliseTime(1, -15)).toEqual({ hours: 12, minutes: 45 });
    expect(normaliseTime(12, -5)).toEqual({ hours: 11, minutes: 55 });
    expect(normaliseTime(13, 30)).toEqual({ hours: 1, minutes: 30 });
  });

  it('validates 12-hour clock times', () => {
    expect(isValidClockTime({ hours: 1, minutes: 0 })).toBe(true);
    expect(isValidClockTime({ hours: 12, minutes: 59 })).toBe(true);
    expect(isValidClockTime({ hours: 0, minutes: 0 })).toBe(false);
    expect(isValidClockTime({ hours: 13, minutes: 0 })).toBe(false);
    expect(isValidClockTime({ hours: 3, minutes: 60 })).toBe(false);
    expect(isValidClockTime({ hours: 3, minutes: -1 })).toBe(false);
  });

  it('compares clock times cleanly', () => {
    expect(sameClockTime({ hours: 3, minutes: 30 }, { hours: 3, minutes: 30 })).toBe(true);
    expect(sameClockTime({ hours: 3, minutes: 30 }, { hours: 3, minutes: 15 })).toBe(false);
  });

  it('steps minutes and hours across the 12 o\'clock boundary', () => {
    expect(stepMinutes({ hours: 11, minutes: 45 }, 15)).toEqual({ hours: 12, minutes: 0 });
    expect(stepMinutes({ hours: 12, minutes: 0 }, -15)).toEqual({ hours: 11, minutes: 45 });
    expect(stepHours({ hours: 12, minutes: 30 }, 1)).toEqual({ hours: 1, minutes: 30 });
    expect(stepHours({ hours: 1, minutes: 30 }, -1)).toEqual({ hours: 12, minutes: 30 });
  });

  it('computes realistic continuous hour-hand and minute-hand angles', () => {
    expect(handAngles({ hours: 12, minutes: 0 })).toEqual({ hour: 0, minute: 0 });
    expect(handAngles({ hours: 3, minutes: 0 })).toEqual({ hour: 90, minute: 0 });
    expect(handAngles({ hours: 3, minutes: 30 })).toEqual({ hour: 105, minute: 180 });
    expect(handAngles({ hours: 3, minutes: 45 })).toEqual({ hour: 112.5, minute: 270 });
    expect(handAngles({ hours: 6, minutes: 15 })).toEqual({ hour: 187.5, minute: 90 });
  });

  it('measures clockwise angles from 12 o\'clock', () => {
    expect(angleFromPoint(0, -10)).toBeCloseTo(0);
    expect(angleFromPoint(10, 0)).toBeCloseTo(90);
    expect(angleFromPoint(0, 10)).toBeCloseTo(180);
    expect(angleFromPoint(-10, 0)).toBeCloseTo(270);
  });

  it('advances or retreats the hour when dragging the minute hand across 12', () => {
    // 3:45 -> clockwise to 12 o'clock becomes 4:00
    expect(applyDraggedMinute({ hours: 3, minutes: 45 }, 0, 15)).toEqual({
      hours: 4,
      minutes: 0,
    });
    // 4:00 -> counter-clockwise to 9 o'clock becomes 3:45
    expect(applyDraggedMinute({ hours: 4, minutes: 0 }, 270, 15)).toEqual({
      hours: 3,
      minutes: 45,
    });
    // 11:55 -> clockwise to 12:00 wraps to 12:00
    expect(applyDraggedMinute({ hours: 11, minutes: 55 }, 2, 5)).toEqual({
      hours: 12,
      minutes: 0,
    });
    // 3:00 -> straight to 6 o'clock (30 min) stays on 3:30 without flipping hour
    expect(applyDraggedMinute({ hours: 3, minutes: 0 }, 180, 15)).toEqual({
      hours: 3,
      minutes: 30,
    });
  });

  it('tracks the finger smoothly when dragging the hour hand', () => {
    // At :00, pointing at 3 (90 deg) -> 3:00
    expect(applyDraggedHour({ hours: 12, minutes: 0 }, 90)).toEqual({
      hours: 3,
      minutes: 0,
    });
    // At :30, pointing halfway between 3 and 4 (105 deg) -> 3:30
    expect(applyDraggedHour({ hours: 12, minutes: 30 }, 105)).toEqual({
      hours: 3,
      minutes: 30,
    });
    // At :45, pointing near 12 (352.5 deg) -> 11:45
    expect(applyDraggedHour({ hours: 6, minutes: 45 }, 352.5)).toEqual({
      hours: 11,
      minutes: 45,
    });
  });
});

describe('clock-time formatting', () => {
  it('formats digital 12-hour times with padded minutes', () => {
    expect(formatDigital({ hours: 3, minutes: 0 })).toBe('3:00');
    expect(formatDigital({ hours: 3, minutes: 5 })).toBe('3:05');
    expect(formatDigital({ hours: 12, minutes: 45 })).toBe('12:45');
  });

  it('formats natural English clock words', () => {
    expect(formatTimeEnglish({ hours: 3, minutes: 0 })).toBe("3 o'clock");
    expect(formatTimeEnglish({ hours: 3, minutes: 15 })).toBe('quarter past 3');
    expect(formatTimeEnglish({ hours: 3, minutes: 30 })).toBe('half past 3');
    expect(formatTimeEnglish({ hours: 3, minutes: 45 })).toBe('quarter to 4');
    expect(formatTimeEnglish({ hours: 12, minutes: 45 })).toBe('quarter to 1');
    expect(formatTimeEnglish({ hours: 7, minutes: 20 })).toBe('20 past 7');
    expect(formatTimeEnglish({ hours: 7, minutes: 50 })).toBe('10 to 8');
    expect(formatTimeEnglish({ hours: 5, minutes: 1 })).toBe('1 minute past 5');
    expect(formatTimeEnglish({ hours: 5, minutes: 7 })).toBe('7 minutes past 5');
    expect(formatTimeEnglish({ hours: 5, minutes: 59 })).toBe('1 minute to 6');
    expect(formatTimeEnglish({ hours: 5, minutes: 53 })).toBe('7 minutes to 6');
  });

  it('formats natural French clock words including singular 1 heure and midi', () => {
    expect(formatTimeFrench({ hours: 12, minutes: 0 })).toBe('midi');
    expect(formatTimeFrench({ hours: 12, minutes: 15 })).toBe('midi et quart');
    expect(formatTimeFrench({ hours: 12, minutes: 30 })).toBe('midi et demi');
    expect(formatTimeFrench({ hours: 12, minutes: 45 })).toBe('1 heure moins le quart');
    expect(formatTimeFrench({ hours: 1, minutes: 0 })).toBe('1 heure');
    expect(formatTimeFrench({ hours: 1, minutes: 30 })).toBe('1 heure et demie');
    expect(formatTimeFrench({ hours: 3, minutes: 0 })).toBe('3 heures');
    expect(formatTimeFrench({ hours: 3, minutes: 15 })).toBe('3 heures et quart');
    expect(formatTimeFrench({ hours: 3, minutes: 30 })).toBe('3 heures et demie');
    expect(formatTimeFrench({ hours: 3, minutes: 45 })).toBe('4 heures moins le quart');
    expect(formatTimeFrench({ hours: 11, minutes: 45 })).toBe('midi moins le quart');
    expect(formatTimeFrench({ hours: 7, minutes: 20 })).toBe('7 heures 20');
    expect(formatTimeFrench({ hours: 7, minutes: 50 })).toBe('8 heures moins 10');
    expect(formatTimeFrench({ hours: 11, minutes: 55 })).toBe('midi moins 5');
  });
});
