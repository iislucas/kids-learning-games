import { Injectable, effect, inject, signal, untracked } from '@angular/core';
import { AudioService } from './audio.service';

/** Brief pause between spoken chunks (e.g. "cat" → "C" → "A" → "T"). */
const PAUSE_AFTER_WORD_MS = 340;
const PAUSE_BETWEEN_LETTERS_MS = 220;

export interface SpeechRequest {
  /** Spoken steps played in order, e.g. `['cat', 'C', 'A', 'T']`. */
  utterances: string[];
  /** BCP-47 language tag; defaults to `'en-GB'`. */
  lang?: string;
}

/**
 * Speaks words and letter names aloud using the browser's built-in Web Speech
 * API — no network, no API keys, works offline on phones and tablets.
 *
 * Used by early-reading and spelling rounds so a young child learning the
 * alphabet can hear what a picture is called and how it is spelled, and hear
 * each letter name as she taps a tile.
 *
 * Respects `AudioService.soundsEnabled()`: muting sounds silences speech too.
 * No-ops safely in environments without `speechSynthesis` (such as unit tests).
 */
@Injectable({ providedIn: 'root' })
export class SpeechService {
  private readonly audio = inject(AudioService);

  /** True while a spoken prompt is playing, so the speaker button can pulse. */
  readonly speaking = signal(false);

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

  /**
   * Speaks a sequence of words/letters with clear pauses between them.
   * Any speech currently playing is stopped first so prompts never pile up.
   */
  speak(request: SpeechRequest): void {
    if (!this.audio.soundsEnabled() || !this.isSupported) return;
    const steps = request.utterances
      .map((u) => u.trim())
      .filter((u) => u.length > 0);
    if (steps.length === 0) return;

    this.cancel();
    const myRun = ++this.runId;
    const lang = request.lang ?? 'en-GB';
    const voice = this.pickVoice(lang);

    this.speaking.set(true);
    this.speakStep(steps, 0, lang, voice, myRun);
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
  }

  private speakStep(
    steps: string[],
    index: number,
    lang: string,
    voice: SpeechSynthesisVoice | null,
    myRun: number,
  ): void {
    if (myRun !== this.runId || !this.audio.soundsEnabled()) return;
    if (index >= steps.length) {
      this.speaking.set(false);
      return;
    }

    const text = steps[index];
    const isSingleLetter = /^[a-zA-Z]$/.test(text);
    const utterance = new SpeechSynthesisUtterance(
      isSingleLetter ? text.toUpperCase() : text,
    );
    utterance.lang = lang;
    if (voice) utterance.voice = voice;
    // Slightly slower than adult pace so a young child catches every letter.
    utterance.rate = isSingleLetter ? 0.85 : 0.9;
    utterance.pitch = 1.05;

    const advance = () => {
      if (myRun !== this.runId) return;
      if (index + 1 >= steps.length) {
        this.speaking.set(false);
        return;
      }
      const nextIsLetter = /^[a-zA-Z]$/.test(steps[index + 1]);
      const delay = isSingleLetter && nextIsLetter
        ? PAUSE_BETWEEN_LETTERS_MS
        : PAUSE_AFTER_WORD_MS;
      this.pauseTimer = setTimeout(() => {
        this.pauseTimer = null;
        this.speakStep(steps, index + 1, lang, voice, myRun);
      }, delay);
    };

    utterance.onend = advance;
    utterance.onerror = () => {
      if (myRun === this.runId) this.speaking.set(false);
    };

    try {
      window.speechSynthesis.speak(utterance);
    } catch {
      if (myRun === this.runId) this.speaking.set(false);
    }
  }

  /**
   * Prefers a local voice matching the requested language (e.g. `en-GB` or any
   * `en-*`), falling back to whatever default the browser provides.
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
