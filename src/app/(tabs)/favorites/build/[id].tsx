import { HextechIconFrame } from "@/components/HextechIconFrame";
import { HextechSkeleton } from "@/components/HextechSkeleton";
import { HextechTheme } from "@/constants/theme";
import { useAuth } from "@/context/AuthContext";
import { useFavorites } from "@/context/FavotiesContext";
import { deletePublicBuild, fetchBuildById, supabase } from "@/lib/supabase";
import {
  findLocalBuildById,
  loadPrivateBuilds,
  savePrivateBuilds,
} from "@/storage/localStore";
import type { Build, Item, Rune } from "@/types/models";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import {
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";

const { colors, radius } = HextechTheme;

function BuildDetailSkeleton() {
  return (
    <ScrollView contentContainerStyle={styles.content} scrollEnabled={false}>
      <View style={styles.headerCard}>
        <View style={styles.headerTopRow}>
          <HextechSkeleton width={56} height={56} radius={10} />
          <View style={{ flex: 1, gap: 6 }}>
            <View style={styles.headerRow}>
              <HextechSkeleton width="62%" height={22} radius={6} />
              <HextechSkeleton width={76} height={22} radius={6} />
            </View>
            <HextechSkeleton width="36%" height={14} radius={6} />
            <HextechSkeleton width="46%" height={12} radius={6} />
          </View>
        </View>
      </View>

      <View style={styles.sectionCard}>
        <HextechSkeleton width="32%" height={14} radius={6} />
        <View style={styles.runeRow}>
          <HextechSkeleton width={46} height={46} radius={23} />
          <View style={{ flex: 1, gap: 6 }}>
            <HextechSkeleton width="55%" height={14} radius={6} />
            <HextechSkeleton width="35%" height={12} radius={6} />
          </View>
        </View>
      </View>

      <View style={styles.sectionCard}>
        <View style={styles.sectionHeaderRow}>
          <HextechSkeleton width="34%" height={14} radius={6} />
          <HextechSkeleton width="26%" height={14} radius={6} />
        </View>
        {Array.from({ length: 4 }).map((_, idx) => (
          <View key={`item-skel-${idx}`} style={styles.itemRow}>
            <HextechSkeleton width={44} height={44} radius={8} />
            <View style={{ flex: 1, gap: 5 }}>
              <HextechSkeleton width="62%" height={14} radius={6} />
              <HextechSkeleton width="42%" height={12} radius={6} />
            </View>
          </View>
        ))}
      </View>

      <View style={styles.sectionCard}>
        <HextechSkeleton width="42%" height={14} radius={6} />
        <View style={styles.spellsRow}>
          <HextechSkeleton width={96} height={34} radius={8} />
          <HextechSkeleton width={96} height={34} radius={8} />
        </View>
      </View>
    </ScrollView>
  );
}

export default function BuildDetailScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user, requireAuth } = useAuth();
  const { isBuildFavorite, toggleFavoriteBuild } = useFavorites();

  const [build, setBuild] = useState<Build | null>(null);
  const [championImageUrl, setChampionImageUrl] = useState<string | undefined>(
    undefined,
  );
  const [items, setItems] = useState<Item[]>([]);
  const [rune, setRune] = useState<Rune | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    let isMounted = true;

    async function loadChampionImage(targetBuild: Build) {
      if (targetBuild.championId) {
        const { data: byId } = await supabase
          .from("champions")
          .select("image_url")
          .eq("id", targetBuild.championId)
          .maybeSingle();

        if (byId?.image_url) {
          return String(byId.image_url);
        }
      }

      const cleanName = targetBuild.championName?.trim();
      if (cleanName) {
        const { data: byName } = await supabase
          .from("champions")
          .select("image_url")
          .ilike("name", cleanName)
          .maybeSingle();

        if (byName?.image_url) {
          return String(byName.image_url);
        }
      }

      return undefined;
    }

    async function loadBuildDetail() {
      if (!id) return;
      try {
        setIsLoading(true);
        setChampionImageUrl(undefined);

        let resolvedBuild = await findLocalBuildById(id, user?.id);

        if (!resolvedBuild) {
          resolvedBuild = await fetchBuildById(id);
        }

        if (!isMounted || !resolvedBuild) {
          setBuild(null);
          return;
        }

        setBuild(resolvedBuild);

        void loadChampionImage(resolvedBuild).then((url) => {
          if (isMounted && url) {
            setChampionImageUrl(url);
          }
        });

        if (resolvedBuild.itemIds.length > 0) {
          const { data: itemRows } = await supabase
            .from("items")
            .select("*")
            .in("id", resolvedBuild.itemIds);

          if (isMounted && itemRows) {
            setItems(
              itemRows.map((row: any) => ({
                id: row.id,
                name: row.name,
                category: row.category ?? "",
                goldCost: Number(row.gold_cost ?? row.goldCost ?? 0),
                iconUrl: row.icon_url ?? row.iconUrl ?? "",
                statsSummary: row.stats_summary ?? row.statsSummary ?? "",
              })),
            );
          }
        }

        if (resolvedBuild.runeId) {
          const { data: runeRow } = await supabase
            .from("runes")
            .select("*")
            .eq("id", resolvedBuild.runeId)
            .maybeSingle();

          if (isMounted && runeRow) {
            setRune({
              id: runeRow.id,
              name: runeRow.name,
              path: runeRow.path,
              iconUrl: runeRow.icon_url ?? runeRow.iconUrl ?? "",
            });
          }
        }
      } catch (error) {
        console.error("Failed to load build detail:", error);
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    }

    void loadBuildDetail();
    return () => {
      isMounted = false;
    };
  }, [id, user?.id]);

  const totalGoldCost = useMemo(() => {
    return items.reduce((sum, item) => sum + (item.goldCost || 0), 0);
  }, [items]);

  async function executeRemoveFromCommunity() {
    if (!build) return;
    try {
      setIsDeleting(true);
      await deletePublicBuild(build.id);
      router.replace("/(tabs)/builds");
    } catch (error: any) {
      console.error("Failed to delete public build:", error);
      const message =
        error?.message || "Kon de build niet van de community verwijderen.";
      if (Platform.OS === "web") {
        window.alert(message);
      } else {
        Alert.alert("Fout bij verwijderen", message);
      }
    } finally {
      setIsDeleting(false);
    }
  }

  async function executeDeletePrivate() {
    if (!build) return;
    const privates = await loadPrivateBuilds();
    await savePrivateBuilds(privates.filter((b) => b.id !== build.id));
    router.replace("/(tabs)/builds");
  }

  function handleDeletePress() {
    if (!build) return;

    if (build.isPublic) {
      if (Platform.OS === "web") {
        void executeRemoveFromCommunity();
        return;
      }
      Alert.alert(
        "Van community verwijderen?",
        "De build verdwijnt uit de publieke community-lijst. Gebruikers die hem hebben gefavoriet houden hun lokale kopie.",
        [
          { text: "Annuleren", style: "cancel" },
          {
            text: "Verwijderen",
            style: "destructive",
            onPress: () => void executeRemoveFromCommunity(),
          },
        ],
      );
    } else {
      if (Platform.OS === "web") {
        void executeDeletePrivate();
        return;
      }
      Alert.alert(
        "Privé build verwijderen?",
        "Weet je zeker dat je deze privé build wilt verwijderen?",
        [
          { text: "Annuleren", style: "cancel" },
          {
            text: "Verwijderen",
            style: "destructive",
            onPress: () => void executeDeletePrivate(),
          },
        ],
      );
    }
  }

  if (isLoading) {
    return (
      <SafeAreaView style={styles.safeArea} edges={["top", "left", "right"]}>
        <View style={styles.topBar}>
          <Pressable onPress={() => router.back()} style={styles.backBtn}>
            <Ionicons name="arrow-back" size={20} color={colors.gold} />
            <Text style={styles.backText}>Terug</Text>
          </Pressable>
        </View>
        <BuildDetailSkeleton />
      </SafeAreaView>
    );
  }

  if (!build) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.topBar}>
          <Pressable onPress={() => router.back()} style={styles.backBtn}>
            <Ionicons name="arrow-back" size={20} color={colors.gold} />
            <Text style={styles.backText}>Terug</Text>
          </Pressable>
        </View>
        <View style={styles.center}>
          <Text style={styles.emptyText}>Build niet gevonden.</Text>
        </View>
      </SafeAreaView>
    );
  }

  const favorite = isBuildFavorite(build.id);
  const isOwner = Boolean(
    user?.id && (!build.authorId || build.authorId === user.id),
  );
  const canDeletePublic = Boolean(
    build.isPublic && user?.id && build.authorId === user.id,
  );
  const canDeletePrivate = Boolean(!build.isPublic && isOwner);
  const authorLabel = build.authorName;

  return (
    <SafeAreaView style={styles.safeArea} edges={["top", "left", "right"]}>
      <View style={styles.topBar}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={20} color={colors.gold} />
          <Text style={styles.backText}>Terug</Text>
        </Pressable>

        <Pressable
          onPress={() => {
            if (!requireAuth(`/(tabs)/builds/build/${build.id}`)) return;
            void toggleFavoriteBuild(build);
          }}
          style={styles.favBtn}
        >
          <Ionicons
            name={favorite ? "heart" : "heart-outline"}
            size={20}
            color={favorite ? colors.danger : colors.gold}
          />
          <Text style={styles.favBtnText}>
            {favorite ? "Lokaal opgeslagen" : "Favoriet"}
          </Text>
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom, 20) + 20 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.headerCard}>
          <View style={styles.headerTopRow}>
            <HextechIconFrame
              uri={championImageUrl}
              size={56}
              accent={build.isPublic ? "cyan" : "gold"}
              fallback={
                <Ionicons
                  name={build.isPublic ? "flash" : "shield"}
                  size={24}
                  color={build.isPublic ? colors.cyan : colors.gold}
                />
              }
            />
            <View style={styles.headerMeta}>
              <View style={styles.headerRow}>
                <Text style={styles.title}>{build.title}</Text>
                <View
                  style={[
                    styles.badge,
                    build.isPublic ? styles.badgePublic : styles.badgePrivate,
                  ]}
                >
                  <Text
                    style={[
                      styles.badgeText,
                      build.isPublic
                        ? styles.badgeTextPublic
                        : styles.badgeTextPrivate,
                    ]}
                  >
                    {build.isPublic ? "COMMUNITY" : "PRIVÉ"}
                  </Text>
                </View>
              </View>
              <Text style={styles.subtitle}>{build.championName}</Text>
              <Text style={styles.authorMeta}>Gemaakt door @{authorLabel}</Text>
            </View>
          </View>
        </View>

        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>Hoofd-Rune</Text>
          {rune ? (
            <View style={styles.runeRow}>
              <HextechIconFrame
                uri={rune.iconUrl}
                size={46}
                accent="cyan"
                rounded
                fallback={
                  <Ionicons name="sparkles" size={20} color={colors.cyan} />
                }
              />
              <View>
                <Text style={styles.itemName}>{rune.name}</Text>
                <Text style={styles.itemSub}>{rune.path}</Text>
              </View>
            </View>
          ) : (
            <Text style={styles.emptyText}>
              {build.runeId || "Geen rune geselecteerd"}
            </Text>
          )}
        </View>

        <View style={styles.sectionCard}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>
              Items ({build.itemIds.length}/6)
            </Text>
            {totalGoldCost > 0 ? (
              <Text style={styles.totalGoldText}>Totaal: {totalGoldCost}g</Text>
            ) : null}
          </View>

          {items.length === 0 ? (
            <Text style={styles.emptyText}>Geen items gekoppeld.</Text>
          ) : (
            <View style={styles.itemsList}>
              {items.map((item) => (
                <View key={item.id} style={styles.itemRow}>
                  <HextechIconFrame
                    uri={item.iconUrl}
                    size={44}
                    accent="gold"
                    fallback={
                      <Ionicons name="cube" size={18} color={colors.gold} />
                    }
                  />
                  <View style={styles.itemInfo}>
                    <Text style={styles.itemName}>{item.name}</Text>
                    <Text style={styles.itemSub} numberOfLines={1}>
                      <Text style={styles.itemGold}>
                        {item.goldCost > 0 ? `${item.goldCost}g` : "— g"}
                      </Text>
                      {item.statsSummary ? ` • ${item.statsSummary}` : ""}
                    </Text>
                  </View>
                </View>
              ))}
            </View>
          )}
        </View>

        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>Summoner Spells</Text>
          <View style={styles.spellsRow}>
            {build.spells.map((spell, idx) => (
              <View key={`${spell}-${idx}`} style={styles.spellChip}>
                <Ionicons name="flame" size={15} color={colors.cyan} />
                <Text style={styles.spellText}>{spell}</Text>
              </View>
            ))}
          </View>
        </View>

        {canDeletePublic || canDeletePrivate ? (
          <Pressable
            style={[styles.deleteBtn, isDeleting && styles.disabled]}
            onPress={handleDeletePress}
            disabled={isDeleting}
          >
            <Ionicons name="trash-outline" size={18} color={colors.text} />
            <Text style={styles.deleteBtnText}>
              {isDeleting
                ? "Verwijderen..."
                : canDeletePublic
                  ? "Verwijder van Community"
                  : "Verwijder Privé Build"}
            </Text>
          </Pressable>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.bg,
    paddingHorizontal: 16,
  },
  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 12,
  },
  backBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  backText: {
    color: colors.gold,
    fontWeight: "700",
    fontSize: 15,
  },
  favBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.borderGold,
    borderRadius: radius.sm,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  favBtnText: {
    color: colors.gold,
    fontSize: 12,
    fontWeight: "700",
  },
  content: {
    gap: 12,
  },
  headerCard: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.borderGold,
    borderRadius: radius.md,
    padding: 16,
  },
  headerTopRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  headerMeta: {
    flex: 1,
    gap: 4,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  title: {
    fontSize: 20,
    fontWeight: "800",
    color: colors.text,
    flex: 1,
  },
  subtitle: {
    fontSize: 14,
    fontWeight: "600",
    color: colors.cyan,
  },
  authorMeta: {
    fontSize: 12,
    color: colors.textSecondary,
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
  },
  badgeTextPublic: {
    color: colors.cyan,
  },
  badgeTextPrivate: {
    color: colors.gold,
  },
  sectionCard: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: 14,
    gap: 10,
  },
  sectionHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: "800",
    color: colors.gold,
    letterSpacing: 0.6,
  },
  totalGoldText: {
    fontSize: 13,
    fontWeight: "800",
    color: colors.cyan,
  },
  runeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  itemsList: {
    gap: 10,
  },
  itemRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  itemInfo: {
    flex: 1,
  },
  itemName: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.text,
  },
  itemSub: {
    fontSize: 12,
    color: colors.textSecondary,
  },
  itemGold: {
    color: colors.gold,
    fontWeight: "700",
  },
  spellsRow: {
    flexDirection: "row",
    gap: 10,
  },
  spellChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: colors.bgElevated,
    borderWidth: 1,
    borderColor: colors.borderGold,
    borderRadius: radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  spellText: {
    color: colors.text,
    fontWeight: "700",
    fontSize: 13,
  },
  deleteBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: "rgba(232, 64, 87, 0.18)",
    borderWidth: 1,
    borderColor: colors.danger,
    borderRadius: radius.md,
    paddingVertical: 13,
    marginTop: 4,
  },
  deleteBtnText: {
    color: colors.text,
    fontWeight: "800",
    fontSize: 14,
  },
  disabled: {
    opacity: 0.6,
  },
  emptyText: {
    color: colors.textSecondary,
    fontSize: 13,
  },
});
