import { BuildDetailView } from "@/components/BuildDetailView";
import { useFavorites } from "@/context/FavotiesContext";
import { fetchPublicBuilds } from "@/lib/supabase";
import { loadPrivateBuilds } from "@/storage/localStore";
import type { Build, Item, Rune } from "@/types/models";
import { useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";

export default function FavoriteBuildDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { favoriteChampionIds } = useFavorites();

  const [build, setBuild] = useState<Build | null>(null);
  const [buildsCount, setBuildsCount] = useState(0);
  const [itemsById] = useState<Record<string, Item>>({});
  const [rune] = useState<Rune | undefined>(undefined);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;

    async function loadBuild() {
      try {
        setIsLoading(true);
        const [publicBuilds, privateBuilds] = await Promise.all([
          fetchPublicBuilds(),
          loadPrivateBuilds(),
        ]);
        const allBuilds = [...privateBuilds, ...publicBuilds];

        if (!isMounted) {
          return;
        }

        setBuildsCount(allBuilds.length);
        setBuild(allBuilds.find((b) => b.id === id) ?? null);
      } catch (error) {
        console.error("Failed to load build detail:", error);
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    }

    loadBuild();

    return () => {
      isMounted = false;
    };
  }, [id]);

  if (isLoading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#111827" />
      </View>
    );
  }

  if (!build) {
    return (
      <View style={styles.center}>
        <Text style={styles.emptyText}>Build niet gevonden.</Text>
      </View>
    );
  }

  return (
    <BuildDetailView
      build={build}
      itemsById={itemsById}
      rune={rune}
      favoriteChampionsCount={favoriteChampionIds.length}
      buildsCount={buildsCount}
    />
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#ffffff",
  },
  emptyText: {
    color: "#6b7280",
  },
});
