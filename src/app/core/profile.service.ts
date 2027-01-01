import { Injectable, computed } from '@angular/core';
import {
  KidProfile,
  PROFILE_AVATARS,
  PROFILES_STORAGE_KEY,
  ProfilesState,
  addKidProfile,
  defaultProfilesState,
  eraseProfileStorage,
  readProfileStars,
  removeKidProfile,
  resolveProfilesState,
  updateKidProfile,
} from './profiles';
import {
  reloadProfiledSignals,
  setActiveProfileScope,
  storedSignal,
} from './stored-signal';

/**
 * Manages kid profiles on this device and switches the active storage scope
 * synchronously across every service (stars, prizes, theme, character, sounds,
 * pack options, map, and adventure trail).
 */
@Injectable({ providedIn: 'root' })
export class ProfileService {
  private readonly raw = storedSignal<ProfilesState>(
    PROFILES_STORAGE_KEY,
    defaultProfilesState(),
  );

  readonly state = computed<ProfilesState>(() => resolveProfilesState(this.raw()));
  readonly profiles = computed<readonly KidProfile[]>(() => this.state().profiles);
  readonly activeId = computed<string>(() => this.state().activeId);
  readonly activeProfile = computed<KidProfile>(
    () =>
      this.profiles().find((p) => p.id === this.activeId()) ?? this.profiles()[0],
  );
  readonly hasMultiple = computed(() => this.profiles().length > 1);
  readonly avatars = PROFILE_AVATARS;

  constructor() {
    const clean = resolveProfilesState(this.raw());
    setActiveProfileScope(clean.activeId);
  }

  switchTo(id: string): void {
    const current = this.state();
    if (!current.profiles.some((p) => p.id === id) || current.activeId === id) {
      return;
    }
    this.raw.set({ ...current, activeId: id });
    setActiveProfileScope(id);
  }

  addProfile(name: string, avatar?: string): KidProfile {
    const { state, created } = addKidProfile(this.state(), name, avatar);
    this.raw.set(state);
    setActiveProfileScope(created.id);
    return created;
  }

  updateProfile(id: string, patch: { name?: string; avatar?: string }): void {
    this.raw.set(updateKidProfile(this.state(), id, patch));
  }

  deleteProfile(id: string): void {
    const before = this.state();
    if (before.profiles.length <= 1) return;
    const after = removeKidProfile(before, id);
    if (typeof localStorage !== 'undefined') {
      eraseProfileStorage(localStorage, id);
    }
    this.raw.set(after);
    setActiveProfileScope(after.activeId);
  }

  /** Erases only the active kid's progress and settings, keeping all other profiles. */
  resetActiveProfile(): void {
    const id = this.activeId();
    if (typeof localStorage !== 'undefined') {
      eraseProfileStorage(localStorage, id);
    }
    reloadProfiledSignals();
  }

  /** Saved star total for any profile (useful in the quick switcher list). */
  starsFor(profileId: string): number {
    if (typeof localStorage === 'undefined') return 0;
    return readProfileStars(localStorage, profileId);
  }
}
