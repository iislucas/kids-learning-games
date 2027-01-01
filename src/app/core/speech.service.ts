import { Injectable, effect, inject, signal, untracked } from '@angular/core';
import { AudioService } from './audio.service';
import { Question, QuestionBase, SpeechCue } from '../quiz/question.types';

/** Brief pauses between spoken chunks (e.g. "cat" → "C" → "A" → "T" or prompt → choices). */
const PAUSE_AFTER_WORD_MS = 320;
const PAUSE_BETWEEN_LETTERS_MS = 220;
const PAUSE_BEFORE_CHOICE_MS = 340;

export interface SpeechRequest {
  /** Spoken steps played in order — strings or per-cue `{ text, lang, choiceIndex }`. */
  utterances: (string | SpeechCue)[];
  /** Default BCP-47 language tag when a cue omits `lang`; defaults to `'en-GB'`. */
  lang?: string;
}

/**
 * Pure helper that flattens a question's `speech` definition (and, when
 * `readChoices` is set on a `choice` question, its shuffled answer choices)
 * into a flat list of `SpeechCue`s ready to speak.
 *
 * Kept pure so bilingual and choice-reading speech plans are unit-tested directly.
 */
export function buildSpeechCues(
  question: QuestionBase | Question,
  fallbackLang = 'en-GB',
): SpeechCue[] {
  const speech = question.speech;
  if (!speech) return [];
  const baseLang = speech.lang ?? fallbackLang;
  const cues: SpeechCue[] = [];

  for (const item of speech.utterances) {
    if (typeof item === 'string') {
      const text = item.trim();
      if (text) cues.push({ text, lang: baseLang });
    } else {
      const text = item.text.trim();
      if (text) {
        cues.push({
          text,
          lang: item.lang ?? baseLang,
          choiceIndex: item.choiceIndex,
        });
      }
    }
  }

  if (
    speech.readChoices &&
    'kind' in question &&
    question.kind === 'choice'
  ) {
    const choiceLang = speech.choicesLang ?? baseLang;
    question.choices.forEach((choice, index) => {
      const text = choice.trim();
      if (text) {
        cues.push({ text, lang: choiceLang, choiceIndex: index });
      }
    });
  }

  return cues;
}

/**
 * Speaks questions, words, answer choices, and letter names aloud using the
 * browser's built-in Web Speech API — no network, no API keys, works offline
 * on phones and tablets.
 *
 * Supports mixed-language sequences (e.g. an English prompt followed by a
 * French word spoken with a French voice) and publishes `activeChoiceIndex`
 * so choice buttons light up in sync while being read aloud for younger kids.
 *
 * Respects `AudioService.soundsEnabled()`: muting sounds silences speech too.
 * No-ops safely in environments without `speechSynthesis` (such as unit tests).
 */
@Injectable({ providedIn: 'root' })
export class SpeechService {
  private readonly audio = inject(AudioService);

  /** True while a spoken prompt is playing, so the speaker button can pulse. */
  readonly speaking = signal(false);

  /**
   * Index of the choice button currently being read aloud, or `null` when
   * speaking the question prompt or idle.
   */
  readonly activeChoiceIndex = signal<number | null>(null);

  /** Incremented on every new request or cancel so stale callbacks drop out. */
  private runId = 0;
  private pauseTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    effect(() => {
      const enabled = this.audio.soundsEnabled();
      if (!enabled) {
        untracked(() => this.cancel());
      }
    });
  }

  get isSupported(): boolean {
    return (
      typeof window !== 'undefined' &&
      'speechSynthesis' in window &&
      typeof SpeechSynthesisUtterance !== 'undefined'
    );
  }

  /** Speaks a question's prompt and (when configured) its answer choices in sync. */
  speakQuestion(question: QuestionBase | Question, fallbackLang = 'en-GB'): void {
    const cues = buildSpeechCues(question, fallbackLang);
    if (cues.length === 0) return;
    this.speak({ utterances: cues, lang: question.speech?.lang ?? fallbackLang });
  }

  /**
   * Speaks a sequence of words/phrases/letters with clear pauses between them.
   * Any speech currently playing is stopped first so prompts never pile up.
   */
  speak(request: SpeechRequest): void {
    if (!this.audio.soundsEnabled() || !this.isSupported) return;
    const baseLang = request.lang ?? 'en-GB';
    const cues: SpeechCue[] = [];
    for (const item of request.utterances) {
      if (typeof item === 'string') {
        const text = item.trim();
        if (text) cues.push({ text, lang: baseLang });
      } else {
        const text = item.text.trim();
        if (text) {
          cues.push({
            text,
            lang: item.lang ?? baseLang,
            choiceIndex: item.choiceIndex,
          });
        }
      }
    }
    if (cues.length === 0) return;

    this.cancel();
    const myRun = ++this.runId;

    this.speaking.set(true);
    this.speakStep(cues, 0, baseLang, myRun);
  }

  /**
   * Speaks a single alphabet letter clearly (e.g. when tapping a letter tile).
   * Cancels any ongoing sequence first so rapid taps stay crisp and immediate.
   */
  speakLetter(letter: string, lang = 'en-GB'): void {
    const clean = letter.trim();
    if (!clean) return;
    this.speak({ utterances: [clean.toUpperCase()], lang });
  }

  /** Stops any active or queued speech immediately. */
  cancel(): void {
    this.runId++;
    if (this.pauseTimer !== null) {
      clearTimeout(this.pauseTimer);
      this.pauseTimer = null;
    }
    if (this.isSupported) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore browser quirks when nothing is speaking.
      }
    }
    this.speaking.set(false);
    this.activeChoiceIndex.set(null);
  }

  private speakStep(
    cues: SpeechCue[],
    index: number,
    fallbackLang: string,
    myRun: number,
  ): void {
    if (myRun !== this.runId || !this.audio.soundsEnabled()) return;
    if (index >= cues.length) {
      this.speaking.set(false);
      this.activeChoiceIndex.set(null);
      return;
    }

    const cue = cues[index];
    const lang = cue.lang ?? fallbackLang;
    const voice = this.pickVoice(lang);
    const isSingleLetter = /^[a-zA-Z]$/.test(cue.text);
    const utterance = new SpeechSynthesisUtterance(
      isSingleLetter ? cue.text.toUpperCase() : cue.text,
    );
    utterance.lang = lang;
    if (voice) utterance.voice = voice;
    // Slightly slower than adult pace so a young child catches every word and letter.
    utterance.rate = isSingleLetter ? 0.85 : 0.9;
    utterance.pitch = 1.05;

    this.activeChoiceIndex.set(cue.choiceIndex ?? null);

    const advance = () => {
      if (myRun !== this.runId) return;
      if (index + 1 >= cues.length) {
        this.speaking.set(false);
        this.activeChoiceIndex.set(null);
        return;
      }
      const nextCue = cues[index + 1];
      const nextIsLetter = /^[a-zA-Z]$/.test(nextCue.text);
      const delay =
        nextCue.choiceIndex !== undefined
          ? PAUSE_BEFORE_CHOICE_MS
          : isSingleLetter && nextIsLetter
            ? PAUSE_BETWEEN_LETTERS_MS
            : PAUSE_AFTER_WORD_MS;
      this.pauseTimer = setTimeout(() => {
        this.pauseTimer = null;
        this.speakStep(cues, index + 1, fallbackLang, myRun);
      }, delay);
    };

    utterance.onend = advance;
    utterance.onerror = () => {
      if (myRun === this.runId) {
        this.speaking.set(false);
        this.activeChoiceIndex.set(null);
      }
    };

    try {
      window.speechSynthesis.speak(utterance);
    } catch {
      if (myRun === this.runId) {
        this.speaking.set(false);
        this.activeChoiceIndex.set(null);
      }
    }
  }

  /**
   * Prefers a local voice matching the requested language (e.g. `en-GB` or
   * `fr-FR`, then any `en-*` / `fr-*`), falling back to the browser default.
   */
  private pickVoice(lang: string): SpeechSynthesisVoice | null {
    try {
      const voices = window.speechSynthesis.getVoices();
      if (!voices.length) return null;
      const lower = lang.toLowerCase();
      const prefix = lower.split('-')[0];
      return (
        voices.find((v) => v.lang.toLowerCase() === lower && v.localService) ??
        voices.find((v) => v.lang.toLowerCase().startsWith(prefix) && v.localService) ??
        voices.find((v) => v.lang.toLowerCase() === lower) ??
        voices.find((v) => v.lang.toLowerCase().startsWith(prefix)) ??
        null
      );
    } catch {
      return null;
    }
  }
}
