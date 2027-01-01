import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { AppPathPatterns, Views } from '../../app.config';
import { RoutingService } from '../../routing/routing.service';
import { AudioService } from '../../core/audio.service';
import { HintModeSetting } from '../../core/hint-mode';
import { HintModeService } from '../../core/hint-mode.service';
import { AppLanguage } from '../../core/language';
import { LanguageService } from '../../core/language.service';
import { SpeechService } from '../../core/speech.service';
import { KidProfile } from '../../core/profiles';
import { ProfileService } from '../../core/profile.service';
import { ProgressService } from '../../core/progress.service';
import { ThemeService } from '../../core/theme.service';
import { ThemeId } from '../../core/themes';
import { MediaService } from '../../media/media.service';
import { SpriteCharacter } from '../../components/sprite-character/sprite-character';
import { QUESTION_PACKS } from '../../quiz/pack-registry';

@Component({
  selector: 'app-settings-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SpriteCharacter],
  templateUrl: './settings.page.html',
  styleUrl: './settings.page.scss',
})
export class SettingsPage {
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

  readonly profiles = this.profileService.profiles;
  readonly activeProfile = this.profileService.activeProfile;
  readonly hasMultipleProfiles = this.profileService.hasMultiple;
  readonly profileAvatars = this.profileService.avatars;

  readonly addingProfile = signal(false);
  readonly newProfileName = signal('');
  readonly newProfileAvatar = signal<string>(this.profileAvatars[1]);
  readonly editingProfileId = signal<string | null>(null);
  readonly editName = signal('');
  readonly editAvatar = signal<string>(this.profileAvatars[0]);
  readonly confirmingDeleteId = signal<string | null>(null);

  readonly soundsEnabled = this.audio.soundsEnabled;
  readonly readAloud = this.audio.readAloud;
  readonly musicEnabled = this.audio.musicEnabled;
  readonly languages = this.lang.languages;
  readonly activeLanguage = this.lang.language;
  readonly isCustomised = this.media.isCustomised;
  readonly stars = this.progress.stars;
  readonly answered = this.progress.answered;

  readonly confirmingReset = signal(false);

  readonly hintModeOptions = this.hintModes.options;
  readonly activeHintMode = this.hintModes.setting;

  readonly themes = this.themeService.themes;
  readonly activeThemeId = this.themeService.themeId;

  readonly characters = this.media.characters;
  readonly hasSeveralCharacters = this.media.hasSeveralCharacters;
  readonly chosenCharacter = this.media.character;

  readonly adventureHref = computed(() => this.router.hrefForView(Views.Adventure));
  readonly mapHref = computed(() => this.router.hrefForView(Views.Map));
  readonly mediaHref = computed(() => this.router.hrefForView(Views.MediaStudio));
  readonly homeHref = computed(() => this.router.hrefForView(Views.Home));

  readonly packStats = computed(() =>
    QUESTION_PACKS.map((pack) => ({
      pack,
      stats: this.progress.statsFor(pack.id),
    })),
  );

  starsForProfile(id: string): number {
    if (id === this.activeProfile().id) return this.stars();
    return this.profileService.starsFor(id);
  }

  switchProfile(id: string): void {
    this.profileService.switchTo(id);
    this.confirmingReset.set(false);
    this.confirmingDeleteId.set(null);
    this.audio.play('tap');
  }

  startAddProfile(): void {
    const used = new Set(this.profiles().map((p) => p.avatar));
    const nextAvatar =
      this.profileAvatars.find((a) => !used.has(a)) ?? this.profileAvatars[0];
    this.newProfileName.set('');
    this.newProfileAvatar.set(nextAvatar);
    this.editingProfileId.set(null);
    this.addingProfile.set(true);
  }

  createProfile(event: Event): void {
    event.preventDefault();
    this.profileService.addProfile(this.newProfileName(), this.newProfileAvatar());
    this.addingProfile.set(false);
    this.confirmingReset.set(false);
    this.audio.play('tap');
  }

  startEditProfile(profile: KidProfile): void {
    this.editingProfileId.set(profile.id);
    this.editName.set(profile.name);
    this.editAvatar.set(profile.avatar);
    this.addingProfile.set(false);
    this.confirmingDeleteId.set(null);
  }

  saveEditProfile(event: Event, id: string): void {
    event.preventDefault();
    this.profileService.updateProfile(id, {
      name: this.editName(),
      avatar: this.editAvatar(),
    });
    this.editingProfileId.set(null);
    this.audio.play('tap');
  }

  deleteProfile(id: string): void {
    this.profileService.deleteProfile(id);
    this.confirmingDeleteId.set(null);
    this.editingProfileId.set(null);
    this.audio.play('tap');
  }

  chooseHintMode(setting: HintModeSetting): void {
    this.hintModes.choose(setting);
    this.audio.play('tap');
  }

  isHintModeChosen(setting: HintModeSetting): boolean {
    return this.activeHintMode() === setting;
  }

  chooseTheme(id: ThemeId): void {
    this.themeService.choose(id);
    this.audio.play('tap');
  }

  isThemeChosen(id: ThemeId): boolean {
    return this.activeThemeId() === id;
  }

  chooseCharacter(id: string): void {
    this.media.chooseCharacter(id);
    this.audio.play('tap');
  }

  isChosen(id: string): boolean {
    return this.chosenCharacter().id === id;
  }

  chooseLanguage(id: AppLanguage): void {
    this.lang.set(id);
    this.audio.play('tap');
  }

  toggleReadAloud(): void {
    this.audio.toggleReadAloud();
    this.audio.play('tap');
  }

  testVoice(): void {
    const isFr = this.activeLanguage() === 'fr';
    this.speech.speak({
      utterances: [
        isFr
          ? 'Bonjour ! Jouons et apprenons ensemble !'
          : "Hi! Let's play and learn together!",
      ],
      lang: this.lang.bcp47(),
    });
  }

  toggleSounds(): void {
    this.audio.toggleSounds();
    this.audio.play('tap');
  }

  toggleMusic(): void {
    this.audio.toggleMusic();
  }

  resetMedia(): void {
    this.media.resetToDefaults();
  }

  /** Erases only the active kid's saved progress & settings live without wiping siblings. */
  startFresh(): void {
    this.profileService.resetActiveProfile();
    this.confirmingReset.set(false);
    this.audio.play('tap');
  }

  go(event: Event, href: string): void {
    const mouse = event as MouseEvent;
    if (mouse.metaKey || mouse.ctrlKey || mouse.shiftKey || mouse.button > 0) return;
    event.preventDefault();
    this.router.navigateTo(href, { clearUrlParams: true });
  }
}
