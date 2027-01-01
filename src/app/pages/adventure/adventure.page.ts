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
import { ProfileService } from '../../core/profile.service';
import { ProgressService } from '../../core/progress.service';
import { Prize } from '../../core/prizes';
import { ThemeService } from '../../core/theme.service';
import { MediaService } from '../../media/media.service';
import { isCorrect } from '../../quiz/game-kinds';
import { Answer } from '../../quiz/question.types';
import { AdventureService } from '../../adventure/adventure.service';
import { CreatureTreasure } from '../../adventure/creatures';
import { TRAIL_ZONES } from '../../adventure/curriculum';
import {
  TrailStageState,
  WorldCreature,
  createTrailStage,
  markCreatureMissed,
  markCreatureSolved,
  refreshWaitingCreature,
  spawnNextCreatureAhead,
  stepTrailStage,
  triggerJump,
} from '../../adventure/trail-physics';
import { AdventureSatchel } from '../../components/adventure-satchel/adventure-satchel';
import { ChoiceAnswers } from '../../components/choice-answers/choice-answers';
import { ClockAnswerInput } from '../../components/clock-answer/clock-answer';
import { ConfettiBurst } from '../../components/confetti-burst/confetti-burst';
import { ProfilePill } from '../../components/profile-pill/profile-pill';
import { QuestionPrompt } from '../../components/question-prompt/question-prompt';
import { StageMood, TrailStage } from '../../components/trail-stage/trail-stage';

/**
 * Mountain Trail Adventure mode — the default home experience.
 *
 * Kids freely walk left and right and jump across multi-height platforms on a
 * tall storybook trail, catching floating sparkles. Walking up to a waiting
 * creature smoothly zooms the camera in on both characters for its riddle.
 * Solved or missed creatures remain right on the trail so kids can walk past
 * or leap right over them on their way to the next friend!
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

  readonly mapHref = computed(() => this.router.hrefForView(Views.Map));
  readonly homeHref = computed(() => this.router.hrefForView(Views.Home));
  readonly prizesHref = computed(() => this.router.hrefForView(Views.Prizes));
  readonly settingsHref = computed(() => this.router.hrefForView(Views.Settings));

  readonly mood = signal<StageMood>('exploring');
  readonly activeCreature = signal<WorldCreature | null>(null);
  readonly givenAnswer = signal<Answer | null>(null);
  readonly wonTreasure = signal<CreatureTreasure | null>(null);
  readonly wonPrizes = signal<Prize[]>([]);
  readonly starsJustWon = signal(0);
  readonly confettiTrigger = signal(0);
  readonly showSatchel = signal(false);
  readonly tierBanner = signal<string | null>(null);
  readonly holdingDir = signal<-1 | 0 | 1>(0);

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

  private streak = 0;
  private rafId: number | null = null;
  private lastFrameAt = 0;
  private bannerTimer: ReturnType<typeof setTimeout> | null = null;
  private touchMoveDir: -1 | 0 | 1 = 0;
  private readonly keysHeld = new Set<string>();

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.stopLoop();
      this.clearTimers();
    });

    effect(() => {
      this.profileService.activeId();
      untracked(() => this.beginFreshTrail());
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
    this.keysHeld.clear();
    this.touchMoveDir = 0;
    this.holdingDir.set(0);
    this.streak = 0;
    this.tierBanner.set(null);
    this.showSatchel.set(false);
    this.activeCreature.set(null);
    this.givenAnswer.set(null);
    this.wonTreasure.set(null);
    this.wonPrizes.set([]);
    this.starsJustWon.set(0);
    this.mood.set('exploring');

    const first = this.adventure.nextEncounter();
    this.stage.set(createTrailStage(first));
    this.ensureLoop();
  }

  /** Press-and-hold directional button handler (works for touch and mouse). */
  startMove(dir: -1 | 1, event?: Event): void {
    event?.preventDefault();
    if (this.zoomed()) return;
    if (this.prefersReducedMotion()) {
      // Reduced motion: step cleanly in discrete jumps rather than continuous rAF.
      const res = stepTrailStage(this.stage(), {
        moveDir: dir,
        encounterLocked: false,
        dt: 0.28,
      });
      this.stage.set(res.state);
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
    this.audio.play('tap');
    this.flashBanner(`⬇️ ${this.zone().emoji} ${this.zone().name}`);
    this.refreshTrailDifficulty();
  }

  goHarder(): void {
    if (!this.adventure.goHarder()) return;
    this.audio.play('tap');
    this.flashBanner(`⬆️ ${this.zone().emoji} ${this.zone().name}`);
    this.refreshTrailDifficulty();
  }

  private refreshTrailDifficulty(): void {
    const fresh = this.adventure.nextEncounter();
    if (!fresh) return;
    if (this.mood() === 'puzzle' && this.activeCreature()) {
      // Swap the active creature's riddle immediately to the newly chosen trail tier.
      const uid = this.activeCreature()!.uid;
      this.stage.update((s) => ({
        ...s,
        creatures: s.creatures.map((c) =>
          c.uid === uid ? { ...c, encounter: fresh } : c,
        ),
      }));
      this.activeCreature.set(
        this.stage().creatures.find((c) => c.uid === uid) ?? null,
      );
      this.givenAnswer.set(null);
      return;
    }
    this.stage.update((s) => refreshWaitingCreature(s, fresh));
  }

  private enterEncounter(creature: WorldCreature): void {
    this.touchMoveDir = 0;
    this.keysHeld.clear();
    this.holdingDir.set(0);
    this.activeCreature.set(creature);
    this.givenAnswer.set(null);
    this.wonTreasure.set(null);
    this.wonPrizes.set([]);
    this.starsJustWon.set(0);
    this.mood.set('puzzle');
    this.audio.play('tap');
    this.ensureLoop();
  }

  answer(reply: Answer): void {
    if (this.mood() !== 'puzzle') return;
    const creature = this.activeCreature();
    if (!creature) return;

    const enc = creature.encounter;
    this.givenAnswer.set(reply);
    const right = isCorrect(enc.question, reply);
    this.streak = right ? this.streak + 1 : 0;

    const progressOutcome = this.progress.recordAnswer({
      packId: enc.pack.id,
      wasCorrect: right,
      streak: this.streak,
      level: enc.level,
      place: `pack:${enc.pack.id}`,
    });

    const treasure = this.adventure.recordOutcome(enc.creature, right);
    this.adventure.addSteps(10);

    if (right) {
      this.wonTreasure.set(treasure);
      this.wonPrizes.set(progressOutcome.newPrizes);
      this.starsJustWon.set(progressOutcome.starsAwarded);
      this.mood.set('celebrating');
      this.confettiTrigger.update((n) => n + 1);
      if (!this.prefersReducedMotion()) {
        this.stage.update((s) => triggerJump(s));
      }
      this.audio.play(progressOutcome.newPrizes.length > 0 ? 'prize' : 'correct');
    } else {
      this.mood.set('frowning');
      this.audio.play('wrong');
    }
    this.ensureLoop();
  }

  /**
   * Zooms back out to the tall platform trail, leaving the creature right on
   * the path (happy or gently pouting) so the player can walk past or jump
   * over it toward the next creature ahead!
   */
  resumeExploring(): void {
    const creature = this.activeCreature();
    const wasWin = this.mood() === 'celebrating';
    const gift = this.wonTreasure()?.emoji;

    if (creature) {
      this.stage.update((s) =>
        wasWin
          ? markCreatureSolved(s, creature.uid, gift)
          : markCreatureMissed(s, creature.uid),
      );
      const upcoming = this.adventure.nextEncounter();
      if (upcoming) {
        this.stage.update((s) => spawnNextCreatureAhead(s, upcoming));
      }
    }

    this.activeCreature.set(null);
    this.givenAnswer.set(null);
    this.wonTreasure.set(null);
    this.wonPrizes.set([]);
    this.starsJustWon.set(0);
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
    this.stage.set(result.state);

    if (result.sparkleJustPicked) {
      this.audio.play('tap');
    }

    if (result.triggeredCreature) {
      this.enterEncounter(result.triggeredCreature);
    }

    const s = result.state;
    const anySulking = s.creatures.some(
      (c) => c.status === 'missed' && c.sulkTargetX !== undefined,
    );
    const active = s.creatures.find((c) => c.status === 'active');
    const targetCam = active
      ? (s.playerX + active.x) / 2
      : s.playerX + (s.facing === 'e' ? 56 : -56);
    const cameraSettling = Math.abs(s.cameraX - targetCam) > 0.6;

    const keepRunning =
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
}
