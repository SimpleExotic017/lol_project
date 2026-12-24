import type { Build, Profile } from "@/types/models";
import AsyncStorage from "@react-native-async-storage/async-storage";

const PROFILE_PREFS_PREFIX = "@lol_project:profile_prefs:";
const PRIVATE_BUILDS_KEY = "@lol_project:private_builds";
const FAVORITE_BUILDS_PREFIX = "@lol_project:favorite_builds:";
const FAVORITE_CHAMPIONS_PREFIX = "@lol_project:favorite_champions:";

const LEGACY_FAVORITE_BUILDS_KEY = "@lol_project:favorite_builds";
const LEGACY_FAVORITE_CHAMPIONS_KEY = "@lol_project:favorite_champions";

export interface StoredProfilePreferences {
  summonerName: string;
  region: string;
  avatarUri?: string;
  biometricsEnabled: boolean;
  notificationsEnabled: boolean;
  darkModeEnabled: boolean;
}

export const DEFAULT_PROFILE_PREFERENCES: StoredProfilePreferences = {
  summonerName: "username",
  region: "EUW",
  avatarUri: undefined,
  biometricsEnabled: false,
  notificationsEnabled: false,
  darkModeEnabled: true,
};

function profilePrefsKey(userId: string): string {
  const safeId = userId.trim() || "guest";
  return `${PROFILE_PREFS_PREFIX}${safeId}`;
}

function favoriteBuildsKey(userId: string): string {
  return `${FAVORITE_BUILDS_PREFIX}${userId.trim()}`;
}

function favoriteChampionsKey(userId: string): string {
  return `${FAVORITE_CHAMPIONS_PREFIX}${userId.trim()}`;
}

function isAuthenticatedUserId(userId?: string): userId is string {
  return Boolean(userId && userId.trim() && userId.trim() !== "guest");
}

export async function clearLegacyFavoriteStorage(): Promise<void> {
  await AsyncStorage.multiRemove([
    LEGACY_FAVORITE_BUILDS_KEY,
    LEGACY_FAVORITE_CHAMPIONS_KEY,
  ]).catch(() => {});
}

export async function loadProfilePreferences(
  userId = "guest",
): Promise<StoredProfilePreferences> {
  const raw = await AsyncStorage.getItem(profilePrefsKey(userId));
  if (!raw) {
    return { ...DEFAULT_PROFILE_PREFERENCES };
  }

  try {
    const parsed = JSON.parse(raw) as Partial<StoredProfilePreferences>;
    return {
      ...DEFAULT_PROFILE_PREFERENCES,
      ...parsed,
    };
  } catch {
    return { ...DEFAULT_PROFILE_PREFERENCES };
  }
}

export async function saveProfilePreferences(
  patch: Partial<StoredProfilePreferences>,
  userId = "guest",
): Promise<StoredProfilePreferences> {
  const current = await loadProfilePreferences(userId);
  const next: StoredProfilePreferences = {
    ...current,
    ...patch,
  };
  await AsyncStorage.setItem(profilePrefsKey(userId), JSON.stringify(next));
  return next;
}

export async function clearProfilePreferences(userId: string): Promise<void> {
  await AsyncStorage.removeItem(profilePrefsKey(userId));
}

export function mergeProfileWithPreferences(
  remote: Profile | null,
  prefs: StoredProfilePreferences,
): Profile {
  return {
    id: remote?.id ?? "guest",
    summonerName: prefs.summonerName || remote?.summonerName || "username",
    region: prefs.region || remote?.region || "EUW",
    avatarUri: prefs.avatarUri ?? remote?.avatarUri,
    biometricsEnabled: prefs.biometricsEnabled,
    notificationsEnabled: prefs.notificationsEnabled,
    darkModeEnabled: prefs.darkModeEnabled,
  };
}

export async function loadPrivateBuilds(): Promise<Build[]> {
  const raw = await AsyncStorage.getItem(PRIVATE_BUILDS_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as Build[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function savePrivateBuilds(builds: Build[]): Promise<void> {
  await AsyncStorage.setItem(PRIVATE_BUILDS_KEY, JSON.stringify(builds));
}

export async function upsertPrivateBuild(build: Build): Promise<Build[]> {
  const current = await loadPrivateBuilds();
  const next = [build, ...current.filter((b) => b.id !== build.id)];
  await savePrivateBuilds(next);
  return next;
}

export async function removePrivateBuild(buildId: string): Promise<Build[]> {
  const current = await loadPrivateBuilds();
  const next = current.filter((b) => b.id !== buildId);
  await savePrivateBuilds(next);
  return next;
}

export async function loadFavoriteBuilds(userId?: string): Promise<Build[]> {
  if (!isAuthenticatedUserId(userId)) return [];

  const raw = await AsyncStorage.getItem(favoriteBuildsKey(userId));
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as Build[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function saveFavoriteBuilds(
  builds: Build[],
  userId?: string,
): Promise<void> {
  if (!isAuthenticatedUserId(userId)) return;
  await AsyncStorage.setItem(favoriteBuildsKey(userId), JSON.stringify(builds));
}

export async function upsertLocalFavoriteBuild(
  build: Build,
  userId?: string,
): Promise<Build[]> {
  if (!isAuthenticatedUserId(userId)) return [];

  const current = await loadFavoriteBuilds(userId);
  const next = [build, ...current.filter((b) => b.id !== build.id)];
  await saveFavoriteBuilds(next, userId);
  return next;
}

export async function updateLocalFavoriteBuildIfPresent(
  build: Build,
  userId?: string,
): Promise<void> {
  if (!isAuthenticatedUserId(userId)) return;

  const current = await loadFavoriteBuilds(userId);
  if (!current.some((b) => b.id === build.id)) return;

  const next = current.map((b) => (b.id === build.id ? build : b));
  await saveFavoriteBuilds(next, userId);
}

export async function removeLocalFavoriteBuild(
  buildId: string,
  userId?: string,
): Promise<Build[]> {
  if (!isAuthenticatedUserId(userId)) return [];

  const current = await loadFavoriteBuilds(userId);
  const next = current.filter((b) => b.id !== buildId);
  await saveFavoriteBuilds(next, userId);
  return next;
}

export async function findLocalBuildById(
  buildId: string,
  userId?: string,
): Promise<Build | null> {
  const [privates, favorites] = await Promise.all([
    loadPrivateBuilds(),
    loadFavoriteBuilds(userId),
  ]);
  return (
    privates.find((b) => b.id === buildId) ??
    favorites.find((b) => b.id === buildId) ??
    null
  );
}

export async function loadFavoriteChampionIds(
  userId?: string,
): Promise<string[]> {
  if (!isAuthenticatedUserId(userId)) return [];

  const raw = await AsyncStorage.getItem(favoriteChampionsKey(userId));
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as string[];
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

export async function saveFavoriteChampionIds(
  ids: string[],
  userId?: string,
): Promise<void> {
  if (!isAuthenticatedUserId(userId)) return;
  await AsyncStorage.setItem(favoriteChampionsKey(userId), JSON.stringify(ids));
}
