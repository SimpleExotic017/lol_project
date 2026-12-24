import type { Build, Champion, Profile } from "@/types/models";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { Platform } from "react-native";

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim() ?? "";
const supabaseAnonKey =
  process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ?? "";

const memoryStorage = {
  getItem: async (_key: string): Promise<string | null> => null,
  setItem: async (_key: string, _value: string): Promise<void> => {},
  removeItem: async (_key: string): Promise<void> => {},
};

function getAuthStorage() {
  if (Platform.OS === "web" && typeof window === "undefined") {
    return memoryStorage;
  }
  return AsyncStorage;
}

function createSafeSupabaseClient(): SupabaseClient {
  if (!supabaseUrl || !supabaseAnonKey) {
    console.warn(
      "[Supabase] Ontbrekende EXPO_PUBLIC_SUPABASE_URL of EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY. Controleer je .env en herstart met `npx expo start -c`.",
    );
    return createClient(
      "https://placeholder.supabase.co",
      "public-anon-key-missing",
      {
        auth: { persistSession: false, autoRefreshToken: false },
      },
    );
  }

  const isServerWeb = Platform.OS === "web" && typeof window === "undefined";

  return createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      storage: getAuthStorage(),
      autoRefreshToken: !isServerWeb,
      persistSession: !isServerWeb,
      detectSessionInUrl: false,
      flowType: "pkce",
    },
  });
}

export const supabase = createSafeSupabaseClient();

function assertSupabaseConfigured(): void {
  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error(
      "Supabase is niet geconfigureerd. Zet EXPO_PUBLIC_SUPABASE_URL en EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY in je .env en herstart met `npx expo start -c`.",
    );
  }
}

export interface CreatePublicBuildInput {
  title: string;
  championId: string;
  championName: string;
  isPublic: boolean;
  itemIds: string[];
  runeId: string;
  spells: [string, string];
  authorId?: string;
  authorName?: string;
}

function mapBuildRow(row: any): Build {
  const rawSpells = Array.isArray(row.spells) ? row.spells : [];
  const spells: [string, string] = [
    rawSpells[0] ?? "Flash",
    rawSpells[1] ?? "Ignite",
  ];

  return {
    id: String(row.id),
    title: row.title ?? "Naamloze build",
    championId: String(row.champion_id ?? row.championId ?? ""),
    championName: row.champion_name ?? row.championName ?? "Champion",
    isPublic: Boolean(row.is_public ?? row.isPublic ?? true),
    itemIds: Array.isArray(row.item_ids)
      ? row.item_ids.map(String)
      : Array.isArray(row.itemIds)
        ? row.itemIds.map(String)
        : [],
    runeId: String(row.rune_id ?? row.runeId ?? ""),
    spells,
    authorId: row.author_id ?? row.authorId ?? undefined,
    authorName: row.author_name ?? row.authorName ?? undefined,
    createdAt: row.created_at ?? row.createdAt ?? undefined,
  };
}

/**
 * Verrijkt een lijst met builds door voor elke unieke authorId de meest actuele
 * summoner_name op te halen uit de 'profiles' tabel.
 */
async function enrichBuildsWithLiveAuthorNames(
  builds: Build[],
): Promise<Build[]> {
  const authorIds = Array.from(
    new Set(
      builds
        .map((b) => b.authorId)
        .filter((id): id is string => Boolean(id && id !== "demo-user")),
    ),
  );

  if (authorIds.length === 0) return builds;

  try {
    const { data: profilesData, error } = await supabase
      .from("profiles")
      .select("id, summoner_name")
      .in("id", authorIds);

    if (error || !profilesData) return builds;

    const nameMap: Record<string, string> = {};
    for (const p of profilesData) {
      const sName = p.summoner_name?.trim();
      if (sName && sName.toLowerCase() !== "username") {
        nameMap[String(p.id)] = sName;
      }
    }

    return builds.map((b) => {
      if (b.authorId && nameMap[b.authorId]) {
        return { ...b, authorName: nameMap[b.authorId] };
      }
      return b;
    });
  } catch {
    return builds;
  }
}

function isMissingColumnError(error: any): boolean {
  const msg = String(error?.message ?? "").toLowerCase();
  return (
    error?.code === "PGRST204" ||
    msg.includes("does not exist") ||
    msg.includes("could not find the")
  );
}

export async function fetchChampions(): Promise<Champion[]> {
  assertSupabaseConfigured();

  const { data, error } = await supabase
    .from("champions")
    .select("*")
    .order("name", { ascending: true });

  if (error) throw error;

  return (data ?? []).map((row: any) => ({
    id: String(row.id),
    name: row.name ?? "",
    title: row.title ?? "",
    role: row.role ?? "",
    imageUrl: row.image_url ?? row.imageUrl ?? "",
  }));
}

export async function fetchPublicBuilds(): Promise<Build[]> {
  assertSupabaseConfigured();

  const { data, error } = await supabase
    .from("builds")
    .select("*")
    .eq("is_public", true)
    .order("created_at", { ascending: false });

  if (error) throw error;

  const rawBuilds = (data ?? []).map(mapBuildRow);
  return enrichBuildsWithLiveAuthorNames(rawBuilds);
}

export async function fetchBuildById(buildId: string): Promise<Build | null> {
  assertSupabaseConfigured();

  const { data, error } = await supabase
    .from("builds")
    .select("*")
    .eq("id", buildId)
    .maybeSingle();

  if (error) throw error;
  if (!data) return null;

  const mapped = mapBuildRow(data);
  const [enriched] = await enrichBuildsWithLiveAuthorNames([mapped]);
  return enriched;
}

export async function createPublicBuild(
  build: CreatePublicBuildInput,
): Promise<Build> {
  assertSupabaseConfigured();

  const { data: authData } = await supabase.auth.getUser();
  const authUser = authData.user;
  const resolvedAuthorId = authUser?.id ?? build.authorId ?? "demo-user";

  let resolvedAuthorName = build.authorName?.trim() || "";
  if (!resolvedAuthorName || resolvedAuthorName.toLowerCase() === "username") {
    if (authUser?.id) {
      const remoteProfile = await fetchProfile(authUser.id).catch(() => null);
      const remoteName = remoteProfile?.summonerName?.trim();
      if (remoteName && remoteName.toLowerCase() !== "username") {
        resolvedAuthorName = remoteName;
      }
    }
  }

  if (!resolvedAuthorName || resolvedAuthorName.toLowerCase() === "username") {
    const meta = (authUser?.user_metadata ?? {}) as Record<string, any>;
    const metaName =
      meta.full_name ??
      meta.name ??
      meta.preferred_username ??
      meta.user_name ??
      authUser?.email?.split("@")[0];
    resolvedAuthorName =
      typeof metaName === "string" && metaName.trim().length > 0
        ? metaName.trim()
        : "Summoner";
  }

  const fullPayload: Record<string, any> = {
    title: build.title,
    champion_id: build.championId,
    champion_name: build.championName,
    is_public: true,
    item_ids: build.itemIds,
    rune_id: build.runeId,
    spells: build.spells,
    author_id: resolvedAuthorId,
    author_name: resolvedAuthorName,
  };

  let { data, error } = await supabase
    .from("builds")
    .insert(fullPayload)
    .select("*")
    .single();

  if (error && isMissingColumnError(error)) {
    const { author_name: _a, ...withoutAuthorName } = fullPayload;
    const retry1 = await supabase
      .from("builds")
      .insert(withoutAuthorName)
      .select("*")
      .single();
    data = retry1.data;
    error = retry1.error;

    if (error && isMissingColumnError(error)) {
      const { spells: _s, ...minimalPayload } = withoutAuthorName;
      const retry2 = await supabase
        .from("builds")
        .insert(minimalPayload)
        .select("*")
        .single();
      data = retry2.data;
      error = retry2.error;
    }
  }

  if (error) throw error;

  const mapped = mapBuildRow(data);
  const [enriched] = await enrichBuildsWithLiveAuthorNames([mapped]);
  return enriched;
}

export async function deletePublicBuild(buildId: string): Promise<void> {
  assertSupabaseConfigured();

  const { data: authData } = await supabase.auth.getUser();
  const authUserId = authData.user?.id;

  let query = supabase.from("builds").delete().eq("id", buildId);
  if (authUserId) {
    query = query.eq("author_id", authUserId);
  }

  const { data, error } = await query.select("id");
  if (error) throw error;

  if (!data || data.length === 0) {
    throw new Error(
      "Geen build verwijderd. Controleer of je de auteur bent en of je Supabase DELETE RLS-policy dit toestaat.",
    );
  }
}

export async function updatePublicBuildsAuthorName(
  authorId: string,
  authorName: string,
): Promise<void> {
  assertSupabaseConfigured();

  const trimmed = authorName.trim();
  if (!authorId || !trimmed || trimmed.toLowerCase() === "username") return;

  const { error } = await supabase
    .from("builds")
    .update({ author_name: trimmed })
    .eq("author_id", authorId);

  if (error && !isMissingColumnError(error)) {
    throw error;
  }
}

export async function fetchProfile(profileId: string): Promise<Profile | null> {
  assertSupabaseConfigured();

  const { data, error } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", profileId)
    .maybeSingle();

  if (error) throw error;
  if (!data) return null;

  return {
    id: String(data.id),
    summonerName: data.summoner_name ?? data.summonerName ?? "username",
    region: data.region ?? "EUW",
    avatarUri: data.avatar_uri ?? data.avatarUri ?? undefined,
    biometricsEnabled: Boolean(
      data.biometrics_enabled ?? data.biometricsEnabled ?? false,
    ),
    notificationsEnabled: Boolean(
      data.notifications_enabled ?? data.notificationsEnabled ?? false,
    ),
    darkModeEnabled: Boolean(
      data.dark_mode_enabled ?? data.darkModeEnabled ?? true,
    ),
  };
}

export async function upsertProfile(profile: Profile): Promise<void> {
  assertSupabaseConfigured();

  const payload = {
    id: profile.id,
    summoner_name: profile.summonerName,
    region: profile.region,
    avatar_uri: profile.avatarUri ?? null,
    biometrics_enabled: profile.biometricsEnabled,
    notifications_enabled: profile.notificationsEnabled,
    dark_mode_enabled: profile.darkModeEnabled,
  };

  const { error } = await supabase
    .from("profiles")
    .upsert(payload, { onConflict: "id" });

  if (error) throw error;
}
