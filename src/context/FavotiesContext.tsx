import {
  loadFavoriteBuilds,
  removeLocalFavoriteBuild,
  upsertLocalFavoriteBuild,
} from "@/storage/localStore";
import type { Build } from "@/types/models";
import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { createContext, useContext, useEffect, useState } from "react";

const FAV_CHAMPIONS_KEY = "lol_companion_fav_champions_v1";
const FAV_BUILD_IDS_KEY = "lol_companion_fav_build_ids_v1";

interface FavoritesContextValue {
  favoriteChampionIds: string[];
  favoriteBuildIds: string[];
  isChampionFavorite: (id: string) => boolean;
  isBuildFavorite: (id: string) => boolean;
  toggleFavoriteChampion: (id: string) => Promise<void>;
  toggleFavoriteBuild: (buildOrId: Build | string) => Promise<void>;
}

const FavoritesContext = createContext<FavoritesContextValue | null>(null);

export function FavoritesProvider({ children }: { children: React.ReactNode }) {
  const [favoriteChampionIds, setFavoriteChampionIds] = useState<string[]>([]);
  const [favoriteBuildIds, setFavoriteBuildIds] = useState<string[]>([]);

  useEffect(() => {
    Promise.all([
      AsyncStorage.getItem(FAV_CHAMPIONS_KEY),
      AsyncStorage.getItem(FAV_BUILD_IDS_KEY),
      loadFavoriteBuilds(),
    ]).then(([champRaw, buildIdsRaw, storedBuilds]) => {
      if (champRaw) {
        try {
          setFavoriteChampionIds(JSON.parse(champRaw));
        } catch {}
      }
      const parsedIds: string[] = buildIdsRaw ? JSON.parse(buildIdsRaw) : [];
      const mergedIds = Array.from(
        new Set([...parsedIds, ...storedBuilds.map((b) => b.id)]),
      );
      setFavoriteBuildIds(mergedIds);
    });
  }, []);

  const isChampionFavorite = (id: string) => favoriteChampionIds.includes(id);
  const isBuildFavorite = (id: string) => favoriteBuildIds.includes(id);

  async function toggleFavoriteChampion(id: string) {
    const next = favoriteChampionIds.includes(id)
      ? favoriteChampionIds.filter((item) => item !== id)
      : [id, ...favoriteChampionIds];

    setFavoriteChampionIds(next);
    await AsyncStorage.setItem(FAV_CHAMPIONS_KEY, JSON.stringify(next));
  }

  async function toggleFavoriteBuild(buildOrId: Build | string) {
    const buildId = typeof buildOrId === "string" ? buildOrId : buildOrId.id;
    const alreadyFavorite = favoriteBuildIds.includes(buildId);

    const nextIds = alreadyFavorite
      ? favoriteBuildIds.filter((item) => item !== buildId)
      : [buildId, ...favoriteBuildIds];

    setFavoriteBuildIds(nextIds);
    await AsyncStorage.setItem(FAV_BUILD_IDS_KEY, JSON.stringify(nextIds));

    if (alreadyFavorite) {
      await removeLocalFavoriteBuild(buildId);
    } else if (typeof buildOrId !== "string") {
      await upsertLocalFavoriteBuild(buildOrId);
    }
  }

  return (
    <FavoritesContext.Provider
      value={{
        favoriteChampionIds,
        favoriteBuildIds,
        isChampionFavorite,
        isBuildFavorite,
        toggleFavoriteChampion,
        toggleFavoriteBuild,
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