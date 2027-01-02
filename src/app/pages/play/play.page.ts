import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { AppPathPatterns, Views } from '../../app.config';
import { RoutingService } from '../../routing/routing.service';
import { withParam } from '../../routing/routing.utils';
import { AudioService } from '../../core/audio.service';
import { HintModeService } from '../../core/hint-mode.service';
import { ResolvedHintMode, resolveHintMode } from '../../core/hint-mode';
import { LanguageService } from '../../core/language.service';
import { ProfileService } from '../../core/profile.service';
import { SpeechService } from '../../core/speech.service';
import { Rng } from '../../core/rng';
import { ProgressService } from '../../core/progress.service';
import { Prize } from '../../core/prizes';
import { Badge, badgesFor, hasBadge } from '../../core/mastery';
import { MasteryService } from '../../core/mastery.service';
import { MediaService } from '../../media/media.service';
import { AnimationName } from '../../media/media.types';
import { findPack } from '../../quiz/pack-registry';
import { ChallengeRef, findChallenge, isChallengeAvailable } from '../../quiz/challenges';
import { Answer, ChoiceAnswer, QuestionPack } from '../../quiz/question.types';
import { retryHintFor } from '../../quiz/game-kinds';
import { PackOptionsService } from '../../quiz/pack-options.service';
import {
  buildMapLayout,
  regionForRound,
  regionIdForPlace,
} from '../../explore/map-layout';
import { cssUrl, svgDataUrl, terrainTileSvg } from '../../explore/map-art';
import { QuizSession, QuizSnapshot } from '../../quiz/quiz-session';
import { SpriteCharacter } from '../../components/sprite-character/sprite-character';
import { ConfettiBurst } from '../../components/confetti-burst/confetti-burst';
import { PrizeBackdrop } from '../../components/prize-backdrop/prize-backdrop';
import { GameSetup } from '../../components/game-setup/game-setup';
import { QuestionPrompt } from '../../components/question-prompt/question-prompt';
import { ChoiceAnswers } from '../../components/choice-answers/choice-answers';
import { ClockAnswerInput } from '../../components/clock-answer/clock-answer';
import { SpellAnswerInput } from '../../components/spell-answer/spell-answer';

/**
 * How long the result stays on screen before moving on. A wrong answer lingers
 * because there is an explanation to read before the question comes back.
 */
const REVEAL_MS = { correct: 1500, wrong: 3200 };
/** Short beat before auto-speaking a new question so it does not clash with tap audio. */
const AUTO_SPEAK_DELAY_MS = 240;

/** How long the character stays in the wrong pose after a miss in find-it mode. */
const WRONG_ANIM_MS = 1100;

@Component({
  selector: 'app-play-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    SpriteCharacter,
    ConfettiBurst,
    PrizeBackdrop,
    GameSetup,
    QuestionPrompt,
    ChoiceAnswers,
    ClockAnswerInput,
    SpellAnswerInput,
  ],
  templateUrl: './play.page.html',
  styleUrl: './play.page.scss',
})
export class PlayPage {
  private readonly router: RoutingService<AppPathPatterns> =
    inject(RoutingService<AppPathPatterns>);
  private readonly audio = inject(AudioService);
  private readonly hintModes = inject(HintModeService);
  private readonly lang = inject(LanguageService);
  private readonly profileService = inject(ProfileService);
  private readonly speech = inject(SpeechService);
  private readonly progress = inject(ProgressService);
  private readonly mastery = inject(MasteryService);
  private readonly media = inject(MediaService);
  private readonly packOptions = inject(PackOptionsService);

  readonly character = this.media.character;
  readonly characterName = computed(() => this.character().name);
  readonly isFrench = this.lang.isFrench;
  readonly langFlag = this.lang.flag;
  readonly langShort = this.lang.shortLabel;
  readonly readAloud = this.audio.readAloud;

  /** Which of its three messages the speech bubble is showing. */
  readonly bubbleSays = computed<'question' | 'right' | 'wrong'>(() => {
    if (this.snapshot()?.phase !== 'revealing') return 'question';
    return this.lastWasCorrect() ? 'right' : 'wrong';
  });

  /** What to say after a wrong answer, which depends on how it is answered. */
  readonly retryHint = computed(() => {
    const question = this.snapshot()?.question;
    return question ? retryHintFor(question, this.lang.language()) : '';
  });

  private readonly routeSignals = this.router.signals[Views.Play];
  readonly packId = this.routeSignals.pathVars.packId;
  private readonly levelParam = this.routeSignals.urlParams.level;
  private readonly setupParam = this.routeSignals.urlParams.setup;
  private readonly challengeParam = this.routeSignals.urlParams.challenge;

  readonly showSetup = computed(() => this.setupParam() === '1');

  readonly pack = computed(() => findPack(this.packId()));

  /**
   * The challenge being played, if any. A challenge whose category has since
   * been switched off is dropped rather than played anyway — the same rule that
   * closes its place on the map — and the round falls back to a normal one.
   */
  readonly challengeRef = computed<ChallengeRef | null>(() => {
    const id = this.challengeParam();
    if (!id) return null;
    const ref = findChallenge(id);
    if (!ref || ref.pack.id !== this.packId()) return null;
    return isChallengeAvailable(ref, this.packOptions.selectionFor(ref.pack))
      ? ref
      : null;
  });

  readonly challenge = computed(() => this.challengeRef()?.challenge ?? null);

  /** Badges won by the round that just finished. */
  readonly badgesJustWon = signal<Badge[]>([]);

  /**
   * Nudge towards the badge still to come. Only shown after a perfect round
   * that earned the gold star but not yet the crown — "do it again" is a real
   * invitation at that moment, and nagging at any other time is not.
   */
  readonly nextBadgeHint = computed(() => {
    const challenge = this.challenge();
    if (!challenge) return '';
    const record = this.mastery.recordFor(challenge.id);
    if (badgesFor(record).includes('mastered')) return '';
    if (record.currentPerfectStreak !== 1) return '';
    return this.isFrench()
      ? 'Encore une fois et la couronne est à toi\u00a0! 👑'
      : 'Do that once more and the crown is yours! 👑';
  });

  /** The level asked for in the URL, clamped to the pack's range. */
  private readonly requestedLevel = computed(() => {
    const pack = this.pack();
    const parsed = Number.parseInt(this.levelParam(), 10);
    const requested = Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
    return pack ? Math.min(requested, pack.levels.length) : 1;
  });

  /**
   * The level actually played. A category can be switched off entirely, which
   * takes the levels that depend on it out of play — so the requested level may
   * not be available, and we fall back to the nearest one that is.
   */
  readonly level = computed(() => {
    const pack = this.pack();
    if (!pack) return 1;
    return this.packOptions.resolveLevel(pack, this.requestedLevel()) ?? 1;
  });

  /**
   * Per-place override set by tapping the character to make mistakes easier
   * (`show`) or harder (`find`). Cleared when switching to another place/level.
   */
  readonly hintModeOverride = signal<ResolvedHintMode | null>(null);

  /**
   * Whether wrong answers reveal the right answer (`show`) or ask her to keep
   * trying (`find`). Automatically switches to `find` once she wins the gold
   * star on a challenge (or above Level 1 in a normal round).
   */
  readonly hintMode = computed<ResolvedHintMode>(() => {
    const challenge = this.challenge();
    const hasClearedChallenge = challenge
      ? hasBadge(this.mastery.recordFor(challenge.id), 'cleared')
      : false;
    return resolveHintMode({
      setting: this.hintModes.setting(),
      override: this.hintModeOverride(),
      isChallenge: !!challenge,
      hasClearedChallenge,
      level: this.level(),
    });
  });

  readonly revealOnWrong = computed(() => this.hintMode() === 'show');

  /**
   * True when every level has been switched off for this pack. A challenge
   * carries its own questions, so it is playable regardless of the levels.
   */
  readonly nothingPlayable = computed(() => {
    if (this.challengeRef()) return false;
    const pack = this.pack();
    return !!pack && this.packOptions.availableLevelsFor(pack).length === 0;
  });
  readonly levelName = computed(
    () => this.pack()?.levels[this.level() - 1]?.name ?? '',
  );

  private readonly session = signal<QuizSession | null>(null);
  /** Bumped on every session mutation so the template re-reads the snapshot. */
  private readonly revision = signal(0);

  readonly snapshot = computed<QuizSnapshot | null>(() => {
    this.revision();
    return this.session()?.snapshot() ?? null;
  });

  /** Indices of choice buttons already tried and wrong on the current question. */
  readonly wrongChoiceIndices = computed<number[]>(() => {
    const snap = this.snapshot();
    if (!snap) return [];
    return snap.wrongAnswers
      .filter((answer): answer is ChoiceAnswer => answer.kind === 'choice')
      .map((answer) => answer.index);
  });

  /** True after a mistake in find-it mode so she can tap "Show me 💡" if stuck. */
  readonly canShowHint = computed(() => {
    const snap = this.snapshot();
    return !!snap && snap.phase === 'asking' && snap.attempts > 0;
  });

  readonly animation = signal<AnimationName>('idle');
  readonly confettiTrigger = signal(0);
  /** Bumped on each wrong try in find-it mode to pulse the clock / bubble feedback. */
  readonly missedPulse = signal(0);
  readonly lastWasCorrect = signal<boolean | null>(null);
  readonly starsJustWon = signal(0);
  readonly newPrizes = signal<Prize[]>([]);
  /** True when the reveal is showing after a corrected retry, not a first go. */
  readonly wasRetry = signal(false);

  readonly stars = this.progress.stars;

  /**
   * The prizes won right here, and only those: the backdrop is a record of what
   * she has done in this place.
   *
   * A challenge is its own place, so the −7 and −8 families each show their own
   * prizes rather than sharing the Take-Away Caves' heap. An ordinary round has
   * no spot, so it shows everything won in its region.
   */
  readonly prizesWonHere = computed(() => {
    const places = this.progress.prizePlaces();
    const challengeId = this.challenge()?.id;
    if (challengeId) {
      return this.progress
        .unlockedPrizes()
        .filter((prize) => places[prize.id] === challengeId);
    }
    const regionId = this.region()?.id;
    if (!regionId) return [];
    return this.progress
      .unlockedPrizes()
      .filter(
        (prize) => regionIdForPlace(this.layout, places[prize.id], prize.id) === regionId,
      );
  });

  /**
   * Prizes won during this round, kept for the whole round so the backdrop
   * keeps them highlighted rather than dimming them a second later.
   */
  readonly prizesWonThisRound = signal<string[]>([]);

  private timer: ReturnType<typeof setTimeout> | null = null;
  private speechTimer: ReturnType<typeof setTimeout> | null = null;

  readonly homeHref = computed(() => this.router.hrefForView(Views.Home));
  readonly prizesHref = computed(() => this.router.hrefForView(Views.Prizes));

  private readonly layout = buildMapLayout();

  /**
   * The part of the map this round belongs to. The question is asked on that
   * region's own ground, so a round of the 7× table happens in the hills and a
   * French round in the village — the map and the game stay one place rather
   * than a map and then a separate quiz screen.
   */
  readonly region = computed(() => {
    const pack = this.pack();
    if (!pack) return null;
    return (
      regionForRound(this.layout, {
        packId: pack.id,
        level: this.level(),
        challengeId: this.challenge()?.id,
      }) ?? null
    );
  });

  /** The spot being played, else the region, recorded against any prize won. */
  private placeOfRound(): string | undefined {
    const challenge = this.challenge();
    if (challenge) return challenge.id;
    const region = this.region();
    return region ? `region:${region.id}` : undefined;
  }

  /** That region's ground tile — generated if the pack has one, else drawn. */
  readonly groundUrl = computed(() => {
    const region = this.region();
    if (!region) return null;
    return cssUrl(
      this.media.mapTile(region.terrain) ?? svgDataUrl(terrainTileSvg(region.terrain)),
    );
  });

  /** Back to where she was standing, rather than to the top of the map. */
  readonly mapHref = computed(() => {
    const href = this.router.hrefForView(Views.Map);
    const challenge = this.challenge();
    return challenge ? withParam(href, 'at', challenge.id) : href;
  });

  readonly accentColour = computed(() => this.pack()?.colour ?? 'var(--brand)');

  /** Only offer the next level up if it is actually switched on. */
  readonly canLevelUp = computed(() => {
    const pack = this.pack();
    // A challenge is a set of questions, not a rung on the ladder — there is no
    // "next level" of the 7× table.
    if (!pack || this.challengeRef()) return false;
    const next = this.level() + 1;
    return next <= pack.levels.length && this.packOptions.isLevelPlayable(pack, next);
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.clearTimer();
      this.stopSpeech();
    });

    // Start (or restart) a round whenever the pack, the level, the chosen
    // content, or the active language changes.
    effect(() => {
      const pack = this.pack();
      const level = this.level();
      const playable = !this.nothingPlayable();
      this.profileService.activeId();
      this.challengeRef();
      this.packOptions.selectionKeyFor(pack);
      this.lang.language();
      untracked(() => {
        this.hintModeOverride.set(null);
        this.startRound(playable ? pack : undefined, level);
      });
    });

    // Read spoken prompts (and choices) aloud when voice mode is on, and stop
    // immediately when answering or opening setup so Momo/Kai's own voice
    // clips are never talked over.
    effect(() => {
      const snap = this.snapshot();
      const setupOpen = this.showSetup();
      const autoVoice = this.audio.readAloud();
      const bcp47 = this.lang.bcp47();
      untracked(() => {
        this.stopSpeech();
        if (
          !autoVoice ||
          setupOpen ||
          !snap ||
          snap.phase !== 'asking' ||
          snap.retryState === 'missed'
        ) {
          return;
        }
        if (!snap.question.speech) return;
        this.speechTimer = setTimeout(() => {
          this.speechTimer = null;
          this.speech.speakQuestion(snap.question, bcp47);
        }, AUTO_SPEAK_DELAY_MS);
      });
    });
  }

  private startRound(pack: QuestionPack | undefined, level: number): void {
    this.clearTimer();
    this.stopSpeech();
    // A challenge deals its own complete set of questions; the deck is drawn
    // fresh each round so the order changes but the content cannot.
    const challenge = this.challenge();
    const activeLang = this.lang.language();
    this.session.set(
      pack
        ? new QuizSession(
            pack,
            level,
            undefined,
            undefined,
            this.packOptions.selectionFor(pack),
            challenge?.deck(new Rng(), activeLang),
            activeLang,
          )
        : null,
    );
    this.revision.update((n) => n + 1);
    this.resetFeedback();
    this.prizesWonThisRound.set([]);
    this.badgesJustWon.set([]);
  }

  toggleLanguage(): void {
    this.lang.toggle();
    this.audio.play('tap');
  }

  toggleReadAloud(): void {
    this.audio.toggleReadAloud();
    this.audio.play('tap');
  }

  openSetup(): void {
    this.audio.play('tap');
    this.setupParam.set('1');
  }

  closeSetup(): void {
    this.setupParam.set('');
  }

  /** Chosen from the setup panel; the effect above restarts the round. */
  setLevel(level: number): void {
    this.levelParam.set(String(level));
  }

  /**
   * Tapped on the character to make mistakes easier (show the right answer) or
   * harder (find it herself). Applies straight away without restarting the round.
   */
  toggleHintMode(): void {
    const next: ResolvedHintMode = this.revealOnWrong() ? 'find' : 'show';
    this.hintModeOverride.set(next);
    this.audio.play('tap');
  }

  private resetFeedback(): void {
    this.animation.set('idle');
    this.lastWasCorrect.set(null);
    this.starsJustWon.set(0);
    this.newPrizes.set([]);
    this.wasRetry.set(false);
    this.missedPulse.set(0);
  }

  answer(given: Answer): void {
    const session = this.session();
    const pack = this.pack();
    if (!session || !pack) return;

    const result = session.answer(given, { revealOnWrong: this.revealOnWrong() });
    // Null means the tap was ignored (already answered, eliminated choice, or round over).
    if (!result) return;
    this.stopSpeech();
    this.revision.update((n) => n + 1);

    this.lastWasCorrect.set(result.wasCorrect);
    this.wasRetry.set(!result.isFirstAttempt);

    // A retry earns nothing and is not recorded — the first attempt already
    // told us whether she knew it, and this go is for learning the answer.
    if (result.isFirstAttempt) {
      const outcome = this.progress.recordAnswer({
        packId: pack.id,
        wasCorrect: result.wasCorrect,
        streak: result.streak,
        level: this.level(),
        // So a prize won here can be left on the map where it was won.
        place: this.placeOfRound(),
      });
      this.starsJustWon.set(outcome.starsAwarded);
      this.newPrizes.set(outcome.newPrizes);
      if (outcome.newPrizes.length > 0) {
        this.prizesWonThisRound.update((ids) => [
          ...ids,
          ...outcome.newPrizes.map((prize) => prize.id),
        ]);
      }
    } else {
      this.starsJustWon.set(0);
      this.newPrizes.set([]);
    }

    this.clearTimer();

    if (result.wasCorrect) {
      this.animation.set('correct');
      this.audio.play(this.newPrizes().length > 0 ? 'prize' : 'correct');
      // No confetti for a corrected answer — that celebration belongs to
      // getting it right first time.
      if (result.isFirstAttempt) this.confettiTrigger.update((n) => n + 1);
      this.timer = setTimeout(() => this.next(), REVEAL_MS.correct);
      return;
    }

    this.animation.set('wrong');
    this.audio.play('wrong');

    if (session.snapshot().phase === 'revealing') {
      // Helper mode: hold the teaching reveal before putting the question back.
      this.timer = setTimeout(() => this.next(), REVEAL_MS.wrong);
    } else {
      // Find-it mode: stay on the question so she can tap another choice right
      // away, and relax the character back to idle after a short beat.
      this.missedPulse.update((n) => n + 1);
      this.timer = setTimeout(() => {
        this.timer = null;
        if (this.animation() === 'wrong') this.animation.set('idle');
      }, WRONG_ANIM_MS);
    }
  }

  /**
   * Opens the teaching reveal when she asks for help ("Show me 💡") after a
   * mistake in find-it mode.
   */
  showHint(): void {
    const session = this.session();
    if (!session || !session.revealHint()) return;
    this.clearTimer();
    this.revision.update((n) => n + 1);
    this.lastWasCorrect.set(false);
    this.audio.play('tap');
    this.timer = setTimeout(() => this.next(), REVEAL_MS.wrong);
  }

  /**
   * Leaves the reveal early when she taps the button rather than waiting.
   * After a wrong answer this puts the same question back up.
   */
  next(): void {
    this.clearTimer();
    const session = this.session();
    if (!session) return;

    session.advance();
    this.revision.update((n) => n + 1);
    this.resetFeedback();

    if (session.isFinished) {
      this.animation.set('celebrate');
      this.finishChallenge(session);
      this.audio.play(this.badgesJustWon().length > 0 ? 'prize' : 'finish');
      this.confettiTrigger.update((n) => n + 1);
    }
  }

  /**
   * Records a finished challenge round. `correctCount` is first attempts only,
   * so a question that had to be corrected keeps the round off perfect — which
   * is the whole point of the badge.
   */
  private finishChallenge(session: QuizSession): void {
    const challenge = this.challenge();
    if (!challenge) return;
    this.badgesJustWon.set(
      this.mastery.recordChallengeRound({
        challengeId: challenge.id,
        correct: session.correctCount,
        total: session.totalQuestions,
      }),
    );
  }

  playAgain(): void {
    const pack = this.pack();
    if (!pack) return;
    this.startRound(pack, this.level());
    this.audio.play('tap');
  }

  nextLevel(): void {
    if (!this.canLevelUp()) return;
    this.audio.play('levelUp');
    // Writing the URL param restarts the round through the effect above.
    this.levelParam.set(String(this.level() + 1));
  }

  go(event: Event, href: string): void {
    const mouse = event as MouseEvent;
    if (mouse.metaKey || mouse.ctrlKey || mouse.shiftKey || mouse.button > 0) return;
    event.preventDefault();
    this.audio.play('tap');
    this.router.navigateTo(href, { clearUrlParams: true });
  }

  private clearTimer(): void {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  private stopSpeech(): void {
    if (this.speechTimer !== null) {
      clearTimeout(this.speechTimer);
      this.speechTimer = null;
    }
    this.speech.cancel();
  }
}
