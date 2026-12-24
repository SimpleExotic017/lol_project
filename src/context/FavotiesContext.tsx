import { useAuth } from "@/context/AuthContext";
import {
  clearLegacyFavoriteStorage,
  loadFavoriteBuilds,
  loadFavoriteChampionIds,
  removeLocalFavoriteBuild,
  saveFavoriteChampionIds,
  upsertLocalFavoriteBuild,
} from "@/storage/localStore";
import type { Build } from "@/types/models";
import AsyncStorage from "@react-native-async-storage/async-storage";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";

function getBuildIdsKey(userId: string) {
  return `lol_companion_fav_build_ids_v1_${userId}`;
}

interface FavoritesContextValue {
  favoriteChampionIds: string[];
  favoriteBuildIds: string[];
  isChampionFavorite: (id: string) => boolean;
  isBuildFavorite: (id: string) => boolean;
  toggleFavoriteChampion: (id: string) => Promise<void>;
  toggleFavoriteBuild: (buildOrId: Build | string) => Promise<void>;
  replaceFavoriteBuildId: (oldId: string, build: Build) => Promise<void>;
}

const FavoritesContext = createContext<FavoritesContextValue | null>(null);

export function FavoritesProvider({ children }: { children: React.ReactNode }) {
  const { user, isLoading: authLoading } = useAuth();
  const [favoriteChampionIds, setFavoriteChampionIds] = useState<string[]>([]);
  const [favoriteBuildIds, setFavoriteBuildIds] = useState<string[]>([]);

  const championsRef = useRef<string[]>([]);
  const buildIdsRef = useRef<string[]>([]);
  championsRef.current = favoriteChampionIds;
  buildIdsRef.current = favoriteBuildIds;

  useEffect(() => {
    let isMounted = true;

    if (authLoading) {
      return;
    }

    if (!user?.id) {
      setFavoriteChampionIds([]);
      setFavoriteBuildIds([]);
      void clearLegacyFavoriteStorage();
      return;
    }

    const userId = user.id;
    const buildIdsKey = getBuildIdsKey(userId);

    Promise.all([
      loadFavoriteChampionIds(userId),
      AsyncStorage.getItem(buildIdsKey),
      loadFavoriteBuilds(userId),
    ])
      .then(([storedChampionIds, buildIdsRaw, storedBuilds]) => {
        if (!isMounted) return;

        let parsedIds: string[] = [];
        if (buildIdsRaw) {
          try {
            const rawIds = JSON.parse(buildIdsRaw);
            if (Array.isArray(rawIds)) {
              parsedIds = rawIds.map(String);
            }
          } catch {}
        }

        const mergedBuildIds = Array.from(
          new Set([...parsedIds, ...storedBuilds.map((b) => String(b.id))]),
        );

        setFavoriteChampionIds(storedChampionIds);
        setFavoriteBuildIds(mergedBuildIds);
      })
      .catch(() => {
        if (isMounted) {
          setFavoriteChampionIds([]);
          setFavoriteBuildIds([]);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [user?.id, authLoading]);

  const isChampionFavorite = useCallback(
    (id: string) => {
      if (!user?.id) return false;
      return favoriteChampionIds.includes(id);
    },
    [user?.id, favoriteChampionIds],
  );

  const isBuildFavorite = useCallback(
    (id: string) => {
      if (!user?.id) return false;
      return favoriteBuildIds.includes(id);
    },
    [user?.id, favoriteBuildIds],
  );

  const toggleFavoriteChampion = useCallback(
    async (id: string) => {
      if (!user?.id) return;

      const current = championsRef.current;
      const next = current.includes(id)
        ? current.filter((item) => item !== id)
        : [id, ...current];

      championsRef.current = next;
      setFavoriteChampionIds(next);
      await saveFavoriteChampionIds(next, user.id);
    },
    [user?.id],
  );

  const toggleFavoriteBuild = useCallback(
    async (buildOrId: Build | string) => {
      if (!user?.id) return;

      const buildId = typeof buildOrId === "string" ? buildOrId : buildOrId.id;
      const current = buildIdsRef.current;
      const alreadyFavorite = current.includes(buildId);

      const nextIds = alreadyFavorite
        ? current.filter((item) => item !== buildId)
        : [buildId, ...current];

      buildIdsRef.current = nextIds;
      setFavoriteBuildIds(nextIds);
      await AsyncStorage.setItem(
        getBuildIdsKey(user.id),
        JSON.stringify(nextIds),
      );

      if (alreadyFavorite) {
        await removeLocalFavoriteBuild(buildId, user.id);
      } else if (typeof buildOrId !== "string") {
        await upsertLocalFavoriteBuild(buildOrId, user.id);
      }
    },
    [user?.id],
  );

  const replaceFavoriteBuildId = useCallback(
    async (oldId: string, build: Build) => {
      if (!user?.id) return;

      const current = buildIdsRef.current;
      const wasFavorite = current.includes(oldId) || current.includes(build.id);
      if (!wasFavorite) return;

      const withoutOld = current.filter(
        (item) => item !== oldId && item !== build.id,
      );
      const nextIds = [build.id, ...withoutOld];

      buildIdsRef.current = nextIds;
      setFavoriteBuildIds(nextIds);
      await AsyncStorage.setItem(
        getBuildIdsKey(user.id),
        JSON.stringify(nextIds),
      );

      await removeLocalFavoriteBuild(oldId, user.id);
      await upsertLocalFavoriteBuild(build, user.id);
    },
    [user?.id],
  );

  return (
    <FavoritesContext.Provider
      value={{
        favoriteChampionIds,
        favoriteBuildIds,
        isChampionFavorite,
        isBuildFavorite,
        toggleFavoriteChampion,
        toggleFavoriteBuild,
        replaceFavoriteBuildId,
      }}
    >
      {children}
    </FavoritesContext.Provider>
  );
}

export function useFavorites(): FavoritesContextValue {
  const context = useContext(FavoritesContext);
  if (!context) {
    throw new Error("useFavorites must be used within a FavoritesProvider.");
  }
  return context;
}
