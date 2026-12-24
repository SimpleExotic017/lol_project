import { HextechIconFrame } from "@/components/HextechIconFrame";
import { HextechSkeleton } from "@/components/HextechSkeleton";
import { HextechTheme } from "@/constants/theme";
import { useAuth } from "@/context/AuthContext";
import { useFavorites } from "@/context/FavotiesContext";
import { fetchChampions } from "@/lib/supabase";
import type { Champion } from "@/types/models";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import {
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const { colors, radius } = HextechTheme;

const BASE_ROLES = [
  "All",
  "Fighter",
  "Mage",
  "Assassin",
  "Marksman",
  "Tank",
  "Support",
];

function ChampionsSkeletonList() {
  return (
    <View style={styles.listContent}>
      {Array.from({ length: 6 }).map((_, idx) => (
        <View key={`champ-skel-${idx}`} style={styles.card}>
          <HextechSkeleton width={54} height={54} radius={8} />
          <View style={styles.info}>
            <HextechSkeleton width="55%" height={16} radius={6} />
            <HextechSkeleton
              width="82%"
              height={12}
              radius={6}
              style={{ marginTop: 6 }}
            />
          </View>
          <HextechSkeleton width={22} height={22} radius={11} />
        </View>
      ))}
    </View>
  );
}

export default function ChampionsScreen() {
  const router = useRouter();
  const { requireAuth } = useAuth();
  const { isChampionFavorite, toggleFavoriteChampion } = useFavorites();

  const [champions, setChampions] = useState<Champion[]>([]);
  const [query, setQuery] = useState("");
  const [selectedRole, setSelectedRole] = useState<string>("All");
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;

    fetchChampions()
      .then((list) => {
        if (isMounted) {
          setChampions(list);
          setErrorMsg(null);
        }
      })
      .catch((error) => {
        console.error("Failed to fetch champions:", error);
        if (isMounted) {
          setErrorMsg("Kon champions niet laden.");
        }
      })
      .finally(() => {
        if (isMounted) {
          setIsLoading(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, []);

  const roleOptions = useMemo(() => {
    const extraRoles = Array.from(
      new Set(
        champions
          .map((c) => c.role?.trim())
          .filter((r): r is string => Boolean(r) && !BASE_ROLES.includes(r)),
      ),
    );
    return [...BASE_ROLES, ...extraRoles];
  }, [champions]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return champions.filter((c) => {
      const matchesRole =
        selectedRole === "All" ||
        c.role.toLowerCase().includes(selectedRole.toLowerCase());
      const matchesQuery =
        !q ||
        c.name.toLowerCase().includes(q) ||
        c.role.toLowerCase().includes(q) ||
        c.title.toLowerCase().includes(q);
      return matchesRole && matchesQuery;
    });
  }, [champions, query, selectedRole]);

  return (
    <SafeAreaView style={styles.safeArea} edges={["top", "left", "right"]}>
      <Text style={styles.headerTitle}>CHAMPIONS</Text>

      <View style={styles.searchBox}>
        <Ionicons name="search" size={18} color={colors.gold} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Zoek champion of rol..."
          placeholderTextColor={colors.textSecondary}
          style={styles.searchInput}
        />
        {query.length > 0 ? (
          <Pressable onPress={() => setQuery("")} hitSlop={8}>
            <Ionicons
              name="close-circle"
              size={18}
              color={colors.textSecondary}
            />
          </Pressable>
        ) : null}
      </View>

      <View style={styles.filterWrap}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
        >
          {roleOptions.map((role) => {
            const active = role === selectedRole;
            return (
              <Pressable
                key={role}
                onPress={() => setSelectedRole(role)}
                style={[styles.filterChip, active && styles.filterChipActive]}
              >
                <Text
                  style={[
                    styles.filterChipText,
                    active && styles.filterChipTextActive,
                  ]}
                >
                  {role === "All" ? "Alle" : role}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {isLoading ? (
        <ChampionsSkeletonList />
      ) : errorMsg ? (
        <View style={styles.center}>
          <Text style={styles.errorText}>{errorMsg}</Text>
        </View>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          renderItem={({ item }) => {
            const fav = isChampionFavorite(item.id);
            return (
              <Pressable
                style={({ pressed }) => [
                  styles.card,
                  pressed && styles.cardPressed,
                ]}
                onPress={() =>
                  router.push({
                    pathname: "/champion/[id]",
                    params: { id: item.id },
                  })
                }
              >
                <HextechIconFrame
                  uri={item.imageUrl}
                  size={54}
                  accent="gold"
                  fallback={
                    <Ionicons name="shield" size={24} color={colors.gold} />
                  }
                />
                <View style={styles.info}>
                  <Text style={styles.name}>{item.name}</Text>
                  <Text style={styles.sub}>
                    {item.title} • <Text style={styles.role}>{item.role}</Text>
                  </Text>
                </View>
                <Pressable
                  onPress={() => {
                    if (!requireAuth("/(tabs)")) return;
                    void toggleFavoriteChampion(item.id);
                  }}
                  hitSlop={8}
                >
                  <Ionicons
                    name={fav ? "heart" : "heart-outline"}
                    size={22}
                    color={fav ? colors.danger : colors.gold}
                  />
                </Pressable>
              </Pressable>
            );
          }}
          ListEmptyComponent={
            <Text style={styles.emptyText}>
              Geen champions gevonden voor deze filter.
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
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.borderGold,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 10,
  },
  searchInput: {
    flex: 1,
    color: colors.text,
    fontSize: 15,
  },
  filterWrap: {
    marginBottom: 12,
  },
  filterRow: {
    gap: 8,
  },
  filterChip: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.borderGold,
    borderRadius: radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  filterChipActive: {
    backgroundColor: colors.cyan,
    borderColor: colors.cyan,
  },
  filterChipText: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.text,
  },
  filterChipTextActive: {
    color: colors.textDark,
    fontWeight: "800",
  },
  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  errorText: {
    color: colors.danger,
    fontWeight: "600",
  },
  listContent: {
    gap: 10,
    paddingBottom: 24,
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
  name: {
    fontSize: 16,
    fontWeight: "700",
    color: colors.text,
  },
  sub: {
    fontSize: 12,
    color: colors.textSecondary,
  },
  role: {
    color: colors.cyan,
    fontWeight: "600",
  },
  emptyText: {
    textAlign: "center",
    color: colors.textSecondary,
    marginTop: 28,
  },
});
