import { HextechIconFrame } from "@/components/HextechIconFrame";
import { HextechSkeleton } from "@/components/HextechSkeleton";
import { HextechTheme } from "@/constants/theme";
import { useAuth } from "@/context/AuthContext";
import { useFavorites } from "@/context/FavotiesContext";
import { fetchPublicBuilds, supabase } from "@/lib/supabase";
import {
  loadFavoriteBuilds,
  loadPrivateBuilds,
  upsertLocalFavoriteBuild,
} from "@/storage/localStore";
import type { Build, Item } from "@/types/models";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const { colors, radius } = HextechTheme;

type BuildTab = "community" | "private";

type ChampionLookup = {
  byId: Record<string, string>;
  byName: Record<string, string>;
};

function resolveChampionImage(
  build: Build,
  lookup: ChampionLookup,
): string | undefined {
  if (build.championId && lookup.byId[build.championId]) {
    return lookup.byId[build.championId];
  }
  const normalizedName = build.championName?.trim().toLowerCase();
  if (normalizedName && lookup.byName[normalizedName]) {
    return lookup.byName[normalizedName];
  }
  return undefined;
}

function getFallbackUserName(user: any): string {
  const meta = (user?.user_metadata ?? {}) as Record<string, any>;
  const metaName =
    meta.full_name ??
    meta.name ??
    meta.preferred_username ??
    meta.user_name ??
    meta.custom_claims?.global_name;
  if (typeof metaName === "string" && metaName.trim().length > 0) {
    return metaName.trim();
  }
  const emailPrefix = user?.email?.split("@")[0]?.trim();
  if (emailPrefix) {
    return emailPrefix;
  }
  return "Speler";
}

function BuildsSkeletonList() {
  return (
    <View style={styles.listContent}>
      {Array.from({ length: 4 }).map((_, idx) => (
        <View key={`build-skel-${idx}`} style={styles.card}>
          <View style={styles.cardHeader}>
            <HextechSkeleton width={42} height={42} radius={8} />
            <View style={styles.cardTitleWrap}>
              <HextechSkeleton width="68%" height={16} radius={6} />
              <HextechSkeleton
                width="48%"
                height={12}
                radius={6}
                style={{ marginTop: 4 }}
              />
            </View>
            <HextechSkeleton width={76} height={22} radius={6} />
          </View>

          <View style={styles.itemsStrip}>
            {Array.from({ length: 6 }).map((__, slotIdx) => (
              <HextechSkeleton
                key={`skel-slot-${idx}-${slotIdx}`}
                width={32}
                height={32}
                radius={8}
              />
            ))}
          </View>

          <View style={styles.divider} />

          <View style={styles.cardFooter}>
            <HextechSkeleton width={92} height={16} radius={6} />
            <HextechSkeleton width={18} height={18} radius={9} />
          </View>
        </View>
      ))}
    </View>
  );
}

export default function BuildsScreen() {
  const router = useRouter();
  const { user, isLoading: authLoading, requireAuth } = useAuth();
  const { isBuildFavorite, toggleFavoriteBuild } = useFavorites();

  const [activeTab, setActiveTab] = useState<BuildTab>("community");
  const [publicBuilds, setPublicBuilds] = useState<Build[]>([]);
  const [privateBuilds, setPrivateBuilds] = useState<Build[]>([]);
  const [itemsById, setItemsById] = useState<Record<string, Item>>({});
  const [championLookup, setChampionLookup] = useState<ChampionLookup>({
    byId: {},
    byName: {},
  });
  const [isLoading, setIsLoading] = useState(true);

  useFocusEffect(
    useCallback(() => {
      let isMounted = true;
      if (authLoading) return;

      async function loadBuilds() {
        try {
          setIsLoading(true);
          const userId = user?.id;
          const [loadedPublic, loadedPrivate, localFavs, itemRes, champRes] =
            await Promise.all([
              fetchPublicBuilds(),
              userId ? loadPrivateBuilds() : Promise.resolve([]),
              userId ? loadFavoriteBuilds(userId) : Promise.resolve([]),
              supabase.from("items").select("id, name, icon_url, gold_cost"),
              supabase.from("champions").select("id, name, image_url"),
            ]);

          const ownedPrivateBuilds = userId
            ? loadedPrivate.filter((b) => !b.authorId || b.authorId === userId)
            : [];

          if (userId) {
            for (const pub of loadedPublic) {
              if (localFavs.some((f) => f.id === pub.id)) {
                await upsertLocalFavoriteBuild(pub, userId);
              }
            }
          }

          const map: Record<string, Item> = {};
          for (const row of itemRes.data ?? []) {
            map[row.id] = {
              id: row.id,
              name: row.name,
              category: "",
              goldCost: Number(row.gold_cost ?? 0),
              iconUrl: row.icon_url ?? "",
            };
          }

          const byId: Record<string, string> = {};
          const byName: Record<string, string> = {};
          for (const row of champRes.data ?? []) {
            const url = row.image_url ?? "";
            if (!url) continue;
            if (row.id) byId[String(row.id)] = url;
            if (row.name) byName[String(row.name).trim().toLowerCase()] = url;
          }

          if (isMounted) {
            setPublicBuilds(loadedPublic);
            setPrivateBuilds(ownedPrivateBuilds);
            setItemsById(map);
            setChampionLookup({ byId, byName });
          }
        } catch (error) {
          console.error("Failed to load builds:", error);
        } finally {
          if (isMounted) {
            setIsLoading(false);
          }
        }
      }

      void loadBuilds();

      return () => {
        isMounted = false;
      };
    }, [user?.id, authLoading]),
  );

  const activeBuilds = activeTab === "community" ? publicBuilds : privateBuilds;
  const currentUserName = user ? getFallbackUserName(user) : "Summoner";

  return (
    <SafeAreaView style={styles.safeArea} edges={["top", "left", "right"]}>
      <Text style={styles.headerTitle}>BUILDS</Text>

      <Pressable
        style={({ pressed }) => [
          styles.createButton,
          pressed && styles.pressed,
        ]}
        onPress={() => {
          if (!requireAuth("/build/create")) return;
          router.push("/build/create");
        }}
      >
        <Ionicons name="add-circle" size={20} color={colors.textDark} />
        <Text style={styles.createButtonText}>Nieuwe Build Toevoegen</Text>
      </Pressable>

      <View style={styles.tabBar}>
        <Pressable
          style={[
            styles.tabButton,
            activeTab === "community" && styles.tabButtonActive,
          ]}
          onPress={() => setActiveTab("community")}
        >
          <Ionicons
            name="globe-outline"
            size={16}
            color={
              activeTab === "community" ? colors.textDark : colors.textSecondary
            }
          />
          <Text
            style={[
              styles.tabText,
              activeTab === "community" && styles.tabTextActive,
            ]}
          >
            Community ({publicBuilds.length})
          </Text>
        </Pressable>

        <Pressable
          style={[
            styles.tabButton,
            activeTab === "private" && styles.tabButtonActive,
          ]}
          onPress={() => setActiveTab("private")}
        >
          <Ionicons
            name="lock-closed"
            size={16}
            color={
              activeTab === "private" ? colors.textDark : colors.textSecondary
            }
          />
          <Text
            style={[
              styles.tabText,
              activeTab === "private" && styles.tabTextActive,
            ]}
          >
            Privé ({privateBuilds.length})
          </Text>
        </Pressable>
      </View>

      {isLoading ? (
        <BuildsSkeletonList />
      ) : (
        <FlatList
          data={activeBuilds}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          renderItem={({ item }) => {
            const favorite = isBuildFavorite(item.id);
            const isPublic = activeTab === "community" || item.isPublic;
            const authorLabel = isPublic
              ? item.authorName || "Summoner"
              : user
                ? item.authorName &&
                  item.authorName.trim().toLowerCase() !== "username" &&
                  item.authorName.trim().toLowerCase() !== "summoner"
                  ? item.authorName
                  : currentUserName
                : item.authorName || "Summoner";
            const slots = Array.from({ length: 6 }, (_, i) => item.itemIds[i]);
            const championImageUrl = resolveChampionImage(item, championLookup);

            return (
              <Pressable
                style={({ pressed }) => [
                  styles.card,
                  pressed && styles.cardPressed,
                ]}
                onPress={() =>
                  router.push({
                    pathname: "/(tabs)/builds/build/[id]",
                    params: { id: item.id },
                  })
                }
              >
                <View style={styles.cardHeader}>
                  <HextechIconFrame
                    uri={championImageUrl}
                    size={42}
                    accent={isPublic ? "cyan" : "gold"}
                    fallback={
                      <Ionicons
                        name={isPublic ? "flash" : "lock-closed"}
                        size={20}
                        color={isPublic ? colors.cyan : colors.gold}
                      />
                    }
                  />
                  <View style={styles.cardTitleWrap}>
                    <Text style={styles.cardTitle} numberOfLines={1}>
                      {item.title}
                    </Text>
                    <Text style={styles.cardSubtitle}>
                      {item.championName} •{" "}
                      <Text style={styles.authorText}>@{authorLabel}</Text>
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.badge,
                      isPublic ? styles.badgePublic : styles.badgePrivate,
                    ]}
                  >
                    <Text
                      style={[
                        styles.badgeText,
                        isPublic
                          ? styles.badgeTextPublic
                          : styles.badgeTextPrivate,
                      ]}
                    >
                      {isPublic ? "COMMUNITY" : "PRIVÉ"}
                    </Text>
                  </View>
                </View>

                <View style={styles.itemsStrip}>
                  {slots.map((itemId, idx) => {
                    const matchedItem = itemId ? itemsById[itemId] : undefined;
                    return (
                      <HextechIconFrame
                        key={`${item.id}-slot-${idx}`}
                        uri={matchedItem?.iconUrl}
                        size={32}
                        accent={matchedItem ? "gold" : "cyan"}
                        fallback={<View style={styles.emptySlotDot} />}
                      />
                    );
                  })}
                </View>

                <View style={styles.divider} />

                <View style={styles.cardFooter}>
                  <Pressable
                    onPress={() => {
                      if (!requireAuth("/(tabs)/builds")) return;
                      void toggleFavoriteBuild(item);
                    }}
                    style={styles.favRow}
                  >
                    <Ionicons
                      name={favorite ? "heart" : "heart-outline"}
                      size={18}
                      color={favorite ? colors.danger : colors.gold}
                    />
                    <Text style={styles.favText}>
                      {favorite ? "Favoriet" : "Bewaren"}
                    </Text>
                  </Pressable>
                  <Ionicons
                    name="chevron-forward"
                    size={18}
                    color={colors.gold}
                  />
                </View>
              </Pressable>
            );
          }}
          ListEmptyComponent={
            <Text style={styles.emptyText}>
              {activeTab === "community"
                ? "Nog geen community builds beschikbaar."
                : user
                  ? "Nog geen privé builds opgeslagen."
                  : "Log in om je privé builds te bekijken."}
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
  createButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderWidth: 1,
    borderColor: colors.cyan,
    borderRadius: radius.md,
    paddingVertical: 13,
    backgroundColor: colors.cyan,
    marginBottom: 12,
  },
  createButtonText: {
    fontSize: 15,
    fontWeight: "800",
    color: colors.textDark,
  },
  pressed: {
    opacity: 0.85,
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
    gap: 12,
    paddingBottom: 28,
  },
  card: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: 14,
    gap: 10,
  },
  cardPressed: {
    backgroundColor: colors.cardHover,
    borderColor: colors.borderGold,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  cardTitleWrap: {
    flex: 1,
    gap: 2,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: colors.text,
  },
  badge: {
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderWidth: 1,
  },
  badgePublic: {
    backgroundColor: "rgba(10, 200, 185, 0.12)",
    borderColor: colors.cyan,
  },
  badgePrivate: {
    backgroundColor: "rgba(200, 155, 60, 0.14)",
    borderColor: colors.borderGold,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.6,
  },
  badgeTextPublic: {
    color: colors.cyan,
  },
  badgeTextPrivate: {
    color: colors.gold,
  },
  cardSubtitle: {
    fontSize: 13,
    color: colors.textSecondary,
  },
  authorText: {
    color: colors.gold,
    fontWeight: "600",
  },
  itemsStrip: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 6,
    paddingVertical: 2,
  },
  emptySlotDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "rgba(160, 155, 140, 0.35)",
  },
  divider: {
    height: 1,
    backgroundColor: "rgba(200, 155, 60, 0.18)",
  },
  cardFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  favRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  favText: {
    fontSize: 13,
    fontWeight: "600",
    color: colors.gold,
  },
  emptyText: {
    textAlign: "center",
    color: colors.textSecondary,
    marginTop: 28,
  },
});
