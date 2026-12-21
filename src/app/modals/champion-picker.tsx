import { HextechIconFrame } from "@/components/HextechIconFrame";
import { HextechTheme } from "@/constants/theme";
import { useBuildDraft } from "@/context/BuildDraftContext";
import { fetchChampions } from "@/lib/supabase";
import type { Champion } from "@/types/models";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";

const { colors, radius } = HextechTheme;

export default function ChampionPickerModal() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { draft, setChampion } = useBuildDraft();

  const [champions, setChampions] = useState<Champion[]>([]);
  const [query, setQuery] = useState("");
  const [selectedRole, setSelectedRole] = useState<string>("All");
  const [selectedChamp, setSelectedChamp] = useState<{
    id: string;
    name: string;
  }>({
    id: draft.championId,
    name: draft.championName,
  });
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;

    fetchChampions()
      .then((list) => {
        if (isMounted) {
          setChampions(list);
          setIsLoading(false);
        }
      })
      .catch((error) => {
        console.error("Failed to fetch champions:", error);
        if (isMounted) setIsLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  const roles = useMemo(() => {
    const unique = Array.from(
      new Set(champions.map((c) => c.role).filter(Boolean)),
    );
    return ["All", ...unique];
  }, [champions]);

  const filteredChampions = useMemo(() => {
    const q = query.trim().toLowerCase();
    return champions.filter((champ) => {
      const matchesRole = selectedRole === "All" || champ.role === selectedRole;
      const matchesQuery =
        !q ||
        champ.name.toLowerCase().includes(q) ||
        champ.title.toLowerCase().includes(q);
      return matchesRole && matchesQuery;
    });
  }, [champions, query, selectedRole]);

  function handleConfirm() {
    if (selectedChamp.id) {
      setChampion(selectedChamp.id, selectedChamp.name);
    }
    router.back();
  }

  const bottomPadding = Math.max(insets.bottom, 12) + 8;

  return (
    <SafeAreaView style={styles.safeArea} edges={["left", "right"]}>
      <View style={styles.container}>
        <View style={styles.searchBox}>
          <Ionicons name="search" size={18} color={colors.gold} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Zoek champion..."
            placeholderTextColor={colors.textSecondary}
            style={styles.searchInput}
          />
        </View>

        <View style={styles.roleRowWrap}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.roleRow}
          >
            {roles.map((role) => {
              const active = role === selectedRole;
              return (
                <Pressable
                  key={role}
                  onPress={() => setSelectedRole(role)}
                  style={[styles.roleChip, active && styles.roleChipActive]}
                >
                  <Text
                    style={[
                      styles.roleChipText,
                      active && styles.roleChipTextActive,
                    ]}
                  >
                    {role}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        {isLoading ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={colors.cyan} />
          </View>
        ) : (
          <FlatList
            data={filteredChampions}
            keyExtractor={(item) => item.id}
            numColumns={3}
            columnWrapperStyle={styles.gridRow}
            contentContainerStyle={styles.gridContent}
            showsVerticalScrollIndicator={false}
            renderItem={({ item }) => {
              const selected = item.id === selectedChamp.id;
              return (
                <Pressable
                  onPress={() =>
                    setSelectedChamp({ id: item.id, name: item.name })
                  }
                  style={[styles.gridCell, selected && styles.gridCellSelected]}
                >
                  <HextechIconFrame
                    uri={item.imageUrl}
                    size={52}
                    accent={selected ? "cyan" : "gold"}
                    fallback={
                      <Ionicons
                        name="shield"
                        size={22}
                        color={selected ? colors.cyan : colors.gold}
                      />
                    }
                  />
                  <Text style={styles.champName} numberOfLines={1}>
                    {item.name}
                  </Text>
                  <Text style={styles.roleLabel} numberOfLines={1}>
                    {item.role}
                  </Text>
                </Pressable>
              );
            }}
            ListEmptyComponent={
              <Text style={styles.emptyText}>Geen champions gevonden.</Text>
            }
          />
        )}

        <View style={[styles.footerRow, { paddingBottom: bottomPadding }]}>
          <Pressable style={styles.confirmBtn} onPress={handleConfirm}>
            <Ionicons name="checkmark" size={18} color={colors.textDark} />
            <Text style={styles.confirmBtnText}>Selecteren</Text>
          </Pressable>
          <Pressable style={styles.cancelBtn} onPress={() => router.back()}>
            <Ionicons name="close" size={18} color={colors.gold} />
            <Text style={styles.cancelBtnText}>Annuleren</Text>
          </Pressable>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  container: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 12,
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
  roleRowWrap: {
    marginBottom: 12,
  },
  roleRow: {
    gap: 6,
  },
  roleChip: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.borderGold,
    borderRadius: radius.sm,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  roleChipActive: {
    backgroundColor: colors.gold,
  },
  roleChipText: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.text,
  },
  roleChipTextActive: {
    color: colors.textDark,
    fontWeight: "800",
  },
  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  gridContent: {
    gap: 10,
    paddingBottom: 16,
  },
  gridRow: {
    gap: 8,
  },
  gridCell: {
    flex: 1,
    maxWidth: "31.5%",
    alignItems: "center",
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: 10,
    gap: 4,
  },
  gridCellSelected: {
    borderColor: colors.cyan,
    borderWidth: 1.5,
    backgroundColor: colors.cardHover,
  },
  champName: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.text,
    marginTop: 2,
  },
  roleLabel: {
    fontSize: 10,
    fontWeight: "600",
    color: colors.cyan,
  },
  emptyText: {
    textAlign: "center",
    color: colors.textSecondary,
    marginTop: 24,
  },
  footerRow: {
    flexDirection: "row",
    gap: 10,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.bg,
  },
  confirmBtn: {
    flex: 1,
    flexDirection: "row",
    gap: 6,
    borderWidth: 1,
    borderColor: colors.cyan,
    borderRadius: radius.md,
    paddingVertical: 13,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.cyan,
  },
  confirmBtnText: {
    fontWeight: "800",
    color: colors.textDark,
    fontSize: 14,
  },
  cancelBtn: {
    flex: 1,
    flexDirection: "row",
    gap: 6,
    borderWidth: 1,
    borderColor: colors.borderGold,
    borderRadius: radius.md,
    paddingVertical: 13,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.card,
  },
  cancelBtnText: {
    fontWeight: "700",
    color: colors.gold,
    fontSize: 14,
  },
});
