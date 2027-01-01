import { afterEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_PROFILE_ID,
  PROFILES_STORAGE_KEY,
  addKidProfile,
  defaultProfilesState,
  eraseProfileStorage,
  profileStorageKey,
  readProfileStars,
  removeKidProfile,
  resolveProfilesState,
  updateKidProfile,
} from './profiles';
import { profiledSignal, setActiveProfileScope } from './stored-signal';

describe('kid profiles and isolated storage', () => {
  afterEach(() => {
    localStorage.clear();
    setActiveProfileScope(DEFAULT_PROFILE_ID);
  });

  it('keeps default profile keys unprefixed and isolates additional profiles under klg.p.<id>.*', () => {
    expect(profileStorageKey(DEFAULT_PROFILE_ID, 'klg.progress')).toBe('klg.progress');
    expect(profileStorageKey('p2', 'klg.progress')).toBe('klg.p.p2.progress');
    expect(profileStorageKey('p2', 'klg.theme')).toBe('klg.p.p2.theme');
    expect(profileStorageKey('p2', 'klg.audio.sounds')).toBe('klg.p.p2.audio.sounds');
  });

  it('adds, updates, and deletes profiles without ever leaving zero profiles', () => {
    const base = defaultProfilesState();
    expect(base.profiles).toHaveLength(1);

    const { state: withLeo, created: leo } = addKidProfile(base, 'Leo', '🐉');
    expect(withLeo.profiles).toHaveLength(2);
    expect(withLeo.activeId).toBe(leo.id);
    expect(leo.name).toBe('Leo');
    expect(leo.avatar).toBe('🐉');

    const renamed = updateKidProfile(withLeo, leo.id, { name: 'Léon', avatar: '🦁' });
    expect(renamed.profiles.find((p) => p.id === leo.id)).toEqual({
      id: leo.id,
      name: 'Léon',
      avatar: '🦁',
    });

    const removed = removeKidProfile(renamed, leo.id);
    expect(removed.profiles).toHaveLength(1);
    expect(removed.activeId).toBe(DEFAULT_PROFILE_ID);

    // Cannot delete the final remaining profile.
    expect(removeKidProfile(removed, DEFAULT_PROFILE_ID).profiles).toHaveLength(1);
  });

  it('reloads profiledSignal values immediately when switching between kids', () => {
    const stars = profiledSignal('klg.test.stars', 0);
    const theme = profiledSignal('klg.test.theme', 'default');

    stars.set(12);
    theme.set('christmas');
    expect(localStorage.getItem('klg.test.stars')).toBe('12');

    // Switch to second kid -> starts fresh without touching first kid's data.
    setActiveProfileScope('p2');
    expect(stars()).toBe(0);
    expect(theme()).toBe('default');

    stars.set(5);
    theme.set('default');
    expect(localStorage.getItem('klg.p.p2.test.stars')).toBe('5');

    // Switch back to first kid -> original data immediately restored!
    setActiveProfileScope(DEFAULT_PROFILE_ID);
    expect(stars()).toBe(12);
    expect(theme()).toBe('christmas');
  });

  it('erases one profile storage without touching siblings, profile list, or shared media/keys', () => {
    localStorage.setItem(PROFILES_STORAGE_KEY, JSON.stringify(defaultProfilesState()));
    localStorage.setItem('klg.keys.gemini', '"secret"');
    localStorage.setItem('klg.mediaPack', '{"version":1}');
    localStorage.setItem('klg.progress', JSON.stringify({ stars: 20 }));
    localStorage.setItem('klg.theme', '"christmas"');
    localStorage.setItem('klg.p.p2.progress', JSON.stringify({ stars: 9 }));
    localStorage.setItem('klg.p.p2.theme', '"default"');

    // Erase only default profile -> p2 and shared keys stay intact.
    eraseProfileStorage(localStorage, DEFAULT_PROFILE_ID);
    expect(localStorage.getItem('klg.progress')).toBeNull();
    expect(localStorage.getItem('klg.theme')).toBeNull();
    expect(localStorage.getItem('klg.p.p2.progress')).not.toBeNull();
    expect(localStorage.getItem('klg.keys.gemini')).toBe('"secret"');
    expect(localStorage.getItem('klg.mediaPack')).toBe('{"version":1}');
    expect(localStorage.getItem(PROFILES_STORAGE_KEY)).not.toBeNull();

    // Erase only p2 -> p2 keys removed, shared keys stay intact.
    expect(readProfileStars(localStorage, 'p2')).toBe(9);
    eraseProfileStorage(localStorage, 'p2');
    expect(localStorage.getItem('klg.p.p2.progress')).toBeNull();
    expect(readProfileStars(localStorage, 'p2')).toBe(0);
    expect(localStorage.getItem(PROFILES_STORAGE_KEY)).not.toBeNull();
  });

  it('recovers cleanly from corrupt or empty stored profile state', () => {
    expect(resolveProfilesState(null).profiles).toHaveLength(1);
    expect(resolveProfilesState({ activeId: 'missing', profiles: [] }).profiles).toHaveLength(1);
    const cleaned = resolveProfilesState({
      activeId: 'ghost',
      profiles: [{ id: 'a', name: '  Mia ', avatar: '🦄' }],
    });
    expect(cleaned.activeId).toBe('a');
    expect(cleaned.profiles[0].name).toBe('Mia');
  });
});
