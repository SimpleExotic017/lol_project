import { HextechIconFrame } from "@/components/HextechIconFrame";
import { HextechSkeleton } from "@/components/HextechSkeleton";
import { HextechTheme } from "@/constants/theme";
import { useAuth } from "@/context/AuthContext";
import { useBuildDraft } from "@/context/BuildDraftContext";
import { useFavorites } from "@/context/FavotiesContext";
import { fetchPublicBuilds, supabase } from "@/lib/supabase";
import { loadPrivateBuilds } from "@/storage/localStore";
import type { Build, Champion } from "@/types/models";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";

const { colors, radius } = HextechTheme;

function ChampionDetailSkeleton() {
  return (
    <ScrollView contentContainerStyle={styles.content} scrollEnabled={false}>
      <View style={styles.heroCard}>
        <HextechSkeleton width={84} height={84} radius={8} />
        <View style={styles.heroInfo}>
          <HextechSkeleton width="65%" height={22} radius={6} />
          <HextechSkeleton width="48%" height={13} radius={6} />
          <HextechSkeleton width={76} height={22} radius={6} />
        </View>
      </View>

      <HextechSkeleton width="100%" height={48} radius={radius.md} />

      <View style={styles.sectionCard}>
        <HextechSkeleton width="30%" height={14} radius={6} />
        <HextechSkeleton width="100%" height={13} radius={6} />
        <HextechSkeleton width="90%" height={13} radius={6} />
        <HextechSkeleton width="72%" height={13} radius={6} />
      </View>

      <View style={styles.sectionCard}>
        <HextechSkeleton width="48%" height={14} radius={6} />
        {Array.from({ length: 2 }).map((_, idx) => (
          <View key={`champ-build-skel-${idx}`} style={styles.buildRow}>
            <View style={styles.buildInfo}>
              <HextechSkeleton width="58%" height={14} radius={6} />
              <HextechSkeleton width="38%" height={12} radius={6} />
            </View>
            <HextechSkeleton width={18} height={18} radius={9} />
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

export default function ChampionDetailScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { requireAuth } = useAuth();
  const { isChampionFavorite, toggleFavoriteChampion } = useFavorites();
  const { resetDraft, setChampion } = useBuildDraft();

  const [champion, setChampionData] = useState<Champion | null>(null);
  const [lore, setLore] = useState<string>("");
  const [championBuilds, setChampionBuilds] = useState<Build[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;

    async function loadChampion() {
      if (!id) return;
      try {
        setIsLoading(true);
        const { data, error } = await supabase
          .from("champions")
          .select("*")
          .eq("id", id)
          .maybeSingle();

        if (error) throw error;

        if (isMounted && data) {
          setChampionData({
            id: String(data.id),
            name: data.name ?? "",
            title: data.title ?? "",
            role: data.role ?? "",
            imageUrl: data.image_url ?? data.imageUrl ?? "",
          });
          setLore(data.lore ?? data.description ?? "");
        }
      } catch (error) {
        console.error("Failed to fetch champion detail:", error);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    }

    loadChampion();
    return () => {
      isMounted = false;
    };
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      let isMounted = true;
      if (!id) return;

      Promise.all([fetchPublicBuilds(), loadPrivateBuilds()])
        .then(([pub, priv]) => {
          if (!isMounted) return;
          const matching = [...priv, ...pub].filter(
            (b) => String(b.championId) === String(id),
          );
          setChampionBuilds(matching);
        })
        .catch(() => {});

      return () => {
        isMounted = false;
      };
    }, [id]),
  );

  function handleCreateBuildForChampion() {
    if (!champion) return;
    if (!requireAuth("/build/create")) return;
    resetDraft();
    setChampion(champion.id, champion.name);
    router.push({
      pathname: "/build/create",
      params: {
        championId: champion.id,
        championName: champion.name,
      },
    });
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
        <ChampionDetailSkeleton />
      </SafeAreaView>
    );
  }

  if (!champion) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.topBar}>
          <Pressable onPress={() => router.back()} style={styles.backBtn}>
            <Ionicons name="arrow-back" size={20} color={colors.gold} />
            <Text style={styles.backText}>Terug</Text>
          </Pressable>
        </View>
        <View style={styles.center}>
          <Text style={styles.emptyText}>Champion niet gevonden.</Text>
        </View>
      </SafeAreaView>
    );
  }

  const favorite = isChampionFavorite(champion.id);

  return (
    <SafeAreaView style={styles.safeArea} edges={["top", "left", "right"]}>
      <View style={styles.topBar}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={20} color={colors.gold} />
          <Text style={styles.backText}>Terug</Text>
        </Pressable>

        <Pressable
          onPress={() => {
            if (!requireAuth(`/champion/${champion.id}`)) return;
            void toggleFavoriteChampion(champion.id);
          }}
          style={styles.favBtn}
        >
          <Ionicons
            name={favorite ? "heart" : "heart-outline"}
            size={20}
            color={favorite ? colors.danger : colors.gold}
          />
          <Text style={styles.favBtnText}>
            {favorite ? "Favoriet" : "Bewaren"}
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
        <View style={styles.heroCard}>
          <HextechIconFrame
            uri={champion.imageUrl}
            size={84}
            accent="gold"
            fallback={<Ionicons name="shield" size={38} color={colors.gold} />}
          />
          <View style={styles.heroInfo}>
            <Text style={styles.champName}>{champion.name}</Text>
            <Text style={styles.champTitle}>{champion.title}</Text>
            <View style={styles.roleBadge}>
              <Text style={styles.roleBadgeText}>{champion.role}</Text>
            </View>
          </View>
        </View>

        <Pressable
          style={({ pressed }) => [
            styles.createBuildBtn,
            pressed && styles.pressed,
          ]}
          onPress={handleCreateBuildForChampion}
        >
          <Ionicons name="add-circle" size={20} color={colors.textDark} />
          <Text style={styles.createBuildBtnText}>
            Build maken voor {champion.name}
          </Text>
        </Pressable>

        {lore ? (
          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>Overzicht</Text>
            <Text style={styles.loreText}>{lore}</Text>
          </View>
        ) : null}

        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>
            Builds voor {champion.name} ({championBuilds.length})
          </Text>
          {championBuilds.length === 0 ? (
            <Text style={styles.emptyText}>
              Nog geen builds voor deze champion. Maak er hierboven een aan!
            </Text>
          ) : (
            championBuilds.map((b) => (
              <Pressable
                key={b.id}
                style={styles.buildRow}
                onPress={() =>
                  router.push({
                    pathname: "/(tabs)/builds/build/[id]",
                    params: { id: b.id },
                  })
                }
              >
                <View style={styles.buildInfo}>
                  <Text style={styles.buildTitle}>{b.title}</Text>
                  <Text style={styles.buildSub}>
                    {b.isPublic ? "Community" : "Privé"} • {b.itemIds.length}/6
                    items
                  </Text>
                </View>
                <Ionicons
                  name="chevron-forward"
                  size={18}
                  color={colors.gold}
                />
              </Pressable>
            ))
          )}
        </View>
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
  heroCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.borderGold,
    borderRadius: radius.md,
    padding: 16,
  },
  heroInfo: {
    flex: 1,
    gap: 4,
  },
  champName: {
    fontSize: 22,
    fontWeight: "800",
    color: colors.text,
  },
  champTitle: {
    fontSize: 13,
    color: colors.textSecondary,
  },
  roleBadge: {
    alignSelf: "flex-start",
    marginTop: 4,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 6,
    backgroundColor: "rgba(10, 200, 185, 0.14)",
    borderWidth: 1,
    borderColor: colors.cyan,
  },
  roleBadgeText: {
    fontSize: 11,
    fontWeight: "800",
    color: colors.cyan,
  },
  createBuildBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: colors.cyan,
    borderWidth: 1,
    borderColor: colors.cyan,
    borderRadius: radius.md,
    paddingVertical: 14,
  },
  pressed: {
    opacity: 0.85,
  },
  createBuildBtnText: {
    fontSize: 15,
    fontWeight: "800",
    color: colors.textDark,
  },
  sectionCard: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: 14,
    gap: 10,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: "800",
    color: colors.gold,
    letterSpacing: 0.6,
  },
  loreText: {
    fontSize: 13,
    lineHeight: 20,
    color: colors.text,
  },
  buildRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: "rgba(200, 155, 60, 0.15)",
  },
  buildInfo: {
    flex: 1,
    gap: 2,
  },
  buildTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.text,
  },
  buildSub: {
    fontSize: 12,
    color: colors.textSecondary,
  },
  emptyText: {
    fontSize: 13,
    color: colors.textSecondary,
  },
});
