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
import { SpeechService } from '../../core/speech.service';
import { ProfileService } from '../../core/profile.service';
import { ProgressService } from '../../core/progress.service';
import { Prize } from '../../core/prizes';
import { ThemeService } from '../../core/theme.service';
import { assetUrl } from '../../media/default-pack';
import { MediaService } from '../../media/media.service';
import { eliminatesWrong, isCorrect, sameAnswer } from '../../quiz/game-kinds';
import { Answer, ChoiceAnswer } from '../../quiz/question.types';
import { AdventureService } from '../../adventure/adventure.service';
import { CreatureTreasure } from '../../adventure/creatures';
import {
  PlannedEncounter,
  TRAIL_ZONES,
} from '../../adventure/curriculum';
import {
  CREATURE_MEET_X,
  PLAYER_SCREEN_X,
  TrailStageState,
  createTrailStage,
  startNextStretch,
  stepTrailStage,
  triggerJump,
} from '../../adventure/trail-physics';
import { AdventureSatchel } from '../../components/adventure-satchel/adventure-satchel';
import { ChoiceAnswers } from '../../components/choice-answers/choice-answers';
import { ClockAnswerInput } from '../../components/clock-answer/clock-answer';
import { ConfettiBurst } from '../../components/confetti-burst/confetti-burst';
import { ProfilePill } from '../../components/profile-pill/profile-pill';
import { QuestionPrompt } from '../../components/question-prompt/question-prompt';
import { SpellAnswerInput } from '../../components/spell-answer/spell-answer';
import { WalkSprite } from '../../components/walk-sprite/walk-sprite';

export type AdventurePhase = 'exploring' | 'puzzle' | 'celebrating' | 'frowning';

const AUTO_SPEAK_DELAY_MS = 240;

/**
 * Mountain Trail Adventure mode — the default home experience.
 *
 * Kids wander along a side-scrolling mountain path, hopping over mossy ledges
 * to catch sparkles and encountering friendly storybook creatures. Each
 * creature poses one puzzle from its subject; getting it right wins a
 * collectible treasure for the satchel and stars, while a miss sends the
 * creature frowning gently off down the trail before the next encounter.
 *
 * Kids never have to pick subjects or levels: two simple mountain signposts
 * ("Easier Path" downhill / "Harder Path" uphill) shift the entire trail and
 * curriculum smoothly between five elevation zones.
 */
@Component({
  selector: 'app-adventure-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    WalkSprite,
    ProfilePill,
    AdventureSatchel,
    QuestionPrompt,
    ChoiceAnswers,
    ClockAnswerInput,
    SpellAnswerInput,
    ConfettiBurst,
  ],
  templateUrl: './adventure.page.html',
  styleUrl: './adventure.page.scss',
})
export class AdventurePage {
  private readonly router: RoutingService<AppPathPatterns> =
    inject(RoutingService<AppPathPatterns>);
  private readonly audio = inject(AudioService);
  private readonly hintModes = inject(HintModeService);
  private readonly speech = inject(SpeechService);
  private readonly profileService = inject(ProfileService);
  private readonly progress = inject(ProgressService);
  private readonly media = inject(MediaService);
  private readonly themeService = inject(ThemeService);
  private readonly adventure = inject(AdventureService);

  readonly character = this.media.character;
  readonly stars = this.progress.stars;
  readonly soundsOn = this.audio.soundsEnabled;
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
   * Automatic mode shows answers on Tier 1 (Valley Meadow) and switches to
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

  readonly phase = signal<AdventurePhase>('exploring');
  readonly encounter = signal<PlannedEncounter | null>(null);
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
  readonly creatureLeaving = signal(false);
  readonly showSatchel = signal(false);
  readonly tierBanner = signal<string | null>(null);

  readonly wrongChoiceIndices = computed<number[]>(() =>
    this.wrongAnswers()
      .filter((a): a is ChoiceAnswer => a.kind === 'choice')
      .map((a) => a.index),
  );

  readonly stage = signal<TrailStageState>(createTrailStage());
  private streak = 0;
  private rafId: number | null = null;
  private lastFrameAt = 0;
  private leaveTimer: ReturnType<typeof setTimeout> | null = null;
  private bannerTimer: ReturnType<typeof setTimeout> | null = null;
  private speechTimer: ReturnType<typeof setTimeout> | null = null;

  /** Screen positions computed from `worldX` for smooth side-scrolling parallax. */
  readonly farMountainOffset = computed(() => -((this.stage().worldX * 0.18) % 360));
  readonly nearMountainOffset = computed(() => -((this.stage().worldX * 0.42) % 360));
  readonly groundOffset = computed(() => -((this.stage().worldX * 1) % 64));

  readonly visiblePlatforms = computed(() => {
    const wx = this.stage().worldX;
    return this.stage()
      .platforms.map((p) => ({
        ...p,
        screenPx: p.x - wx,
      }))
      .filter((p) => p.screenPx > -120 && p.screenPx < 520);
  });

  readonly visibleSparkles = computed(() => {
    const wx = this.stage().worldX;
    return this.stage()
      .sparkles.filter((s) => !s.collected)
      .map((s) => ({
        ...s,
        screenPx: s.x - wx,
      }))
      .filter((s) => s.screenPx > -40 && s.screenPx < 480);
  });

  /** Horizontal offset of the creature relative to its meeting spot (approaches from right, walks away on miss). */
  readonly creatureScreenLeft = computed(() => {
    if (this.creatureLeaving()) return 118;
    const s = this.stage();
    if (this.phase() !== 'exploring') return CREATURE_MEET_X;
    const remaining = Math.max(0, s.nextCreatureX - s.worldX);
    // Slides in from off-right as Momo/Kai gets close to the clearing.
    return CREATURE_MEET_X + remaining * 0.32;
  });

  readonly creatureVisible = computed(() => {
    if (!this.encounter()) return false;
    return this.creatureScreenLeft() < 126;
  });

  readonly creatureSrc = computed(() => {
    const enc = this.encounter();
    return enc ? assetUrl(enc.creature.file) : '';
  });

  readonly playerScreenX = PLAYER_SCREEN_X;

  readonly playerScaleX = computed(() => {
    const sy = this.stage().squashY;
    return Math.round((2 - sy) * 100) / 100;
  });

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

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.stopLoop();
      this.clearTimers();
      this.stopSpeech();
    });

    // React cleanly whenever the active kid profile switches (including on first boot).
    effect(() => {
      this.profileService.activeId();
      untracked(() => this.beginFreshTrail());
    });

    // Speak spoken prompts aloud when a creature's puzzle opens, and stop
    // immediately when answering, walking away, or opening the satchel.
    effect(() => {
      const phase = this.phase();
      const enc = this.encounter();
      const satchelOpen = this.showSatchel();
      untracked(() => {
        this.stopSpeech();
        if (satchelOpen || phase !== 'puzzle' || !enc?.question.speech) return;
        const spoken = enc.question.speech;
        this.speechTimer = setTimeout(() => {
          this.speechTimer = null;
          this.speech.speak(spoken);
        }, AUTO_SPEAK_DELAY_MS);
      });
    });
  }

  private prefersReducedMotion(): boolean {
    return (
      typeof matchMedia === 'function' &&
      matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  }

  private beginFreshTrail(): void {
    this.clearTimers();
    this.streak = 0;
    this.hintModeOverride.set(null);
    this.tierBanner.set(null);
    this.showSatchel.set(false);
    this.stage.set(createTrailStage());
    this.walkToNextCreature(true);
  }

  /** Starts strolling forward along the trail toward a freshly picked creature. */
  walkToNextCreature(initial = false): void {
    this.clearTimers();
    const next = this.adventure.nextEncounter();
    this.encounter.set(next);
    this.givenAnswer.set(null);
    this.wrongAnswers.set([]);
    this.attempts.set(0);
    this.missedPulse.set(0);
    this.foundOnRetry.set(false);
    this.showingRequestedHint.set(false);
    this.wonTreasure.set(null);
    this.wonPrizes.set([]);
    this.starsJustWon.set(0);
    this.creatureLeaving.set(false);

    if (!next) {
      this.phase.set('exploring');
      return;
    }

    if (this.prefersReducedMotion()) {
      this.stage.update((s) => ({
        ...s,
        worldX: s.nextCreatureX,
        walking: false,
      }));
      this.phase.set('puzzle');
      return;
    }

    this.phase.set('exploring');
    if (initial) {
      // Short cheerful entrance walk right into the first creature!
      this.stage.update((s) => ({
        ...s,
        worldX: Math.max(0, s.nextCreatureX - 180),
        walking: true,
      }));
    } else {
      this.stage.update((s) => startNextStretch(s));
    }
    this.ensureLoop();
  }

  jump(): void {
    if (this.prefersReducedMotion()) return;
    const before = this.stage();
    const after = triggerJump(before);
    if (after !== before) {
      this.stage.set(after);
      this.audio.play('tap');
      this.ensureLoop();
    }
  }

  onStageTap(): void {
    if (this.phase() === 'exploring') {
      this.jump();
    }
  }

  onHeroTap(event: Event): void {
    if (this.phase() !== 'puzzle') return;
    event.stopPropagation();
    this.toggleHintMode();
  }

  toggleHintMode(): void {
    const next: ResolvedHintMode = this.revealOnWrong() ? 'find' : 'show';
    this.hintModeOverride.set(next);
    this.audio.play('tap');
  }

  onKeyDown(event: KeyboardEvent): void {
    if (this.showSatchel()) {
      if (event.key === 'Escape') this.showSatchel.set(false);
      return;
    }
    if (event.key === ' ' || event.key === 'ArrowUp' || event.key === 'w') {
      if (this.phase() === 'exploring') {
        event.preventDefault();
        this.jump();
      }
    } else if (
      (event.key === 'ArrowRight' || event.key === 'Enter') &&
      (this.phase() === 'celebrating' || this.phase() === 'frowning')
    ) {
      event.preventDefault();
      this.walkToNextCreature();
    }
  }

  goEasier(): void {
    if (!this.adventure.goEasier()) return;
    this.hintModeOverride.set(null);
    this.audio.play('tap');
    this.flashBanner(`⬇️ ${this.zone().emoji} ${this.zone().name}`);
    this.walkToNextCreature();
  }

  goHarder(): void {
    if (!this.adventure.goHarder()) return;
    this.hintModeOverride.set(null);
    this.audio.play('tap');
    this.flashBanner(`⬆️ ${this.zone().emoji} ${this.zone().name}`);
    this.walkToNextCreature();
  }

  answer(reply: Answer): void {
    if (this.phase() !== 'puzzle') return;
    const enc = this.encounter();
    if (!enc) return;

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
    }

    if (right) {
      this.givenAnswer.set(reply);
      this.foundOnRetry.set(!isFirstAttempt);
      this.wonTreasure.set(treasure);
      this.wonPrizes.set(progressOutcome?.newPrizes ?? []);
      this.starsJustWon.set(progressOutcome?.starsAwarded ?? 0);
      this.phase.set('celebrating');
      if (isFirstAttempt) {
        this.confettiTrigger.update((n) => n + 1);
      }
      // Celebratory hop!
      if (!this.prefersReducedMotion()) {
        this.stage.update((s) => triggerJump(s));
        this.ensureLoop();
      }
      this.audio.play(
        (progressOutcome?.newPrizes.length ?? 0) > 0 ? 'prize' : 'correct',
      );
      return;
    }

    this.audio.play('wrong');

    if (this.revealOnWrong()) {
      this.givenAnswer.set(reply);
      this.showingRequestedHint.set(false);
      this.phase.set('frowning');
      // Let the child see the creature's frowny expression briefly, then watch it walk away.
      this.leaveTimer = setTimeout(() => {
        this.leaveTimer = null;
        this.creatureLeaving.set(true);
      }, 650);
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
    if (this.phase() !== 'puzzle' || this.attempts() === 0) return;
    const wrongs = this.wrongAnswers();
    this.givenAnswer.set(wrongs[wrongs.length - 1] ?? null);
    this.showingRequestedHint.set(true);
    this.phase.set('frowning');
    this.audio.play('tap');
    this.leaveTimer = setTimeout(() => {
      this.leaveTimer = null;
      this.creatureLeaving.set(true);
    }, 650);
  }

  creatureImage(file: string): string {
    return assetUrl(file);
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
    const dt = Math.min((now - this.lastFrameAt) / 1000, 0.08);
    this.lastFrameAt = now;

    const result = stepTrailStage(this.stage(), dt);
    this.stage.set(result.state);

    if (result.sparkleJustPicked) {
      this.audio.play('tap');
    }

    if (result.reachedCreature) {
      this.adventure.addSteps(10);
      this.phase.set('puzzle');
    }

    const stillActive =
      result.state.walking ||
      result.state.playerY > 0.5 ||
      Math.abs(result.state.playerVy) > 1 ||
      Math.abs(result.state.squashY - 1) > 0.01;

    if (stillActive) {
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
    if (this.leaveTimer !== null) clearTimeout(this.leaveTimer);
    this.leaveTimer = null;
    if (this.bannerTimer !== null) clearTimeout(this.bannerTimer);
    this.bannerTimer = null;
  }

  private stopSpeech(): void {
    if (this.speechTimer !== null) clearTimeout(this.speechTimer);
    this.speechTimer = null;
    this.speech.cancel();
  }
}
