import type { Build, Item, Rune } from "@/types/models";
import { Image, ScrollView, StyleSheet, Text, View } from "react-native";

interface BuildDetailViewProps {
  build: Build;
  itemsById: Record<string, Item>;
  rune?: Rune;
  favoriteChampionsCount: number;
  buildsCount: number;
}

const MAX_ITEM_SLOTS = 6;

export function BuildDetailView({
  build,
  itemsById,
  rune,
  favoriteChampionsCount,
  buildsCount,
}: BuildDetailViewProps) {
  const itemSlots = Array.from({ length: MAX_ITEM_SLOTS }, (_, index) => {
    const itemId = build.itemIds[index];
    return itemId ? (itemsById[itemId] ?? null) : null;
  });

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.headerCard}>
        <Text style={styles.title}>{build.title}</Text>
        <Text style={styles.subtitle}>
          {build.championName} • {build.isPublic ? "Community" : "Privé"}
        </Text>
      </View>

      <View style={styles.statsCard}>
        <Text style={styles.sectionTitle}>Stats Summary</Text>
        <View style={styles.statsRow}>
          <Text style={styles.statText}>♥ {favoriteChampionsCount}</Text>
          <Text style={styles.statText}>⚔ {buildsCount} Builds</Text>
        </View>
      </View>

      <View style={styles.sectionCard}>
        <Text style={styles.sectionTitle}>Item Build (max 6):</Text>
        <View style={styles.itemsGrid}>
          {itemSlots.map((item, idx) => (
            <View key={idx} style={styles.itemSlot}>
              {item ? (
                <>
                  <Image
                    source={{ uri: item.iconUrl }}
                    style={styles.itemIcon}
                  />
                  <Text style={styles.itemName} numberOfLines={1}>
                    {item.name}
                  </Text>
                </>
              ) : (
                <Text style={styles.emptySlotText}>—</Text>
              )}
            </View>
          ))}
        </View>
      </View>

      <View style={styles.bottomRow}>
        <View style={[styles.sectionCard, styles.halfCard]}>
          <Text style={styles.sectionTitle}>Rune</Text>
          <View style={styles.badgeBox}>
            {rune?.iconUrl ? (
              <Image source={{ uri: rune.iconUrl }} style={styles.badgeIcon} />
            ) : null}
            <Text style={styles.badgeTitle}>{rune?.path ?? "Rune"}</Text>
            {rune?.name ? (
              <Text style={styles.badgeSub}>{rune.name}</Text>
            ) : null}
          </View>
        </View>

        <View style={[styles.sectionCard, styles.halfCard]}>
          <Text style={styles.sectionTitle}>Spells</Text>
          <View style={styles.spellsRow}>
            {build.spells.map((spell, idx) => (
              <View key={`${spell}-${idx}`} style={styles.spellChip}>
                <Text style={styles.spellText}>{spell}</Text>
              </View>
            ))}
          </View>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#ffffff",
  },
  content: {
    padding: 16,
    paddingBottom: 32,
    gap: 14,
  },
  headerCard: {
    borderWidth: 1,
    borderColor: "#1f2937",
    borderRadius: 12,
    padding: 14,
    backgroundColor: "#f9fafb",
  },
  title: {
    fontSize: 20,
    fontWeight: "700",
    color: "#111827",
  },
  subtitle: {
    fontSize: 13,
    color: "#4b5563",
    marginTop: 4,
  },
  statsCard: {
    borderWidth: 1,
    borderColor: "#1f2937",
    borderRadius: 12,
    padding: 14,
  },
  statsRow: {
    flexDirection: "row",
    gap: 18,
  },
  statText: {
    fontSize: 15,
    fontWeight: "700",
    color: "#111827",
  },
  sectionCard: {
    borderWidth: 1,
    borderColor: "#1f2937",
    borderRadius: 12,
    padding: 14,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#111827",
    marginBottom: 10,
  },
  itemsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  itemSlot: {
    width: "30%",
    aspectRatio: 1,
    borderWidth: 1,
    borderColor: "#374151",
    borderRadius: 10,
    backgroundColor: "#f3f4f6",
    alignItems: "center",
    justifyContent: "center",
    padding: 6,
  },
  itemIcon: {
    width: 40,
    height: 40,
    borderRadius: 6,
    marginBottom: 4,
  },
  itemName: {
    fontSize: 11,
    fontWeight: "600",
    color: "#111827",
  },
  emptySlotText: {
    fontSize: 18,
    color: "#9ca3af",
  },
  bottomRow: {
    flexDirection: "row",
    gap: 12,
  },
  halfCard: {
    flex: 1,
  },
  badgeBox: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 6,
    gap: 4,
  },
  badgeIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
  },
  badgeTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#111827",
  },
  badgeSub: {
    fontSize: 12,
    color: "#4b5563",
    textAlign: "center",
  },
  spellsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  spellChip: {
    borderWidth: 1,
    borderColor: "#1f2937",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: "#f3f4f6",
  },
  spellText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#111827",
  },
});
