import { KEPT_ON_FRESH_START } from './fresh-start';

/**
 * Multiple kid profiles sharing one phone or tablet.
 *
 * Each child gets completely separate localStorage keys for stars, prizes,
 * badges, theme, character choice, sound settings, pack options, map progress,
 * and Mountain Trail adventure progress.
 *
 * The default profile (`'default'`) keeps the original unprefixed `klg.*` keys
 * so existing saved progress on a device works immediately with zero migration
 * risk, while additional profiles store under `klg.p.<id>.<key>`.
 *
 * Pure and Angular-free so profile management and key isolation are unit-tested
 * directly.
 */

export const PROFILES_STORAGE_KEY = 'klg.profiles';
export const DEFAULT_PROFILE_ID = 'default';
const KLG_PREFIX = 'klg.';
const PROFILE_PREFIX = 'klg.p.';

export const PROFILE_AVATARS = [
  '🦊',
  '🐉',
  '🦄',
  '🐼',
  '🦁',
  '🐸',
  '🦋',
  '🌟',
  '🚀',
  '🎨',
  '🐱',
  '🦖',
] as const;

export interface KidProfile {
  id: string;
  name: string;
  avatar: string;
}

export interface ProfilesState {
  activeId: string;
  profiles: KidProfile[];
}

export function defaultProfilesState(): ProfilesState {
  return {
    activeId: DEFAULT_PROFILE_ID,
    profiles: [{ id: DEFAULT_PROFILE_ID, name: 'Elyse', avatar: '🦊' }],
  };
}

/** Cleans a stored profiles blob, guaranteeing at least one valid profile. */
export function resolveProfilesState(
  raw: Partial<ProfilesState> | null | undefined,
): ProfilesState {
  if (!raw || !Array.isArray(raw.profiles) || raw.profiles.length === 0) {
    return defaultProfilesState();
  }
  const seen = new Set<string>();
  const profiles: KidProfile[] = [];
  for (const item of raw.profiles) {
    if (!item || typeof item.id !== 'string' || !item.id.trim()) continue;
    const id = item.id.trim();
    if (seen.has(id)) continue;
    seen.add(id);
    const name =
      typeof item.name === 'string' && item.name.trim()
        ? item.name.trim().slice(0, 24)
        : `Player ${profiles.length + 1}`;
    const avatar =
      typeof item.avatar === 'string' && item.avatar.trim()
        ? item.avatar.trim()
        : PROFILE_AVATARS[profiles.length % PROFILE_AVATARS.length];
    profiles.push({ id, name, avatar });
  }
  if (profiles.length === 0) return defaultProfilesState();

  const activeId =
    typeof raw.activeId === 'string' && profiles.some((p) => p.id === raw.activeId)
      ? raw.activeId
      : profiles[0].id;
  return { activeId, profiles };
}

/**
 * Maps a logical `klg.<name>` key into a profile's isolated storage namespace.
 *
 * The `'default'` profile uses the original `klg.<name>` keys directly so
 * existing data on a device is preserved seamlessly. Every other profile lives
 * under `klg.p.<profileId>.<name>`.
 */
export function profileStorageKey(profileId: string, baseKey: string): string {
  if (profileId === DEFAULT_PROFILE_ID) return baseKey;
  const suffix = baseKey.startsWith(KLG_PREFIX)
    ? baseKey.slice(KLG_PREFIX.length)
    : baseKey;
  return `${PROFILE_PREFIX}${profileId}.${suffix}`;
}

/** Picks an unused avatar for a new profile when none is explicitly chosen. */
export function pickNextAvatar(profiles: readonly KidProfile[]): string {
  const used = new Set(profiles.map((p) => p.avatar));
  return (
    PROFILE_AVATARS.find((a) => !used.has(a)) ??
    PROFILE_AVATARS[profiles.length % PROFILE_AVATARS.length]
  );
}

/** Creates a new profile with a unique id and makes it active. */
export function addKidProfile(
  state: ProfilesState,
  name: string,
  avatar?: string,
): { state: ProfilesState; created: KidProfile } {
  const cleanName = name.trim().slice(0, 24) || `Player ${state.profiles.length + 1}`;
  const cleanAvatar = avatar?.trim() || pickNextAvatar(state.profiles);

  let n = state.profiles.length + 1;
  let id = `p${n}`;
  while (state.profiles.some((p) => p.id === id)) {
    n++;
    id = `p${n}`;
  }

  const created: KidProfile = { id, name: cleanName, avatar: cleanAvatar };
  return {
    created,
    state: {
      activeId: created.id,
      profiles: [...state.profiles, created],
    },
  };
}

/** Renames or changes the avatar of an existing profile. */
export function updateKidProfile(
  state: ProfilesState,
  id: string,
  patch: { name?: string; avatar?: string },
): ProfilesState {
  return {
    ...state,
    profiles: state.profiles.map((p) => {
      if (p.id !== id) return p;
      const nextName =
        patch.name !== undefined && patch.name.trim()
          ? patch.name.trim().slice(0, 24)
          : p.name;
      const nextAvatar =
        patch.avatar !== undefined && patch.avatar.trim()
          ? patch.avatar.trim()
          : p.avatar;
      return { ...p, name: nextName, avatar: nextAvatar };
    }),
  };
}

/** Removes a profile unless it is the last remaining one. */
export function removeKidProfile(state: ProfilesState, id: string): ProfilesState {
  if (state.profiles.length <= 1) return state;
  const profiles = state.profiles.filter((p) => p.id !== id);
  if (profiles.length === state.profiles.length) return state;
  const activeId = state.activeId === id ? profiles[0].id : state.activeId;
  return { activeId, profiles };
}

/**
 * Erases every saved progress & setting key belonging to one profile without
 * touching other kids' profiles, the profile list, API keys, or custom media.
 */
export function eraseProfileStorage(storage: Storage, profileId: string): string[] {
  const doomed: string[] = [];
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (!key) continue;
    if (profileId === DEFAULT_PROFILE_ID) {
      if (
        key.startsWith(KLG_PREFIX) &&
        key !== PROFILES_STORAGE_KEY &&
        !key.startsWith(PROFILE_PREFIX) &&
        !KEPT_ON_FRESH_START.includes(key)
      ) {
        doomed.push(key);
      }
    } else if (key.startsWith(`${PROFILE_PREFIX}${profileId}.`)) {
      doomed.push(key);
    }
  }
  for (const key of doomed) storage.removeItem(key);
  return doomed;
}

/** Reads a profile's saved star total from storage, returning 0 if none yet. */
export function readProfileStars(storage: Storage, profileId: string): number {
  try {
    const raw = storage.getItem(profileStorageKey(profileId, 'klg.progress'));
    if (!raw) return 0;
    const parsed = JSON.parse(raw) as { stars?: unknown };
    return typeof parsed?.stars === 'number' && Number.isFinite(parsed.stars)
      ? parsed.stars
      : 0;
  } catch {
    return 0;
  }
}
