import { AppLanguage, bcp47For } from '../../core/language';
import { Rng } from '../../core/rng';
import {
  ClockFormat,
  ClockLanguage,
  ClockTime,
  MinuteStep,
  formatDigital,
  formatTime,
  formatTimeWords,
  normaliseTime,
  sameClockTime,
  stepHours,
  stepMinutes,
} from '../clock-time';
import {
  Challenge,
  ClockQuestion,
  PackOption,
  PackSelection,
  Question,
  QuestionPack,
  completeSet,
  makeChoice,
  selected,
} from '../question.types';

type ClockActivity = 'read' | 'set' | 'match';

const ACTIVITIES_OPTION: PackOption = {
  id: 'activities',
  label: 'Ways to play',
  hint: 'Practise reading a clock face, moving the hands, or matching words and digital time.',
  defaults: ['read', 'set', 'match'],
  choices: [
    { value: 'read', label: 'Read the clock', emoji: '👀' },
    { value: 'set', label: 'Set the hands', emoji: '🖐️' },
    { value: 'match', label: 'Words & digital', emoji: '🔄' },
  ],
};

const FORMATS_OPTION: PackOption = {
  id: 'formats',
  label: 'Time style',
  hint: 'Show times written in words, as digital numbers, or both.',
  defaults: ['words', 'digital'],
  choices: [
    { value: 'words', label: 'In words', emoji: '💬' },
    { value: 'digital', label: 'Digital (3:30)', emoji: '🔢' },
  ],
};

const LANGUAGES_OPTION: PackOption = {
  id: 'languages',
  label: 'Language',
  hint: 'Tell the time in English, French, or both.',
  defaults: ['en', 'fr'],
  choices: [
    { value: 'en', label: 'English', emoji: '🇬🇧' },
    { value: 'fr', label: 'Français', emoji: '🇫🇷' },
  ],
};

const MINUTE_POOL_BY_LEVEL: Record<number, readonly number[]> = {
  1: [0, 30],
  2: [0, 15, 30, 45],
  3: [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55],
  4: Array.from({ length: 60 }, (_, i) => i),
};

const DIAL_STEP_BY_LEVEL: Record<number, MinuteStep> = {
  1: 15,
  2: 15,
  3: 5,
  4: 1,
};

function effectiveActivities(selection: PackSelection): ClockActivity[] {
  const activities = selected(selection, ACTIVITIES_OPTION) as ClockActivity[];
  const formats = selected(selection, FORMATS_OPTION);
  const canMatch = formats.includes('words') && formats.includes('digital');
  return canMatch
    ? activities
    : activities.filter((activity) => activity !== 'match');
}

function pickTimeForLevel(level: number, rng: Rng): ClockTime {
  const pool = MINUTE_POOL_BY_LEVEL[level] ?? MINUTE_POOL_BY_LEVEL[1];
  return { hours: rng.int(1, 12), minutes: rng.pick(pool) };
}

function pickStartTime(rng: Rng, target: ClockTime, step: MinuteStep): ClockTime {
  const minuteChoices = Array.from({ length: 60 / step }, (_, i) => i * step);
  for (let i = 0; i < 20; i++) {
    const candidate: ClockTime = {
      hours: rng.int(1, 12),
      minutes: rng.pick(minuteChoices),
    };
    if (!sameClockTime(candidate, target) && candidate.hours !== target.hours) {
      return candidate;
    }
  }
  return stepHours(target, 3);
}

/**
 * Generates plausible wrong times that mirror real clock-reading mistakes:
 * off-by-one hour (especially around quarter to), swapped quarter past/to,
 * half-hour flips, or nearby minute marks within the same level's precision.
 */
function timeDistractors(
  rng: Rng,
  target: ClockTime,
  level: number,
  format: ClockFormat,
  language: ClockLanguage,
): string[] {
  const correctLabel = formatTime(target, format, language);
  const minutePool = MINUTE_POOL_BY_LEVEL[level] ?? MINUTE_POOL_BY_LEVEL[2];
  const candidates: ClockTime[] = [];

  // Classic mistake: off by 1 hour (e.g. reading 3:45 as 4:45).
  candidates.push(stepHours(target, 1), stepHours(target, -1));

  // Classic mistake: confusing quarter past / quarter to, or o'clock / half past.
  if (target.minutes === 15 || target.minutes === 45) {
    const flipped = target.minutes === 15 ? 45 : 15;
    candidates.push(
      { hours: target.hours, minutes: flipped },
      { hours: stepHours(target, 1).hours, minutes: flipped },
      { hours: stepHours(target, -1).hours, minutes: flipped },
    );
  } else if (target.minutes === 0 || target.minutes === 30) {
    const flipped = target.minutes === 0 ? 30 : 0;
    candidates.push(
      { hours: target.hours, minutes: flipped },
      { hours: stepHours(target, 1).hours, minutes: flipped },
    );
  } else {
    // Nearby minute step and mirror across the 12-6 axis (e.g. 20 past vs 20 to).
    const step = level >= 4 ? 1 : 5;
    candidates.push(
      stepMinutes(target, step),
      stepMinutes(target, -step),
      stepMinutes(target, 5),
      stepMinutes(target, -5),
      normaliseTime(target.hours, 60 - target.minutes),
    );
  }

  // Keep distractors within the level's minute set so an o'clock question
  // never offers a random minute that could be ruled out at a glance.
  const allowed = new Set(minutePool);
  const labels: string[] = [];
  const seen = new Set<string>([correctLabel]);

  for (const candidate of rng.shuffle(candidates)) {
    if (!allowed.has(candidate.minutes)) continue;
    const label = formatTime(candidate, format, language);
    if (seen.has(label)) continue;
    seen.add(label);
    labels.push(label);
  }

  // Fill any remaining slots from the level's pool.
  let guard = 0;
  while (labels.length < 3 && guard++ < 60) {
    const fallback = pickTimeForLevel(level, rng);
    const label = formatTime(fallback, format, language);
    if (seen.has(label)) continue;
    seen.add(label);
    labels.push(label);
  }

  return labels;
}

function explainTime(time: ClockTime, language: ClockLanguage): string {
  const words = formatTimeWords(time, language);
  const digital = formatDigital(time);
  return language === 'fr'
    ? `Il est ${words} (${digital}).`
    : `It is ${words} (${digital}).`;
}

/** Shows an analog clock face and asks her to pick the matching time. */
function readClockQuestion(
  rng: Rng,
  time: ClockTime,
  level: number,
  format: ClockFormat,
  language: ClockLanguage,
): Question {
  const correct = formatTime(time, format, language);
  const instruction =
    language === 'fr' ? 'Quelle heure est-il\u00a0?' : 'What time is it?';
  const question = makeChoice(rng, {
    instruction,
    // The clock face itself is shown; the prompt stays unique for repeat checks.
    prompt: formatDigital(time),
    speech: {
      utterances: [instruction],
      lang: bcp47For(language),
      label: language === 'fr' ? 'Écouter' : 'Hear it',
      readChoices: format === 'words',
    },
    correct,
    distractors: timeDistractors(rng, time, level, format, language),
    explanation: explainTime(time, language),
  });
  return { ...question, clock: time };
}

/** Asks her to move the hands on the interactive clock face to match a time. */
function setClockQuestion(
  rng: Rng,
  time: ClockTime,
  minuteStep: MinuteStep,
  format: ClockFormat,
  language: ClockLanguage,
): ClockQuestion {
  const instruction =
    language === 'fr' ? "Règle l'horloge sur" : 'Set the clock to';
  const spokenTime = formatTimeWords(time, language);
  return {
    kind: 'clock',
    instruction,
    prompt: formatTime(time, format, language),
    speech: {
      utterances: [`${instruction} ${spokenTime}`],
      lang: bcp47For(language),
      label: language === 'fr' ? 'Écouter' : 'Hear it',
    },
    target: time,
    start: pickStartTime(rng, time, minuteStep),
    minuteStep,
    explanation: explainTime(time, language),
  };
}

/** Matches written time words to digital time (or the reverse). */
function matchClockQuestion(
  rng: Rng,
  time: ClockTime,
  level: number,
  language: ClockLanguage,
): Question {
  const wordsToDigital = rng.int(0, 1) === 0;
  const promptFormat: ClockFormat = wordsToDigital ? 'words' : 'digital';
  const answerFormat: ClockFormat = wordsToDigital ? 'digital' : 'words';

  const instruction =
    language === 'fr'
      ? wordsToDigital
        ? 'Quelle heure numérique\u00a0?'
        : 'Comment dit-on cette heure\u00a0?'
      : wordsToDigital
        ? 'Which digital time matches?'
        : 'How do you say this time?';

  return makeChoice(rng, {
    instruction,
    prompt: formatTime(time, promptFormat, language),
    speech: {
      utterances: [instruction, formatTimeWords(time, language)],
      lang: bcp47For(language),
      label: language === 'fr' ? 'Écouter' : 'Hear it',
      readChoices: answerFormat === 'words',
    },
    correct: formatTime(time, answerFormat, language),
    distractors: timeDistractors(rng, time, level, answerFormat, language),
    explanation: `${formatTimeWords(time, language)} = ${formatDigital(time)}`,
  });
}

// ── Challenges for Clockwork Garden on the map ───────────────────────────────

interface MixedChallengeItem {
  time: ClockTime;
  mode: 'read' | 'set';
  format: ClockFormat;
}

const CLOCK_CHALLENGES: Challenge[] = [
  completeSet({
    id: 'clock.oclock',
    name: "O'clock",
    short: '1:00',
    emoji: '🕐',
    requires: { optionId: ACTIVITIES_OPTION.id, value: 'read' },
    items: [1, 2, 3, 4, 6, 8, 9, 12],
    ask: (rng, hours) =>
      readClockQuestion(
        rng,
        { hours, minutes: 0 },
        1,
        hours % 2 === 0 ? 'words' : 'digital',
        'en',
      ),
  }),
  completeSet({
    id: 'clock.half',
    name: 'Half past',
    short: ':30',
    emoji: '🕧',
    requires: { optionId: ACTIVITIES_OPTION.id, value: 'set' },
    items: [1, 2, 3, 5, 7, 9, 10, 12],
    ask: (rng, hours) =>
      setClockQuestion(
        rng,
        { hours, minutes: 30 },
        15,
        hours % 2 === 0 ? 'digital' : 'words',
        'en',
      ),
  }),
  completeSet({
    id: 'clock.quarters',
    name: 'Quarter hours',
    short: ':15',
    emoji: '🕒',
    requires: { optionId: ACTIVITIES_OPTION.id, value: 'read' },
    items: [
      { hours: 1, minutes: 15 },
      { hours: 4, minutes: 15 },
      { hours: 7, minutes: 15 },
      { hours: 10, minutes: 15 },
      { hours: 2, minutes: 45 },
      { hours: 5, minutes: 45 },
      { hours: 8, minutes: 45 },
      { hours: 11, minutes: 45 },
    ],
    ask: (rng, time) =>
      readClockQuestion(
        rng,
        time,
        2,
        time.hours % 2 === 0 ? 'words' : 'digital',
        'en',
      ),
  }),
  completeSet({
    id: 'clock.set',
    name: 'Set the hands',
    short: 'SET',
    emoji: '🕰️',
    requires: { optionId: ACTIVITIES_OPTION.id, value: 'set' },
    items: [
      { hours: 3, minutes: 0 },
      { hours: 9, minutes: 0 },
      { hours: 4, minutes: 30 },
      { hours: 11, minutes: 30 },
      { hours: 2, minutes: 15 },
      { hours: 8, minutes: 15 },
      { hours: 6, minutes: 45 },
      { hours: 12, minutes: 45 },
    ],
    ask: (rng, time) =>
      setClockQuestion(
        rng,
        time,
        15,
        time.minutes === 15 || time.minutes === 45 ? 'words' : 'digital',
        'en',
      ),
  }),
  completeSet({
    id: 'clock.french',
    name: 'Quelle heure\u00a0?',
    short: 'FR',
    emoji: '🇫🇷',
    requires: { optionId: LANGUAGES_OPTION.id, value: 'fr' },
    items: [
      { time: { hours: 12, minutes: 0 }, mode: 'read', format: 'words' },
      { time: { hours: 1, minutes: 0 }, mode: 'set', format: 'words' },
      { time: { hours: 3, minutes: 30 }, mode: 'read', format: 'words' },
      { time: { hours: 12, minutes: 30 }, mode: 'set', format: 'words' },
      { time: { hours: 2, minutes: 15 }, mode: 'read', format: 'words' },
      { time: { hours: 5, minutes: 45 }, mode: 'set', format: 'words' },
      { time: { hours: 7, minutes: 10 }, mode: 'read', format: 'words' },
      { time: { hours: 9, minutes: 50 }, mode: 'set', format: 'words' },
    ] satisfies MixedChallengeItem[],
    ask: (rng, item) =>
      item.mode === 'read'
        ? readClockQuestion(rng, item.time, 3, item.format, 'fr')
        : setClockQuestion(rng, item.time, 5, item.format, 'fr'),
  }),
  completeSet({
    id: 'clock.five',
    name: 'Every 5 minutes',
    short: '5m',
    emoji: '⏱️',
    items: [
      { time: { hours: 1, minutes: 5 }, mode: 'read', format: 'words' },
      { time: { hours: 3, minutes: 10 }, mode: 'set', format: 'digital' },
      { time: { hours: 5, minutes: 20 }, mode: 'read', format: 'digital' },
      { time: { hours: 7, minutes: 25 }, mode: 'set', format: 'words' },
      { time: { hours: 2, minutes: 35 }, mode: 'read', format: 'words' },
      { time: { hours: 4, minutes: 40 }, mode: 'set', format: 'digital' },
      { time: { hours: 8, minutes: 50 }, mode: 'read', format: 'digital' },
      { time: { hours: 10, minutes: 55 }, mode: 'set', format: 'words' },
    ] satisfies MixedChallengeItem[],
    ask: (rng, item) =>
      item.mode === 'read'
        ? readClockQuestion(rng, item.time, 3, item.format, 'en')
        : setClockQuestion(rng, item.time, 5, item.format, 'en'),
  }),
];

/**
 * Telling Time: reading analog clock faces, moving the hands to set a time,
 * and matching written words with digital times — in English and French.
 *
 * Levels control minute precision (o'clock & half past → quarter hours →
 * every 5 minutes → to the minute). Options control what kinds of questions,
 * formats, and languages appear.
 */
export const clockPack: QuestionPack = {
  id: 'clock',
  title: 'Telling Time',
  emoji: '🕰️',
  colour: '#d95f43',
  description: 'Read clock faces, set the hands, in English and French.',
  levels: [
    { number: 1, name: "O'clock & half past" },
    { number: 2, name: 'Quarter hours' },
    { number: 3, name: 'Every 5 minutes' },
    { number: 4, name: 'To the minute' },
  ],
  options: [ACTIVITIES_OPTION, FORMATS_OPTION, LANGUAGES_OPTION],
  challenges: CLOCK_CHALLENGES,

  generate(
    level: number,
    rng: Rng,
    selection: PackSelection,
    lang?: AppLanguage,
  ): Question {
    const activities = effectiveActivities(selection);
    const formats = selected(selection, FORMATS_OPTION) as ClockFormat[];
    const languages = selected(selection, LANGUAGES_OPTION) as ClockLanguage[];

    // Unreachable safety fallbacks; level availability gates empty pools.
    const activity: ClockActivity =
      activities.length > 0 ? rng.pick(activities) : 'read';
    const format: ClockFormat =
      formats.length > 0 ? rng.pick(formats) : 'words';
    const language: ClockLanguage =
      lang && languages.includes(lang)
        ? lang
        : languages.length > 0
          ? rng.pick(languages)
          : 'en';

    const time = pickTimeForLevel(level, rng);
    const minuteStep = DIAL_STEP_BY_LEVEL[level] ?? 15;

    switch (activity) {
      case 'set':
        return setClockQuestion(rng, time, minuteStep, format, language);
      case 'match':
        return matchClockQuestion(rng, time, level, language);
      default:
        return readClockQuestion(rng, time, level, format, language);
    }
  },

  levelAvailable(_level: number, selection: PackSelection): boolean {
    // "Words & digital" matching needs both formats on; if it was the only
    // activity selected and one format was switched off, nothing can be built.
    return effectiveActivities(selection).length > 0;
  },
};
