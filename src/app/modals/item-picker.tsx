import { HextechIconFrame } from "@/components/HextechIconFrame";
import { HextechTheme } from "@/constants/theme";
import { useBuildDraft } from "@/context/BuildDraftContext";
import { supabase } from "@/lib/supabase";
import type { Item } from "@/types/models";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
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

function formatGoldCost(goldCost?: number | null): string {
  if (!goldCost || goldCost <= 0) return "— g";
  return `${goldCost}g`;
}

export default function ItemPickerModal() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { draft, setItemIds } = useBuildDraft();

  const [items, setItems] = useState<Item[]>([]);
  const [query, setQuery] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>(draft.itemIds);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;

    supabase
      .from("items")
      .select("*")
      .order("name", { ascending: true })
      .then(({ data, error }) => {
        if (error) {
          console.error("Failed to fetch items:", error);
          if (isMounted) setIsLoading(false);
          return;
        }
        if (isMounted) {
          setItems(
            (data ?? []).map((row: any) => ({
              id: row.id,
              name: row.name,
              category: row.category ?? "All",
              goldCost: Number(row.gold_cost ?? row.goldCost ?? 0),
              iconUrl: row.icon_url ?? row.iconUrl ?? "",
              statsSummary: row.stats_summary ?? row.statsSummary ?? "",
            })),
          );
          setIsLoading(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, []);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q),
    );
  }, [items, query]);

  const totalSelectedGold = useMemo(() => {
    return selectedIds.reduce((sum, id) => {
      const found = items.find((item) => item.id === id);
      return sum + (found?.goldCost ?? 0);
    }, 0);
  }, [selectedIds, items]);

  function toggleItem(itemId: string) {
    setSelectedIds((prev) => {
      if (prev.includes(itemId)) {
        return prev.filter((id) => id !== itemId);
      }
      if (prev.length >= 6) {
        return prev;
      }
      return [...prev, itemId];
    });
  }

  function handleConfirm() {
    setItemIds(selectedIds);
    router.back();
  }

  const bottomPadding = Math.max(insets.bottom, 12) + 8;

  return (
    <SafeAreaView style={styles.safeArea} edges={["left", "right"]}>
      <View style={styles.container}>
        <View style={styles.topRow}>
          <Text style={styles.subtitle}>
            Geselecteerd: <Text style={styles.count}>{selectedIds.length}/6</Text>
            {totalSelectedGold > 0 ? (
              <Text style={styles.totalGold}> • {totalSelectedGold}g</Text>
            ) : null}
          </Text>
          {selectedIds.length > 0 ? (
            <Pressable onPress={() => setSelectedIds([])}>
              <Text style={styles.clearText}>Wissen</Text>
            </Pressable>
          ) : null}
        </View>

        <View style={styles.searchBox}>
          <Ionicons name="search" size={18} color={colors.gold} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Zoek items..."
            placeholderTextColor={colors.textSecondary}
            style={styles.searchInput}
          />
        </View>

        {isLoading ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={colors.cyan} />
          </View>
        ) : (
          <FlatList
            data={filteredItems}
            keyExtractor={(item) => item.id}
            numColumns={3}
            columnWrapperStyle={styles.gridRow}
            contentContainerStyle={styles.gridContent}
            showsVerticalScrollIndicator={false}
            renderItem={({ item }) => {
              const selected = selectedIds.includes(item.id);
              return (
                <Pressable
                  onPress={() => toggleItem(item.id)}
                  style={[styles.gridCell, selected && styles.gridCellSelected]}
                >
                  <HextechIconFrame
                    uri={item.iconUrl}
                    size={46}
                    accent={selected ? "cyan" : "gold"}
                    fallback={
                      <Ionicons
                        name="cube"
                        size={20}
                        color={selected ? colors.cyan : colors.gold}
                      />
                    }
                  />
                  <Text style={styles.itemName} numberOfLines={1}>
                    {item.name}
                  </Text>
                  <Text style={styles.goldText}>
                    {formatGoldCost(item.goldCost)}
                  </Text>
                </Pressable>
              );
            }}
            ListEmptyComponent={
              <Text style={styles.emptyText}>Geen items gevonden.</Text>
            }
          />
        )}

        <View style={[styles.footerRow, { paddingBottom: bottomPadding }]}>
          <Pressable style={styles.confirmBtn} onPress={handleConfirm}>
            <Ionicons name="checkmark" size={18} color={colors.textDark} />
            <Text style={styles.confirmBtnText}>Toevoegen</Text>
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
  topRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.textSecondary,
  },
  count: {
    color: colors.cyan,
    fontWeight: "800",
  },
  totalGold: {
    color: colors.gold,
    fontWeight: "800",
  },
  clearText: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.danger,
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
    marginBottom: 12,
  },
  searchInput: {
    flex: 1,
    color: colors.text,
    fontSize: 15,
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
  itemName: {
    fontSize: 11,
    fontWeight: "700",
    color: colors.text,
    marginTop: 2,
  },
  goldText: {
    fontSize: 10,
    fontWeight: "700",
    color: colors.gold,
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