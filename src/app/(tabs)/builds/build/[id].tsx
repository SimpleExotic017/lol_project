import { HextechIconFrame } from "@/components/HextechIconFrame";
import { HextechSkeleton } from "@/components/HextechSkeleton";
import { HextechTheme } from "@/constants/theme";
import { useAuth } from "@/context/AuthContext";
import { useFavorites } from "@/context/FavotiesContext";
import {
  createPublicBuild,
  deletePublicBuild,
  fetchBuildById,
  fetchProfile,
  supabase,
} from "@/lib/supabase";
import {
  findLocalBuildById,
  loadPrivateBuilds,
  removePrivateBuild,
  savePrivateBuilds,
  updateLocalFavoriteBuildIfPresent,
  upsertPrivateBuild,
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

function isPlaceholderName(value?: string | null): boolean {
  const clean = value?.trim().toLowerCase();
  return !clean || clean === "username" || clean === "summoner";
}

function getMetadataUserName(user: any): string {
  const meta = (user?.user_metadata ?? {}) as Record<string, any>;
  const raw =
    meta.full_name ??
    meta.name ??
    meta.preferred_username ??
    meta.user_name ??
    meta.custom_claims?.global_name;
  if (typeof raw === "string" && !isPlaceholderName(raw)) {
    return raw.trim();
  }
  const emailPrefix = user?.email?.split("@")[0]?.trim();
  if (emailPrefix && !isPlaceholderName(emailPrefix)) {
    return emailPrefix;
  }
  return "Speler";
}

async function resolveCurrentUserAuthorName(user: any): Promise<string> {
  if (!user?.id) return "Speler";
  try {
    const remoteProfile = await fetchProfile(user.id);
    if (
      remoteProfile?.summonerName &&
      !isPlaceholderName(remoteProfile.summonerName)
    ) {
      return remoteProfile.summonerName.trim();
    }
  } catch {
    // Fallback naar metadata/e-mail
  }
  return getMetadataUserName(user);
}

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

function showMessage(title: string, message: string) {
  if (Platform.OS === "web") {
    window.alert(`${title}: ${message}`);
  } else {
    Alert.alert(title, message);
  }
}

export default function BuildDetailScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user, requireAuth } = useAuth();
  const { isBuildFavorite, toggleFavoriteBuild, replaceFavoriteBuildId } =
    useFavorites();

  const [build, setBuild] = useState<Build | null>(null);
  const [championImageUrl, setChampionImageUrl] = useState<string | undefined>(
    undefined,
  );
  const [items, setItems] = useState<Item[]>([]);
  const [rune, setRune] = useState<Rune | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isTogglingPublic, setIsTogglingPublic] = useState(false);

  useEffect(() => {
    let isMounted = true;

    async function syncAuthorNameInBackground(loadedBuild: Build) {
      if (!loadedBuild.isPublic) {
        if (!user?.id) return;
        const resolvedName = await resolveCurrentUserAuthorName(user);
        if (!isMounted || isPlaceholderName(resolvedName)) return;
        if (loadedBuild.authorName?.trim() === resolvedName) return;

        const updatedPrivate: Build = {
          ...loadedBuild,
          authorId: loadedBuild.authorId ?? user.id,
          authorName: resolvedName,
        };

        setBuild((prev) =>
          prev && prev.id === updatedPrivate.id ? updatedPrivate : prev,
        );
        await upsertPrivateBuild(updatedPrivate).catch(() => {});
        await updateLocalFavoriteBuildIfPresent(updatedPrivate, user.id).catch(
          () => {},
        );
        return;
      }

      const authorId = loadedBuild.authorId;
      if (!authorId || authorId === "demo-user") {
        return;
      }

      try {
        const remoteProfile = await fetchProfile(authorId);
        const remoteName = remoteProfile?.summonerName?.trim();
        if (isPlaceholderName(remoteName)) {
          return;
        }

        const currentName = loadedBuild.authorName?.trim();
        if (currentName === remoteName) {
          return;
        }

        const updatedBuild: Build = {
          ...loadedBuild,
          authorName: remoteName!,
        };

        if (isMounted) {
          setBuild((prev) =>
            prev && prev.id === updatedBuild.id ? updatedBuild : prev,
          );
        }

        await updateLocalFavoriteBuildIfPresent(updatedBuild, user?.id);
      } catch {
        // Offline of RLS-blokkade: lokale build blijft gewoon staan
      }
    }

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
          resolvedBuild = await fetchBuildById(id).catch(() => null);
        }

        if (!isMounted || !resolvedBuild) {
          setBuild(null);
          return;
        }

        if (
          !resolvedBuild.isPublic &&
          resolvedBuild.authorId &&
          user?.id &&
          resolvedBuild.authorId !== user.id
        ) {
          setBuild(null);
          return;
        }

        setBuild(resolvedBuild);
        void syncAuthorNameInBackground(resolvedBuild);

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
  }, [id, user]);

  const totalGoldCost = useMemo(() => {
    return items.reduce((sum, item) => sum + (item.goldCost || 0), 0);
  }, [items]);

  async function executeTogglePublic() {
    if (!build) return;
    if (!requireAuth(`/(tabs)/builds/build/${build.id}`)) return;
    if (!user?.id) return;

    const previousId = build.id;

    try {
      setIsTogglingPublic(true);
      const authorName = await resolveCurrentUserAuthorName(user);

      if (build.isPublic) {
        await deletePublicBuild(build.id);

        const privateBuild: Build = {
          ...build,
          isPublic: false,
          authorId: user.id,
          authorName,
        };

        await upsertPrivateBuild(privateBuild);
        await updateLocalFavoriteBuildIfPresent(privateBuild, user.id);
        setBuild(privateBuild);
        showMessage(
          "Privé gemaakt",
          "De build is verwijderd van de community en staat nu privé.",
        );
      } else {
        const created = await createPublicBuild({
          title: build.title,
          championId: build.championId,
          championName: build.championName,
          isPublic: true,
          itemIds: build.itemIds,
          runeId: build.runeId,
          spells: build.spells,
          authorId: user.id,
          authorName,
        });

        await removePrivateBuild(previousId);
        await replaceFavoriteBuildId(previousId, created);
        setBuild(created);

        if (created.id !== previousId) {
          router.replace({
            pathname: "/(tabs)/builds/build/[id]",
            params: { id: created.id },
          });
        }

        showMessage(
          "Gepubliceerd",
          "De build is nu zichtbaar voor de community.",
        );
      }
    } catch (error: any) {
      console.error("Failed to toggle build visibility:", error);
      showMessage(
        "Fout bij wijzigen",
        error?.message ||
          "Kon de zichtbaarheid van de build niet aanpassen (controleer je verbinding en RLS-policies).",
      );
    } finally {
      setIsTogglingPublic(false);
    }
  }

  async function executeRemoveFromCommunity() {
    if (!build) return;
    try {
      setIsDeleting(true);
      await deletePublicBuild(build.id);
      router.replace("/(tabs)/builds");
    } catch (error: any) {
      console.error("Failed to delete public build:", error);
      showMessage(
        "Fout bij verwijderen",
        error?.message || "Kon de build niet van de community verwijderen.",
      );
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
  const canTogglePublic = isOwner;
  const canDeletePublic = Boolean(build.isPublic && isOwner);
  const canDeletePrivate = Boolean(!build.isPublic && isOwner);
  const authorLabel = !build.isPublic
    ? !isPlaceholderName(build.authorName)
      ? build.authorName!
      : user
        ? getMetadataUserName(user)
        : "Speler"
    : build.authorName || "Summoner";
  const busy = isDeleting || isTogglingPublic;
  const hasOwnerActions =
    canTogglePublic || canDeletePublic || canDeletePrivate;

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

        {hasOwnerActions ? (
          <View style={styles.ownerActions}>
            {canTogglePublic ? (
              <Pressable
                style={[
                  styles.togglePublicBtn,
                  build.isPublic
                    ? styles.toggleToPrivateBtn
                    : styles.toggleToPublicBtn,
                  busy && styles.disabled,
                ]}
                onPress={() => void executeTogglePublic()}
                disabled={busy}
              >
                <Ionicons
                  name={
                    build.isPublic ? "lock-closed-outline" : "globe-outline"
                  }
                  size={18}
                  color={build.isPublic ? colors.gold : colors.textDark}
                />
                <Text
                  style={[
                    styles.togglePublicText,
                    build.isPublic
                      ? styles.toggleToPrivateText
                      : styles.toggleToPublicText,
                  ]}
                >
                  {isTogglingPublic
                    ? "Bezig met bijwerken..."
                    : build.isPublic
                      ? "Maak Privé (verwijder van Community)"
                      : "Publiceer naar Community"}
                </Text>
              </Pressable>
            ) : null}

            {canDeletePublic || canDeletePrivate ? (
              <Pressable
                style={[styles.deleteBtn, busy && styles.disabled]}
                onPress={handleDeletePress}
                disabled={busy}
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
          </View>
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
  ownerActions: {
    gap: 10,
    marginTop: 4,
  },
  togglePublicBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: radius.md,
    paddingVertical: 13,
    borderWidth: 1,
  },
  toggleToPublicBtn: {
    backgroundColor: colors.cyan,
    borderColor: colors.cyan,
  },
  toggleToPrivateBtn: {
    backgroundColor: colors.bgElevated,
    borderColor: colors.borderGold,
  },
  togglePublicText: {
    fontSize: 14,
    fontWeight: "800",
  },
  toggleToPublicText: {
    color: colors.textDark,
  },
  toggleToPrivateText: {
    color: colors.gold,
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
