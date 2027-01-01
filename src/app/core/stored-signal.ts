import { DestroyRef, signal, WritableSignal } from '@angular/core';
import {
  DEFAULT_PROFILE_ID,
  PROFILES_STORAGE_KEY,
  profileStorageKey,
  resolveProfilesState,
} from './profiles';

/**
 * Active profile scope shared across all `profiledSignal` instances so
 * switching kids synchronously reloads every profile-scoped signal with zero
 * page reload.
 */
let activeProfileId: string = readStoredActiveProfileId();
const profileReloaders = new Set<() => void>();

function readStoredActiveProfileId(): string {
  try {
    const raw = localStorage.getItem(PROFILES_STORAGE_KEY);
    if (!raw) return DEFAULT_PROFILE_ID;
    return resolveProfilesState(JSON.parse(raw)).activeId;
  } catch {
    return DEFAULT_PROFILE_ID;
  }
}

export function getActiveProfileScope(): string {
  return activeProfileId;
}

/** Switches the active profile namespace and reloads every live profiled signal. */
export function setActiveProfileScope(profileId: string): void {
  activeProfileId = profileId || DEFAULT_PROFILE_ID;
  reloadProfiledSignals();
}

/** Re-reads every live profiled signal from localStorage (e.g. after a profile reset). */
export function reloadProfiledSignals(): void {
  for (const reload of profileReloaders) {
    reload();
  }
}

/**
 * A WritableSignal that persists to localStorage on every write (device-wide).
 *
 * Patching `set`/`update` (rather than using an `effect`) means these can be
 * created at field-initialiser time in a service without needing an injection
 * context, and a write is durable immediately rather than after change
 * detection settles — which matters because a child slamming the tab shut
 * mid-game should not lose her stars.
 */
export function storedSignal<T>(key: string, initial: T): WritableSignal<T> {
  const s = signal<T>(readJson(key, initial));
  const originalSet = s.set.bind(s);
  const originalUpdate = s.update.bind(s);

  s.set = (value: T) => {
    originalSet(value);
    writeJson(key, value);
  };
  s.update = (fn: (value: T) => T) => {
    originalUpdate(fn);
    writeJson(key, s());
  };
  return s;
}

/**
 * A WritableSignal scoped to the currently active kid profile.
 *
 * Reads and writes under `profileStorageKey(activeProfileId, baseKey)` and
 * automatically reloads whenever `setActiveProfileScope` switches profiles.
 * Pass `destroyRef` when creating one inside a component rather than a root
 * service so its reloader is unregistered on destroy.
 */
export function profiledSignal<T>(
  baseKey: string,
  initial: T,
  destroyRef?: DestroyRef,
): WritableSignal<T> {
  // If storage was cleared (e.g. in a fresh test), sync scope back to default.
  if (typeof localStorage !== 'undefined' && !localStorage.getItem(PROFILES_STORAGE_KEY)) {
    activeProfileId = DEFAULT_PROFILE_ID;
  }

  const keyFor = () => profileStorageKey(activeProfileId, baseKey);
  const s = signal<T>(readJson(keyFor(), initial));
  const originalSet = s.set.bind(s);
  const originalUpdate = s.update.bind(s);

  s.set = (value: T) => {
    originalSet(value);
    writeJson(keyFor(), value);
  };
  s.update = (fn: (value: T) => T) => {
    originalUpdate(fn);
    writeJson(keyFor(), s());
  };

  const reload = () => originalSet(readJson(keyFor(), initial));
  profileReloaders.add(reload);
  destroyRef?.onDestroy(() => profileReloaders.delete(reload));

  return s;
}

export function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    // Corrupt or unreadable (private mode, quota, hand-edited) — start fresh
    // rather than crashing the whole app on boot.
    return fallback;
  }
}

export function writeJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage full or blocked. The in-memory signal still works for this
    // session, so degrade quietly instead of interrupting play.
  }
}

export function removeKey(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    /* ignore */
  }
}
