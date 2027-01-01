import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { AppPathPatterns, Views } from '../../app.config';
import { AudioService } from '../../core/audio.service';
import { ProfileService } from '../../core/profile.service';
import { ProgressService } from '../../core/progress.service';
import { RoutingService } from '../../routing/routing.service';

/**
 * Compact 1-tap profile switcher pill for top bars.
 *
 * Shows the active kid's avatar and name; tapping opens a kid-friendly sheet to
 * switch players instantaneously or add a sibling without digging into Settings.
 */
@Component({
  selector: 'app-profile-pill',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button
      class="profile-pill"
      type="button"
      (click)="toggle()"
      [attr.aria-expanded]="open()"
      [attr.aria-label]="'Current player: ' + active().name + '. Switch player.'"
    >
      <span class="profile-pill__avatar" aria-hidden="true">{{ active().avatar }}</span>
      <span class="profile-pill__name">{{ active().name }}</span>
      <span class="profile-pill__caret" aria-hidden="true">▾</span>
    </button>

    @if (open()) {
      <div class="backdrop" (click)="close()">
        <section
          class="sheet card"
          role="dialog"
          aria-modal="true"
          aria-label="Who is playing?"
          (click)="$event.stopPropagation()"
        >
          <div class="sheet__head">
            <h2>Who is playing?</h2>
            <button
              class="sheet__close"
              type="button"
              (click)="close()"
              aria-label="Close"
            >
              ✕
            </button>
          </div>

          <ul class="list">
            @for (p of profiles(); track p.id) {
              <li>
                <button
                  class="player"
                  type="button"
                  [class.player--active]="p.id === active().id"
                  [attr.aria-pressed]="p.id === active().id"
                  (click)="pick(p.id)"
                >
                  <span class="player__avatar" aria-hidden="true">{{ p.avatar }}</span>
                  <span class="player__name">{{ p.name }}</span>
                  <span class="player__stars">⭐ {{ starsFor(p.id) }}</span>
                </button>
              </li>
            }
          </ul>

          @if (adding()) {
            <form class="addform" (submit)="submitAdd($event)">
              <input
                class="addform__input"
                type="text"
                maxlength="24"
                placeholder="Kid's name"
                [value]="draftName()"
                (input)="draftName.set($any($event.target).value)"
                aria-label="New player's name"
              />
              <div class="avatars" role="radiogroup" aria-label="Choose an icon">
                @for (emoji of avatars; track emoji) {
                  <button
                    class="avatar-btn"
                    type="button"
                    [class.avatar-btn--on]="draftAvatar() === emoji"
                    [attr.aria-pressed]="draftAvatar() === emoji"
                    (click)="draftAvatar.set(emoji)"
                  >
                    {{ emoji }}
                  </button>
                }
              </div>
              <div class="addform__actions">
                <button class="btn" type="submit">Add player</button>
                <button
                  class="btn btn--ghost"
                  type="button"
                  (click)="adding.set(false)"
                >
                  Cancel
                </button>
              </div>
            </form>
          } @else {
            <div class="sheet__footer">
              <button
                class="btn btn--block"
                type="button"
                (click)="startAdd()"
              >
                + Add another player
              </button>
              <a
                class="sheet__manage"
                [href]="settingsHref()"
                (click)="openSettings($event)"
                >Manage players in Settings ⚙️</a
              >
            </div>
          }
        </section>
      </div>
    }
  `,
  styles: `
    :host {
      display: inline-flex;
      flex: none;
    }

    .profile-pill {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      min-height: 40px;
      max-width: 132px;
      padding: 0 10px 0 8px;
      border: none;
      border-radius: 999px;
      background: var(--paper);
      box-shadow: 0 3px 0 var(--line);
      color: var(--ink);
      font: inherit;
      font-weight: 800;
      font-size: 0.9rem;
      cursor: pointer;
    }

    .profile-pill:active {
      transform: translateY(3px);
      box-shadow: none;
    }

    .profile-pill__avatar {
      font-size: 1.15rem;
      line-height: 1;
    }

    .profile-pill__name {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .profile-pill__caret {
      font-size: 0.72rem;
      color: var(--ink-soft);
    }

    .backdrop {
      position: fixed;
      inset: 0;
      z-index: 60;
      background: rgba(31, 42, 61, 0.42);
      display: grid;
      place-items: center;
      padding: 14px;
    }

    .sheet {
      width: min(380px, 100%);
      max-height: 85dvh;
      overflow-y: auto;
      padding: 16px;
    }

    .sheet__head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 12px;

      h2 {
        margin: 0;
        font-size: 1.25rem;
      }
    }

    .sheet__close {
      width: 40px;
      height: 40px;
      border: none;
      border-radius: 50%;
      background: var(--line);
      color: var(--ink);
      font-size: 1rem;
      cursor: pointer;
    }

    .list {
      list-style: none;
      margin: 0 0 14px;
      padding: 0;
      display: grid;
      gap: 8px;
    }

    .player {
      width: 100%;
      min-height: var(--tap);
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 10px 14px;
      border: 3px solid var(--line);
      border-radius: var(--radius);
      background: rgba(255, 255, 255, 0.8);
      color: var(--ink);
      font: inherit;
      font-weight: 800;
      text-align: left;
      cursor: pointer;
    }

    .player--active {
      border-color: var(--brand);
      background: #fff;
      box-shadow: 0 3px 0 var(--line);
    }

    .player__avatar {
      font-size: 1.55rem;
      line-height: 1;
    }

    .player__name {
      flex: 1;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-size: 1.05rem;
    }

    .player__stars {
      font-size: 0.92rem;
      color: var(--ink-soft);
      white-space: nowrap;
    }

    .sheet__footer {
      display: grid;
      gap: 10px;
      text-align: center;
    }

    .sheet__manage {
      color: var(--ink-soft);
      font-size: 0.88rem;
      font-weight: 700;
      text-decoration: none;
    }

    .addform {
      display: grid;
      gap: 10px;
      padding-top: 4px;
    }

    .addform__input {
      width: 100%;
      min-height: 48px;
      padding: 8px 14px;
      border: 3px solid var(--line);
      border-radius: 16px;
      font: inherit;
      font-size: 1rem;
      font-weight: 700;
      color: var(--ink);
      background: #fff;
    }

    .avatars {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }

    .avatar-btn {
      width: 44px;
      height: 44px;
      border: 2px solid var(--line);
      border-radius: 12px;
      background: #fff;
      font-size: 1.35rem;
      cursor: pointer;
    }

    .avatar-btn--on {
      border-color: var(--brand);
      background: #f3efff;
      box-shadow: 0 2px 0 var(--brand);
    }

    .addform__actions {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
    }
  `,
})
export class ProfilePill {
  private readonly profileService = inject(ProfileService);
  private readonly progress = inject(ProgressService);
  private readonly audio = inject(AudioService);
  private readonly router: RoutingService<AppPathPatterns> =
    inject(RoutingService<AppPathPatterns>);

  readonly profiles = this.profileService.profiles;
  readonly active = this.profileService.activeProfile;
  readonly avatars = this.profileService.avatars;
  readonly settingsHref = computed(() => this.router.hrefForView(Views.Settings));

  readonly open = signal(false);
  readonly adding = signal(false);
  readonly draftName = signal('');
  readonly draftAvatar = signal<string>(this.avatars[1]);

  toggle(): void {
    this.audio.play('tap');
    this.adding.set(false);
    this.open.update((v) => !v);
  }

  close(): void {
    this.open.set(false);
    this.adding.set(false);
  }

  pick(id: string): void {
    this.profileService.switchTo(id);
    this.audio.play('tap');
    this.close();
  }

  startAdd(): void {
    const used = new Set(this.profiles().map((p) => p.avatar));
    const nextAvatar =
      this.avatars.find((a) => !used.has(a)) ?? this.avatars[0];
    this.draftName.set('');
    this.draftAvatar.set(nextAvatar);
    this.adding.set(true);
  }

  submitAdd(event: Event): void {
    event.preventDefault();
    this.profileService.addProfile(this.draftName(), this.draftAvatar());
    this.audio.play('tap');
    this.close();
  }

  starsFor(profileId: string): number {
    // Active profile reads live signal so stars update immediately.
    if (profileId === this.active().id) return this.progress.stars();
    return this.profileService.starsFor(profileId);
  }

  openSettings(event: Event): void {
    event.preventDefault();
    this.audio.play('tap');
    this.close();
    this.router.navigateTo(this.settingsHref(), { clearUrlParams: true });
  }
}
