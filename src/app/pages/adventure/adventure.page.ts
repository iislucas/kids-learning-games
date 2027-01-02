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
import { AudioService } from '../../core/audio.service';
import { HintModeService } from '../../core/hint-mode.service';
import { ResolvedHintMode, resolveHintMode } from '../../core/hint-mode';
import { LanguageService } from '../../core/language.service';
import { SpeechService } from '../../core/speech.service';
import { ProfileService } from '../../core/profile.service';
import { ProgressService } from '../../core/progress.service';
import { Prize } from '../../core/prizes';
import { ThemeService } from '../../core/theme.service';
import { MediaService } from '../../media/media.service';
import { eliminatesWrong, isCorrect, sameAnswer } from '../../quiz/game-kinds';
import { Answer, ChoiceAnswer } from '../../quiz/question.types';
import { AdventureService } from '../../adventure/adventure.service';
import { CreatureTreasure } from '../../adventure/creatures';
import { TRAIL_ZONES } from '../../adventure/curriculum';
import {
  TrailStageState,
  WorldCreature,
  createTrailStage,
  ensureWorldChunks,
  markCreatureMissed,
  markCreatureSkipped,
  markCreatureSolved,
  refreshWaitingCreature,
  stepTrailStage,
  triggerCelebrateHop,
  triggerJump,
} from '../../adventure/trail-physics';
import { AdventureSatchel } from '../../components/adventure-satchel/adventure-satchel';
import { ChoiceAnswers } from '../../components/choice-answers/choice-answers';
import { ClockAnswerInput } from '../../components/clock-answer/clock-answer';
import { ConfettiBurst } from '../../components/confetti-burst/confetti-burst';
import { ProfilePill } from '../../components/profile-pill/profile-pill';
import { QuestionPrompt } from '../../components/question-prompt/question-prompt';
import { SpellAnswerInput } from '../../components/spell-answer/spell-answer';
import { StageMood, TrailStage } from '../../components/trail-stage/trail-stage';

const AUTO_SPEAK_DELAY_MS = 240;

/**
 * Mountain Trail Adventure mode — the default home experience.
 *
 * Kids freely walk left and right and jump across multi-height platforms on a
 * tall storybook trail, catching floating sparkles. Walking up to a waiting
 * creature smoothly zooms the camera in on both characters for its riddle
 * (supporting multiple choice, analog clocks, spoken prompts, spell tiles, and
 * find-it / hints mode). Solved or missed creatures remain right on the trail
 * so kids can walk past or leap right over them on their way to the next friend!
 */
@Component({
  selector: 'app-adventure-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TrailStage,
    ProfilePill,
    AdventureSatchel,
    QuestionPrompt,
    ChoiceAnswers,
    ClockAnswerInput,
    SpellAnswerInput,
    ConfettiBurst,
  ],
  host: {
    '(window:keydown)': 'onKeyDown($event)',
    '(window:keyup)': 'onKeyUp($event)',
  },
  templateUrl: './adventure.page.html',
  styleUrl: './adventure.page.scss',
})
export class AdventurePage {
  private readonly router: RoutingService<AppPathPatterns> =
    inject(RoutingService<AppPathPatterns>);
  private readonly audio = inject(AudioService);
  private readonly hintModes = inject(HintModeService);
  private readonly lang = inject(LanguageService);
  private readonly speech = inject(SpeechService);
  private readonly profileService = inject(ProfileService);
  private readonly progress = inject(ProgressService);
  private readonly media = inject(MediaService);
  private readonly themeService = inject(ThemeService);
  private readonly adventure = inject(AdventureService);

  readonly character = this.media.character;
  readonly stars = this.progress.stars;
  readonly soundsOn = this.audio.soundsEnabled;
  readonly readAloud = this.audio.readAloud;
  readonly isFrench = this.lang.isFrench;
  readonly langFlag = this.lang.flag;
  readonly langShort = this.lang.shortLabel;
  readonly isSnowy = computed(() => this.themeService.theme().ambient === 'snow');

  readonly tier = this.adventure.tier;
  readonly zone = this.adventure.zone;
  readonly zones = TRAIL_ZONES;
  readonly canGoEasier = this.adventure.canGoEasier;
  readonly canGoHarder = this.adventure.canGoHarder;
  readonly suggestion = this.adventure.suggestion;
  readonly treasureCount = this.adventure.treasureCount;
  readonly satchel = this.adventure.satchel;

  /** Per-session override from tapping the mode pill or character. */
  readonly hintModeOverride = signal<ResolvedHintMode | null>(null);

  /**
   * Automatic mode shows answers on Tier 1 (Sunny Meadow) and switches to
   * find-it-yourself on Tier 2+ unless overridden in Settings or on the character.
   */
  readonly hintMode = computed<ResolvedHintMode>(() =>
    resolveHintMode({
      setting: this.hintModes.setting(),
      override: this.hintModeOverride(),
      isChallenge: false,
      hasClearedChallenge: false,
      level: this.tier(),
    }),
  );

  readonly revealOnWrong = computed(() => this.hintMode() === 'show');

  readonly mapHref = computed(() => this.router.hrefForView(Views.Map));
  readonly homeHref = computed(() => this.router.hrefForView(Views.Home));
  readonly prizesHref = computed(() => this.router.hrefForView(Views.Prizes));
  readonly settingsHref = computed(() => this.router.hrefForView(Views.Settings));

  readonly mood = signal<StageMood>('exploring');
  readonly activeCreature = signal<WorldCreature | null>(null);
  readonly givenAnswer = signal<Answer | null>(null);
  readonly wrongAnswers = signal<Answer[]>([]);
  readonly attempts = signal(0);
  readonly missedPulse = signal(0);
  readonly foundOnRetry = signal(false);
  readonly showingRequestedHint = signal(false);
  readonly wonTreasure = signal<CreatureTreasure | null>(null);
  readonly wonPrizes = signal<Prize[]>([]);
  readonly starsJustWon = signal(0);
  readonly confettiTrigger = signal(0);
  readonly showSatchel = signal(false);
  readonly tierBanner = signal<string | null>(null);
  readonly holdingDir = signal<-1 | 0 | 1>(0);

  readonly wrongChoiceIndices = computed<number[]>(() =>
    this.wrongAnswers()
      .filter((a): a is ChoiceAnswer => a.kind === 'choice')
      .map((a) => a.index),
  );

  readonly stage = signal<TrailStageState>(createTrailStage(null));

  readonly zoomed = computed(() => this.mood() !== 'exploring');
  readonly activeEncounter = computed(() => this.activeCreature()?.encounter ?? null);
  readonly hasAnyPlayableSubject = computed(
    () =>
      this.stage().creatures.length > 0 || this.adventure.nextEncounter() !== null,
  );

  readonly choiceAnswer = computed(() => {
    const a = this.givenAnswer();
    return a?.kind === 'choice' ? a : null;
  });

  readonly clockAnswer = computed(() => {
    const a = this.givenAnswer();
    return a?.kind === 'clock' ? a : null;
  });

  readonly spellAnswer = computed(() => {
    const a = this.givenAnswer();
    return a?.kind === 'spell' ? a : null;
  });

  private streak = 0;
  private rafId: number | null = null;
  private lastFrameAt = 0;
  private bannerTimer: ReturnType<typeof setTimeout> | null = null;
  private speechTimer: ReturnType<typeof setTimeout> | null = null;
  private touchMoveDir: -1 | 0 | 1 = 0;
  private readonly keysHeld = new Set<string>();

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.stopLoop();
      this.clearTimers();
      this.stopSpeech();
    });

    effect(() => {
      this.profileService.activeId();
      untracked(() => this.beginFreshTrail());
    });

    // Speak spoken prompts (and choices) aloud when voice mode is on, and stop
    // immediately when answering, walking away, or opening the satchel.
    effect(() => {
      const mood = this.mood();
      const enc = this.activeEncounter();
      const satchelOpen = this.showSatchel();
      const autoVoice = this.audio.readAloud();
      const bcp47 = this.lang.bcp47();
      untracked(() => {
        this.stopSpeech();
        if (!autoVoice || satchelOpen || mood !== 'puzzle' || !enc?.question.speech) {
          return;
        }
        this.speechTimer = setTimeout(() => {
          this.speechTimer = null;
          this.speech.speakQuestion(enc.question, bcp47);
        }, AUTO_SPEAK_DELAY_MS);
      });
    });
  }

  toggleLanguage(): void {
    this.lang.toggle();
    this.audio.play('tap');
    const active = this.activeCreature();
    if (this.mood() === 'puzzle' && active) {
      const updated = this.adventure.regenerateEncounter(active.encounter);
      this.stage.update((s) => ({
        ...s,
        creatures: s.creatures.map((c) =>
          c.uid === active.uid ? { ...c, encounter: updated } : c,
        ),
      }));
      this.activeCreature.set(
        this.stage().creatures.find((c) => c.uid === active.uid) ?? null,
      );
      this.resetPuzzleTracking();
      return;
    }
    this.stage.update((s) => ({
      ...s,
      creatures: s.creatures.map((c) =>
        c.status === 'waiting'
          ? { ...c, encounter: this.adventure.regenerateEncounter(c.encounter) }
          : c,
      ),
    }));
  }

  private prefersReducedMotion(): boolean {
    return (
      typeof matchMedia === 'function' &&
      matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  }

  private beginFreshTrail(): void {
    this.clearTimers();
    this.stopSpeech();
    this.keysHeld.clear();
    this.touchMoveDir = 0;
    this.holdingDir.set(0);
    this.streak = 0;
    this.hintModeOverride.set(null);
    this.tierBanner.set(null);
    this.showSatchel.set(false);
    this.activeCreature.set(null);
    this.resetPuzzleTracking();
    this.mood.set('exploring');

    this.stage.set(createTrailStage((exclude) => this.adventure.nextEncounter(exclude)));
    this.ensureLoop();
  }

  private resetPuzzleTracking(): void {
    this.givenAnswer.set(null);
    this.wrongAnswers.set([]);
    this.attempts.set(0);
    this.missedPulse.set(0);
    this.foundOnRetry.set(false);
    this.showingRequestedHint.set(false);
    this.wonTreasure.set(null);
    this.wonPrizes.set([]);
    this.starsJustWon.set(0);
  }

  /** Press-and-hold directional button handler (works for touch and mouse). */
  startMove(dir: -1 | 1, event?: Event): void {
    event?.preventDefault();
    if (this.zoomed()) return;
    if (this.prefersReducedMotion()) {
      const res = stepTrailStage(this.stage(), {
        moveDir: dir,
        encounterLocked: false,
        dt: 0.28,
      });
      this.stage.set(
        ensureWorldChunks(res.state, (exclude) => this.adventure.nextEncounter(exclude)),
      );
      if (res.triggeredCreature) this.enterEncounter(res.triggeredCreature);
      return;
    }
    this.touchMoveDir = dir;
    this.holdingDir.set(dir);
    this.ensureLoop();
  }

  stopMove(dir?: -1 | 1): void {
    if (dir === undefined || this.touchMoveDir === dir) {
      this.touchMoveDir = 0;
      this.holdingDir.set(this.effectiveMoveDir());
    }
  }

  jump(event?: Event): void {
    event?.preventDefault();
    if (this.zoomed() || this.prefersReducedMotion()) return;
    const before = this.stage();
    const after = triggerJump(before);
    if (after !== before) {
      this.stage.set(after);
      this.audio.play('tap');
      this.ensureLoop();
    }
  }

  toggleHintMode(): void {
    const next: ResolvedHintMode = this.revealOnWrong() ? 'find' : 'show';
    this.hintModeOverride.set(next);
    this.audio.play('tap');
  }

  onKeyDown(event: KeyboardEvent): void {
    const target = event.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.isContentEditable)
    ) {
      return;
    }
    if (this.showSatchel()) {
      if (event.key === 'Escape') this.showSatchel.set(false);
      return;
    }
    if (this.mood() === 'celebrating' || this.mood() === 'frowning') {
      if (event.key === 'Enter' || event.key === ' ' || event.key === 'ArrowRight') {
        event.preventDefault();
        this.resumeExploring();
      }
      return;
    }
    if (this.mood() === 'puzzle') {
      if (event.key === 'Escape') {
        event.preventDefault();
        this.skipEncounter();
      }
      return;
    }
    if (this.zoomed()) return;

    if (event.key === 'ArrowLeft' || event.key === 'a' || event.key === 'A') {
      event.preventDefault();
      this.keysHeld.add('left');
      this.holdingDir.set(this.effectiveMoveDir());
      this.ensureLoop();
    } else if (event.key === 'ArrowRight' || event.key === 'd' || event.key === 'D') {
      event.preventDefault();
      this.keysHeld.add('right');
      this.holdingDir.set(this.effectiveMoveDir());
      this.ensureLoop();
    } else if (event.key === ' ' || event.key === 'ArrowUp' || event.key === 'w' || event.key === 'W') {
      event.preventDefault();
      this.jump();
    }
  }

  onKeyUp(event: KeyboardEvent): void {
    if (event.key === 'ArrowLeft' || event.key === 'a' || event.key === 'A') {
      this.keysHeld.delete('left');
      this.holdingDir.set(this.effectiveMoveDir());
    } else if (event.key === 'ArrowRight' || event.key === 'd' || event.key === 'D') {
      this.keysHeld.delete('right');
      this.holdingDir.set(this.effectiveMoveDir());
    }
  }

  private effectiveMoveDir(): -1 | 0 | 1 {
    if (this.touchMoveDir !== 0) return this.touchMoveDir;
    const left = this.keysHeld.has('left');
    const right = this.keysHeld.has('right');
    if (right && !left) return 1;
    if (left && !right) return -1;
    return 0;
  }

  goEasier(): void {
    if (!this.adventure.goEasier()) return;
    this.hintModeOverride.set(null);
    this.audio.play('tap');
    const zoneName = this.isFrench() ? this.zone().nameFr : this.zone().name;
    this.flashBanner(`⬇️ ${this.zone().emoji} ${zoneName}`);
    this.refreshTrailDifficulty();
  }

  goHarder(): void {
    if (!this.adventure.goHarder()) return;
    this.hintModeOverride.set(null);
    this.audio.play('tap');
    const zoneName = this.isFrench() ? this.zone().nameFr : this.zone().name;
    this.flashBanner(`⬆️ ${this.zone().emoji} ${zoneName}`);
    this.refreshTrailDifficulty();
  }

  private refreshTrailDifficulty(): void {
    const supply = (exclude: readonly string[]) => this.adventure.nextEncounter(exclude);
    if (this.mood() === 'puzzle' && this.activeCreature()) {
      const fresh = supply([]);
      if (!fresh) return;
      const uid = this.activeCreature()!.uid;
      this.stage.update((s) =>
        refreshWaitingCreature(
          {
            ...s,
            creatures: s.creatures.map((c) =>
              c.uid === uid ? { ...c, encounter: fresh } : c,
            ),
          },
          supply,
        ),
      );
      this.activeCreature.set(
        this.stage().creatures.find((c) => c.uid === uid) ?? null,
      );
      this.resetPuzzleTracking();
      return;
    }
    this.stage.update((s) => refreshWaitingCreature(s, supply));
  }

  private enterEncounter(creature: WorldCreature): void {
    this.touchMoveDir = 0;
    this.keysHeld.clear();
    this.holdingDir.set(0);
    this.activeCreature.set(creature);
    this.resetPuzzleTracking();
    this.mood.set('puzzle');
    this.audio.play('tap');
    this.ensureLoop();
  }

  answer(reply: Answer): void {
    if (this.mood() !== 'puzzle') return;
    const creature = this.activeCreature();
    if (!creature) return;

    const enc = creature.encounter;
    if (
      !this.revealOnWrong() &&
      eliminatesWrong(enc.question) &&
      this.wrongAnswers().some((prev) => sameAnswer(enc.question, prev, reply))
    ) {
      return;
    }

    this.stopSpeech();
    const isFirstAttempt = this.attempts() === 0;
    this.attempts.update((n) => n + 1);
    const right = isCorrect(enc.question, reply);
    let progressOutcome = null;
    let treasure: CreatureTreasure | null = null;

    if (isFirstAttempt) {
      this.streak = right ? this.streak + 1 : 0;
      progressOutcome = this.progress.recordAnswer({
        packId: enc.pack.id,
        wasCorrect: right,
        streak: this.streak,
        level: enc.level,
        place: `pack:${enc.pack.id}`,
      });
      treasure = this.adventure.recordOutcome(enc.creature, right);
      this.adventure.addSteps(10);
    }

    if (right) {
      this.givenAnswer.set(reply);
      this.foundOnRetry.set(!isFirstAttempt);
      this.wonTreasure.set(treasure);
      this.wonPrizes.set(progressOutcome?.newPrizes ?? []);
      this.starsJustWon.set(progressOutcome?.starsAwarded ?? 0);
      this.mood.set('celebrating');
      if (isFirstAttempt) {
        this.confettiTrigger.update((n) => n + 1);
      }
      if (!this.prefersReducedMotion()) {
        this.stage.update((s) => triggerCelebrateHop(s));
      }
      this.audio.play(
        (progressOutcome?.newPrizes.length ?? 0) > 0 ? 'prize' : 'correct',
      );
      this.ensureLoop();
      return;
    }

    this.audio.play('wrong');

    if (this.revealOnWrong()) {
      this.givenAnswer.set(reply);
      this.showingRequestedHint.set(false);
      this.mood.set('frowning');
      this.ensureLoop();
    } else {
      // Find-it mode: dim the wrong choice and keep the puzzle open so she can
      // keep looking right away, with "Show me 💡" available if stuck.
      if (!this.wrongAnswers().some((prev) => sameAnswer(enc.question, prev, reply))) {
        this.wrongAnswers.update((list) => [...list, reply]);
      }
      this.givenAnswer.set(null);
      this.missedPulse.update((n) => n + 1);
    }
  }

  showHint(): void {
    if (this.mood() !== 'puzzle' || this.attempts() === 0) return;
    this.stopSpeech();
    const wrongs = this.wrongAnswers();
    this.givenAnswer.set(wrongs[wrongs.length - 1] ?? null);
    this.showingRequestedHint.set(true);
    this.mood.set('frowning');
    this.audio.play('tap');
    this.ensureLoop();
  }

  /**
   * Lets the player gently skip a creature's question without penalty:
   * the creature waves goodbye (`👋`) and stays strolling on the trail so you
   * can walk right past it toward the next friend ahead!
   */
  skipEncounter(): void {
    if (this.mood() !== 'puzzle') return;
    this.stopSpeech();
    const creature = this.activeCreature();
    if (creature) {
      this.stage.update((s) =>
        ensureWorldChunks(markCreatureSkipped(s, creature.uid), (exclude) =>
          this.adventure.nextEncounter(exclude),
        ),
      );
    }
    this.activeCreature.set(null);
    this.resetPuzzleTracking();
    this.mood.set('exploring');
    this.audio.play('tap');
    this.ensureLoop();
  }

  /**
   * Zooms back out to the tall platform trail, leaving the creature right on
   * the path (happy or gently pouting) so the player can walk past or jump
   * over it toward the next creature ahead!
   */
  resumeExploring(): void {
    this.stopSpeech();
    const creature = this.activeCreature();
    const wasWin = this.mood() === 'celebrating';
    const gift = this.wonTreasure()?.emoji;

    if (creature) {
      this.stage.update((s) => {
        const updated = wasWin
          ? markCreatureSolved(s, creature.uid, gift)
          : markCreatureMissed(s, creature.uid);
        return ensureWorldChunks(updated, (exclude) =>
          this.adventure.nextEncounter(exclude),
        );
      });
    }

    this.activeCreature.set(null);
    this.resetPuzzleTracking();
    this.mood.set('exploring');
    this.audio.play('tap');
    this.ensureLoop();
  }

  toggleSatchel(): void {
    this.audio.play('tap');
    this.showSatchel.update((v) => !v);
  }

  toggleSounds(): void {
    this.audio.toggleSounds();
  }

  go(event: Event, href: string): void {
    const mouse = event as MouseEvent;
    if (mouse.metaKey || mouse.ctrlKey || mouse.shiftKey || mouse.button > 0) return;
    event.preventDefault();
    this.audio.play('tap');
    this.router.navigateTo(href, { clearUrlParams: true });
  }

  private flashBanner(text: string): void {
    this.tierBanner.set(text);
    if (this.bannerTimer !== null) clearTimeout(this.bannerTimer);
    this.bannerTimer = setTimeout(() => {
      this.bannerTimer = null;
      this.tierBanner.set(null);
    }, 1800);
  }

  private ensureLoop(): void {
    if (this.rafId !== null || typeof requestAnimationFrame === 'undefined') return;
    this.lastFrameAt = performance.now();
    this.rafId = requestAnimationFrame((now) => this.tick(now));
  }

  private tick(now: number): void {
    const dt = Math.min((now - this.lastFrameAt) / 1000, 0.06);
    this.lastFrameAt = now;

    const locked = this.zoomed();
    const moveDir = locked ? 0 : this.effectiveMoveDir();
    const result = stepTrailStage(this.stage(), {
      moveDir,
      encounterLocked: locked,
      dt,
    });
    const nextState = locked
      ? result.state
      : ensureWorldChunks(result.state, (exclude) =>
          this.adventure.nextEncounter(exclude),
        );
    this.stage.set(nextState);

    if (result.sparkleJustPicked) {
      this.audio.play('tap');
    }

    if (result.triggeredCreature) {
      this.enterEncounter(result.triggeredCreature);
    }

    const s = nextState;
    const anySulking = s.creatures.some(
      (c) => c.status === 'missed' && c.sulkTargetX !== undefined,
    );
    const active = s.creatures.find((c) => c.status === 'active');
    const targetCam = active
      ? (s.playerX + active.x) / 2
      : s.playerX + (s.facing === 'e' ? 56 : -56);
    const cameraSettling = Math.abs(s.cameraX - targetCam) > 0.6;

    const keepRunning =
      (!this.zoomed() && !this.prefersReducedMotion()) ||
      moveDir !== 0 ||
      s.playerY > 0.5 ||
      Math.abs(s.playerVy) > 1 ||
      Math.abs(s.squashY - 1) > 0.01 ||
      anySulking ||
      cameraSettling;

    if (keepRunning) {
      this.rafId = requestAnimationFrame((next) => this.tick(next));
    } else {
      this.rafId = null;
    }
  }

  private stopLoop(): void {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    this.rafId = null;
  }

  private clearTimers(): void {
    if (this.bannerTimer !== null) clearTimeout(this.bannerTimer);
    this.bannerTimer = null;
  }

  private stopSpeech(): void {
    if (this.speechTimer !== null) clearTimeout(this.speechTimer);
    this.speechTimer = null;
    this.speech.cancel();
  }
}
