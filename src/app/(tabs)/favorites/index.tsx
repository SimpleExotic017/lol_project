import { AuthGateCard } from "@/components/AuthGateCard";
import { HextechIconFrame } from "@/components/HextechIconFrame";
import { HextechSkeleton } from "@/components/HextechSkeleton";
import { HextechTheme } from "@/constants/theme";
import { useAuth } from "@/context/AuthContext";
import { useFavorites } from "@/context/FavotiesContext";
import { fetchChampions } from "@/lib/supabase";
import { loadFavoriteBuilds } from "@/storage/localStore";
import type { Build, Champion } from "@/types/models";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const { colors, radius } = HextechTheme;

type FavoriteTab = "champions" | "builds";

function FavoritesSkeletonList() {
  return (
    <View style={styles.listContent}>
      {Array.from({ length: 5 }).map((_, idx) => (
        <View key={`fav-skel-${idx}`} style={styles.card}>
          <HextechSkeleton width={48} height={48} radius={8} />
          <View style={styles.info}>
            <HextechSkeleton width="58%" height={15} radius={6} />
            <HextechSkeleton
              width="76%"
              height={12}
              radius={6}
              style={{ marginTop: 5 }}
            />
          </View>
          <HextechSkeleton width={20} height={20} radius={10} />
        </View>
      ))}
    </View>
  );
}

export default function FavoritesScreen() {
  const router = useRouter();
  const { user, isLoading: authLoading } = useAuth();
  const {
    favoriteChampionIds,
    favoriteBuildIds,
    toggleFavoriteChampion,
    toggleFavoriteBuild,
  } = useFavorites();

  const [activeTab, setActiveTab] = useState<FavoriteTab>("champions");
  const [champions, setChampions] = useState<Champion[]>([]);
  const [favBuilds, setFavBuilds] = useState<Build[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useFocusEffect(
    useCallback(() => {
      let isMounted = true;

      if (authLoading) {
        return;
      }

      if (!user?.id) {
        setChampions([]);
        setFavBuilds([]);
        setIsLoading(false);
        return;
      }

      const userId = user.id;

      async function loadData() {
        try {
          setIsLoading(true);
          const [champs, localFavBuilds] = await Promise.all([
            fetchChampions(),
            loadFavoriteBuilds(userId),
          ]);
          if (isMounted) {
            setChampions(champs);
            setFavBuilds(localFavBuilds);
          }
        } catch (error) {
          console.error("Failed to load favorites:", error);
        } finally {
          if (isMounted) {
            setIsLoading(false);
          }
        }
      }

      void loadData();
      return () => {
        isMounted = false;
      };
    }, [user?.id, authLoading]),
  );

  const championImageLookup = useMemo(() => {
    const byId: Record<string, string> = {};
    const byName: Record<string, string> = {};

    for (const champ of champions) {
      if (!champ.imageUrl) continue;
      if (champ.id) byId[champ.id] = champ.imageUrl;
      if (champ.name) byName[champ.name.trim().toLowerCase()] = champ.imageUrl;
    }

    return { byId, byName };
  }, [champions]);

  if (!authLoading && !user) {
    return (
      <SafeAreaView style={styles.safeArea} edges={["top", "left", "right"]}>
        <Text style={styles.headerTitle}>FAVORIETEN</Text>
        <AuthGateCard
          description="Log in om je favoriete champions en builds op te slaan en te bekijken."
          onPressLogin={() =>
            router.push({
              pathname: "/auth/login",
              params: { redirectTo: "/(tabs)/favorites" },
            })
          }
        />
      </SafeAreaView>
    );
  }

  const favChampions = champions.filter((c) =>
    favoriteChampionIds.includes(c.id),
  );
  const visibleFavBuilds = favBuilds.filter((b) =>
    favoriteBuildIds.includes(b.id),
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={["top", "left", "right"]}>
      <Text style={styles.headerTitle}>FAVORIETEN</Text>

      <View style={styles.tabBar}>
        <Pressable
          style={[
            styles.tabButton,
            activeTab === "champions" && styles.tabButtonActive,
          ]}
          onPress={() => setActiveTab("champions")}
        >
          <Ionicons
            name="shield"
            size={16}
            color={
              activeTab === "champions" ? colors.textDark : colors.textSecondary
            }
          />
          <Text
            style={[
              styles.tabText,
              activeTab === "champions" && styles.tabTextActive,
            ]}
          >
            Champions ({favChampions.length})
          </Text>
        </Pressable>

        <Pressable
          style={[
            styles.tabButton,
            activeTab === "builds" && styles.tabButtonActive,
          ]}
          onPress={() => setActiveTab("builds")}
        >
          <Ionicons
            name="construct"
            size={16}
            color={
              activeTab === "builds" ? colors.textDark : colors.textSecondary
            }
          />
          <Text
            style={[
              styles.tabText,
              activeTab === "builds" && styles.tabTextActive,
            ]}
          >
            Builds ({visibleFavBuilds.length})
          </Text>
        </Pressable>
      </View>

      {isLoading ? (
        <FavoritesSkeletonList />
      ) : activeTab === "champions" ? (
        <FlatList
          data={favChampions}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          renderItem={({ item: champ }) => (
            <Pressable
              style={({ pressed }) => [
                styles.card,
                pressed && styles.cardPressed,
              ]}
              onPress={() =>
                router.push({
                  pathname: "/champion/[id]",
                  params: { id: champ.id },
                })
              }
            >
              <HextechIconFrame
                uri={champ.imageUrl}
                size={48}
                accent="gold"
                fallback={
                  <Ionicons name="shield" size={20} color={colors.gold} />
                }
              />
              <View style={styles.info}>
                <Text style={styles.cardTitle}>{champ.name}</Text>
                <Text style={styles.cardSub}>
                  {champ.title} • <Text style={styles.role}>{champ.role}</Text>
                </Text>
              </View>
              <Pressable
                onPress={() => void toggleFavoriteChampion(champ.id)}
                hitSlop={8}
              >
                <Ionicons name="heart" size={20} color={colors.danger} />
              </Pressable>
            </Pressable>
          )}
          ListEmptyComponent={
            <Text style={styles.emptyText}>
              Nog geen favoriete champions opgeslagen.
            </Text>
          }
        />
      ) : (
        <FlatList
          data={visibleFavBuilds}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          renderItem={({ item: build }) => {
            const championImageUrl =
              (build.championId &&
                championImageLookup.byId[build.championId]) ||
              (build.championName &&
                championImageLookup.byName[
                  build.championName.trim().toLowerCase()
                ]) ||
              undefined;

            return (
              <Pressable
                style={({ pressed }) => [
                  styles.card,
                  pressed && styles.cardPressed,
                ]}
                onPress={() =>
                  router.push({
                    pathname: "/(tabs)/builds/build/[id]",
                    params: { id: build.id },
                  })
                }
              >
                <HextechIconFrame
                  uri={championImageUrl}
                  size={48}
                  accent="cyan"
                  fallback={
                    <Ionicons name="flash" size={20} color={colors.cyan} />
                  }
                />
                <View style={styles.info}>
                  <Text style={styles.cardTitle}>{build.title}</Text>
                  <Text style={styles.cardSub}>
                    {build.championName} •{" "}
                    <Text style={styles.itemCount}>
                      {build.itemIds.length}/6 items
                    </Text>
                  </Text>
                </View>
                <Pressable
                  onPress={async () => {
                    await toggleFavoriteBuild(build);
                    setFavBuilds((prev) =>
                      prev.filter((b) => b.id !== build.id),
                    );
                  }}
                  hitSlop={8}
                >
                  <Ionicons name="heart" size={20} color={colors.danger} />
                </Pressable>
              </Pressable>
            );
          }}
          ListEmptyComponent={
            <Text style={styles.emptyText}>
              Nog geen favoriete builds opgeslagen.
            </Text>
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.bg,
    paddingHorizontal: 16,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: "800",
    letterSpacing: 1.5,
    textAlign: "center",
    color: colors.gold,
    marginVertical: 14,
  },
  tabBar: {
    flexDirection: "row",
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.borderGold,
    borderRadius: radius.md,
    padding: 4,
    gap: 6,
    marginBottom: 14,
  },
  tabButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 10,
    borderRadius: radius.sm,
  },
  tabButtonActive: {
    backgroundColor: colors.cyan,
  },
  tabText: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.textSecondary,
  },
  tabTextActive: {
    color: colors.textDark,
    fontWeight: "800",
  },
  listContent: {
    gap: 10,
    paddingBottom: 28,
  },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: 12,
  },
  cardPressed: {
    backgroundColor: colors.cardHover,
    borderColor: colors.borderGold,
  },
  info: {
    flex: 1,
    gap: 2,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: colors.text,
  },
  cardSub: {
    fontSize: 12,
    color: colors.textSecondary,
  },
  role: {
    color: colors.cyan,
    fontWeight: "600",
  },
  itemCount: {
    color: colors.gold,
    fontWeight: "600",
  },
  emptyText: {
    textAlign: "center",
    color: colors.textSecondary,
    fontSize: 13,
    marginTop: 28,
  },
});
