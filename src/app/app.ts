import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { AppPathPatterns, Views } from './app.config';
import { RoutingService } from './routing/routing.service';
import { AudioService } from './core/audio.service';
import { ProfileService } from './core/profile.service';
import { ProgressService } from './core/progress.service';
import { ThemeService } from './core/theme.service';
import { ProfilePill } from './components/profile-pill/profile-pill';
import { ThemeOverlay } from './components/theme-overlay/theme-overlay';
import { AdventurePage } from './pages/adventure/adventure.page';
import { HomePage } from './pages/home/home.page';
import { PlayPage } from './pages/play/play.page';
import { MapPage } from './pages/map/map.page';
import { PrizesPage } from './pages/prizes/prizes.page';
import { MediaStudioPage } from './pages/media-studio/media-studio.page';
import { SettingsPage } from './pages/settings/settings.page';

@Component({
  selector: 'app-root',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ThemeOverlay,
    ProfilePill,
    AdventurePage,
    HomePage,
    PlayPage,
    MapPage,
    PrizesPage,
    MediaStudioPage,
    SettingsPage,
  ],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  // The explicit type annotation is required for dot-notation access to the
  // router's mapped signal types — see the note at the top of routing.service.ts.
  readonly router: RoutingService<AppPathPatterns> =
    inject(RoutingService<AppPathPatterns>);
  private readonly audio = inject(AudioService);
  private readonly profileService = inject(ProfileService);
  private readonly progress = inject(ProgressService);
  private readonly themeService = inject(ThemeService);

  readonly Views = Views;
  readonly view = computed(() => this.router.matchedPatternId());
  readonly stars = this.progress.stars;
  readonly soundsOn = this.audio.soundsEnabled;
  readonly brandEmoji = computed(() => this.themeService.theme().brandEmoji);
  readonly activeProfile = this.profileService.activeProfile;

  /**
   * Adventure, Play, and Map own the whole viewport with their own top bars.
   */
  readonly showChrome = computed(
    () =>
      this.view() !== Views.Play &&
      this.view() !== Views.Map &&
      this.view() !== Views.Adventure,
  );

  readonly adventureHref = computed(() => this.router.hrefForView(Views.Adventure));
  readonly mapHref = computed(() => this.router.hrefForView(Views.Map));
  readonly homeHref = computed(() => this.router.hrefForView(Views.Home));
  readonly prizesHref = computed(() => this.router.hrefForView(Views.Prizes));
  readonly settingsHref = computed(() => this.router.hrefForView(Views.Settings));
  readonly inSettings = computed(() => this.view() === Views.Settings);
  readonly settingsToggleHref = computed(() =>
    this.inSettings() ? this.adventureHref() : this.settingsHref(),
  );

  navigate(event: Event, href: string): void {
    // Let modified clicks (open in new tab, etc.) behave normally.
    const mouse = event as MouseEvent;
    if (mouse.metaKey || mouse.ctrlKey || mouse.shiftKey || mouse.button > 0) {
      return;
    }
    event.preventDefault();
    this.audio.play('tap');
    this.router.navigateTo(href, { clearUrlParams: true });
  }

  toggleSounds(): void {
    this.audio.toggleSounds();
  }
}
