import type { Build, Profile } from "@/types/models";
import AsyncStorage from "@react-native-async-storage/async-storage";

const PROFILE_PREFS_PREFIX = "@lol_project:profile_prefs:";
const PRIVATE_BUILDS_KEY = "@lol_project:private_builds";
const FAVORITE_BUILDS_KEY = "@lol_project:favorite_builds";
const FAVORITE_CHAMPIONS_KEY = "@lol_project:favorite_champions";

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

export async function loadFavoriteBuilds(): Promise<Build[]> {
  const raw = await AsyncStorage.getItem(FAVORITE_BUILDS_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as Build[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function saveFavoriteBuilds(builds: Build[]): Promise<void> {
  await AsyncStorage.setItem(FAVORITE_BUILDS_KEY, JSON.stringify(builds));
}

export async function upsertLocalFavoriteBuild(build: Build): Promise<Build[]> {
  const current = await loadFavoriteBuilds();
  const next = [build, ...current.filter((b) => b.id !== build.id)];
  await saveFavoriteBuilds(next);
  return next;
}

export async function removeLocalFavoriteBuild(
  buildId: string,
): Promise<Build[]> {
  const current = await loadFavoriteBuilds();
  const next = current.filter((b) => b.id !== buildId);
  await saveFavoriteBuilds(next);
  return next;
}

export async function findLocalBuildById(
  buildId: string,
): Promise<Build | null> {
  const [privates, favorites] = await Promise.all([
    loadPrivateBuilds(),
    loadFavoriteBuilds(),
  ]);
  return (
    privates.find((b) => b.id === buildId) ??
    favorites.find((b) => b.id === buildId) ??
    null
  );
}

export async function loadFavoriteChampionIds(): Promise<string[]> {
  const raw = await AsyncStorage.getItem(FAVORITE_CHAMPIONS_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as string[];
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

export async function saveFavoriteChampionIds(ids: string[]): Promise<void> {
  await AsyncStorage.setItem(FAVORITE_CHAMPIONS_KEY, JSON.stringify(ids));
}
