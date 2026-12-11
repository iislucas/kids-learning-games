/**
 * Pure 12-hour analog clock math and English/French time formatting.
 *
 * Angular-free, so every formatting rule (singular "1 heure", masculine "midi
 * et demi", "quarter to 1" from 12:45) and every hand-dragging rule (geared
 * crossing at 12, snapping to the question's minute step) is unit-tested
 * directly.
 */

export interface ClockTime {
  /** 1..12 on a standard 12-hour clock face. */
  hours: number;
  /** 0..59. */
  minutes: number;
}

export type ClockLanguage = 'en' | 'fr';
export type ClockFormat = 'words' | 'digital';
export type MinuteStep = 1 | 5 | 15 | 30;

export const VALID_MINUTE_STEPS: readonly MinuteStep[] = [1, 5, 15, 30];

export function isValidClockTime(time: ClockTime): boolean {
  return (
    Number.isInteger(time.hours) &&
    time.hours >= 1 &&
    time.hours <= 12 &&
    Number.isInteger(time.minutes) &&
    time.minutes >= 0 &&
    time.minutes <= 59
  );
}

/** Normalises any hour/minute pair onto the 12-hour dial (hours 1..12, minutes 0..59). */
export function normaliseTime(hours: number, minutes: number): ClockTime {
  const total = ((hours % 12) * 60 + minutes) % 720;
  const wrapped = (total + 720) % 720;
  const h = Math.floor(wrapped / 60);
  const m = wrapped % 60;
  return { hours: h === 0 ? 12 : h, minutes: m };
}

export function sameClockTime(a: ClockTime, b: ClockTime): boolean {
  const na = normaliseTime(a.hours, a.minutes);
  const nb = normaliseTime(b.hours, b.minutes);
  return na.hours === nb.hours && na.minutes === nb.minutes;
}

/** Moves the clock forward or back by `deltaMinutes`, advancing the hour past 12. */
export function stepMinutes(time: ClockTime, deltaMinutes: number): ClockTime {
  return normaliseTime(time.hours, time.minutes + deltaMinutes);
}

/** Moves the hour hand forward or back while keeping the minute hand still. */
export function stepHours(time: ClockTime, deltaHours: number): ClockTime {
  return normaliseTime(time.hours + deltaHours, time.minutes);
}

/**
 * Clockwise angles in degrees from 12 o'clock (0° = top, 90° = 3, 180° = 6).
 *
 * The hour hand creeps continuously towards the next hour as minutes pass —
 * just like a real clock — so half past 3 puts the short hand halfway between
 * 3 and 4, and quarter to 4 puts it nearly at 4.
 */
export function handAngles(time: ClockTime): { hour: number; minute: number } {
  const minute = (time.minutes % 60) * 6;
  const hour = ((time.hours % 12) + time.minutes / 60) * 30;
  return { hour, minute };
}

/**
 * Clockwise angle in `[0, 360)` from 12 o'clock for a vector `(dx, dy)` in
 * screen coordinates (where negative `dy` is straight up toward 12).
 */
export function angleFromPoint(dx: number, dy: number): number {
  const deg = (Math.atan2(dx, -dy) * 180) / Math.PI;
  return (deg + 360) % 360;
}

/** Shortest angular distance in degrees `[0, 180]` between two angles. */
export function angularDistance(a: number, b: number): number {
  const diff = Math.abs((((a - b) % 360) + 360) % 360);
  return diff > 180 ? 360 - diff : diff;
}

/**
 * Updates the clock when the minute hand is dragged to `angleDeg`, snapping to
 * `step` minutes. Crossing 12 clockwise advances the hour by 1; crossing 12
 * anti-clockwise moves it back by 1, like a geared teaching clock.
 */
export function applyDraggedMinute(
  prev: ClockTime,
  angleDeg: number,
  step: MinuteStep,
): ClockTime {
  const snapped = (Math.round(angleDeg / (step * 6)) * step) % 60;
  const minutes = (snapped + 60) % 60;
  const diff = minutes - prev.minutes;
  let hourDelta = 0;
  if (diff < -30) hourDelta = 1;
  else if (diff > 30) hourDelta = -1;
  return normaliseTime(prev.hours + hourDelta, minutes);
}

/**
 * Updates the clock when the hour hand is dragged to `angleDeg`, keeping
 * `minutes` fixed and accounting for the hour hand's fractional offset so the
 * hand tracks the finger smoothly without jumping.
 */
export function applyDraggedHour(prev: ClockTime, angleDeg: number): ClockTime {
  const adjusted = (((angleDeg - prev.minutes * 0.5) % 360) + 360) % 360;
  const h = Math.round(adjusted / 30) % 12;
  return { hours: h === 0 ? 12 : h, minutes: prev.minutes };
}

/** Standard 12-hour digital display, e.g. `3:05`, `12:30`. */
export function formatDigital(time: ClockTime): string {
  const { hours, minutes } = normaliseTime(time.hours, time.minutes);
  return `${hours}:${String(minutes).padStart(2, '0')}`;
}

/** Natural British/international English words for a 12-hour time. */
export function formatTimeEnglish(time: ClockTime): string {
  const { hours: h, minutes: m } = normaliseTime(time.hours, time.minutes);
  const nextH = (h % 12) + 1;
  if (m === 0) return `${h} o'clock`;
  if (m === 15) return `quarter past ${h}`;
  if (m === 30) return `half past ${h}`;
  if (m === 45) return `quarter to ${nextH}`;
  if (m < 30) {
    if (m === 1) return `1 minute past ${h}`;
    return m % 5 === 0 ? `${m} past ${h}` : `${m} minutes past ${h}`;
  }
  const to = 60 - m;
  if (to === 1) return `1 minute to ${nextH}`;
  return to % 5 === 0 ? `${to} to ${nextH}` : `${to} minutes to ${nextH}`;
}

function frenchHourLabel(h: number): string {
  if (h === 12) return 'midi';
  return h === 1 ? '1 heure' : `${h} heures`;
}

/** Natural French words for a 12-hour time (singular 1 heure, midi et demi). */
export function formatTimeFrench(time: ClockTime): string {
  const { hours: h, minutes: m } = normaliseTime(time.hours, time.minutes);
  const nextH = (h % 12) + 1;
  const label = frenchHourLabel(h);
  const nextLabel = frenchHourLabel(nextH);

  if (m === 0) return label;
  if (m === 15) return `${label} et quart`;
  // French grammar: "heure" is feminine ("et demie"), "midi" is masculine ("et demi").
  if (m === 30) return h === 12 ? 'midi et demi' : `${label} et demie`;
  if (m === 45) return `${nextLabel} moins le quart`;
  if (m < 30) return `${label} ${m}`;
  return `${nextLabel} moins ${60 - m}`;
}

export function formatTimeWords(time: ClockTime, language: ClockLanguage): string {
  return language === 'fr' ? formatTimeFrench(time) : formatTimeEnglish(time);
}

export function formatTime(
  time: ClockTime,
  format: ClockFormat,
  language: ClockLanguage,
): string {
  return format === 'digital' ? formatDigital(time) : formatTimeWords(time, language);
}
