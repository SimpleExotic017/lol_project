import { HextechIconFrame } from "@/components/HextechIconFrame";
import { HextechTheme } from "@/constants/theme";
import { useBuildDraft } from "@/context/BuildDraftContext";
import { createPublicBuild, fetchChampions } from "@/lib/supabase";
import {
  loadPrivateBuilds,
  loadProfilePreferences,
  savePrivateBuilds,
} from "@/storage/localStore";
import type { Build, Champion } from "@/types/models";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import {
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";

const { colors, radius } = HextechTheme;
const CURRENT_USER_ID = "demo-user";

const SUMMONER_SPELLS = [
  "Flash",
  "Ignite",
  "Teleport",
  "Heal",
  "Barrier",
  "Exhaust",
  "Ghost",
  "Smite",
  "Cleanse",
];

export default function CreateBuildScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{
    championId?: string;
    championName?: string;
  }>();

  const { draft, setTitle, setChampion, setSpells, setIsPublic, resetDraft } =
    useBuildDraft();

  const [champions, setChampions] = useState<Champion[]>([]);
  const [authorName, setAuthorName] = useState("username");
  const [activeSpellSlot, setActiveSpellSlot] = useState<0 | 1>(0);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    loadProfilePreferences().then((prefs) => {
      if (prefs.summonerName?.trim()) {
        setAuthorName(prefs.summonerName.trim());
      }
    });
  }, []);

  useEffect(() => {
    if (params.championId && params.championName) {
      setChampion(params.championId, params.championName);
    }
  }, [params.championId, params.championName]);

  useEffect(() => {
    let isMounted = true;

    fetchChampions()
      .then((list) => {
        if (!isMounted) return;
        setChampions(list);
        if (!params.championId && !draft.championId && list.length > 0) {
          setChampion(list[0].id, list[0].name);
        }
      })
      .catch((error) => {
        console.error("Failed to fetch champions:", error);
        if (isMounted) {
          setErrorMessage("Kon champions niet laden vanuit Supabase.");
        }
      });

    return () => {
      isMounted = false;
    };
  }, []);

  const selectedChampion = useMemo(
    () => champions.find((c) => c.id === draft.championId),
    [champions, draft.championId],
  );

  function handleSelectSpell(spell: string) {
    const next: [string, string] = [...draft.spells] as [string, string];
    next[activeSpellSlot] = spell;
    setSpells(next);
    setActiveSpellSlot(activeSpellSlot === 0 ? 1 : 0);
  }

  function notifyError(title: string, message: string) {
    setErrorMessage(message);
    if (Platform.OS !== "web") {
      Alert.alert(title, message);
    }
  }

  async function handleCreate() {
    setErrorMessage(null);

    if (!draft.title.trim()) {
      notifyError("Titel vereist", "Geef je build eerst een naam.");
      return;
    }
    if (!draft.championId) {
      notifyError("Champion vereist", "Selecteer eerst een champion.");
      return;
    }

    const spellsTuple: [string, string] = [
      draft.spells[0] || "Flash",
      draft.spells[1] || "Ignite",
    ];

    try {
      setIsSaving(true);

      if (draft.isPublic) {
        await createPublicBuild({
          title: draft.title.trim(),
          championId: draft.championId,
          championName: draft.championName,
          isPublic: true,
          itemIds: draft.itemIds,
          runeId: draft.runeId,
          spells: spellsTuple,
          authorId: CURRENT_USER_ID,
          authorName,
        });
      } else {
        const existing = await loadPrivateBuilds();
        const privateBuild: Build = {
          id: `private-${Date.now()}`,
          title: draft.title.trim(),
          championId: draft.championId,
          championName: draft.championName,
          isPublic: false,
          itemIds: draft.itemIds,
          runeId: draft.runeId,
          spells: spellsTuple,
          authorId: CURRENT_USER_ID,
          authorName,
          createdAt: new Date().toISOString(),
        };
        await savePrivateBuilds([privateBuild, ...existing]);
      }

      resetDraft();
      router.replace("/(tabs)/builds");
    } catch (error: any) {
      console.error("Failed to save build:", error);
      notifyError(
        "Fout bij opslaan",
        error?.message || "Opslaan van de build is mislukt.",
      );
    } finally {
      setIsSaving(false);
    }
  }

  const bottomPadding = Math.max(insets.bottom, 16) + 20;

  return (
    <SafeAreaView style={styles.safeArea} edges={["left", "right", "bottom"]}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: bottomPadding },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.formCard}>
          <Text style={styles.formHeader}>NIEUWE BUILD</Text>

          {errorMessage ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{errorMessage}</Text>
            </View>
          ) : null}

          <Text style={styles.label}>Build Titel</Text>
          <TextInput
            value={draft.title}
            onChangeText={(text) => {
              if (errorMessage) setErrorMessage(null);
              setTitle(text);
            }}
            placeholder="Bijv. Ahri AP Burst"
            placeholderTextColor={colors.textSecondary}
            style={styles.input}
          />

          <Text style={styles.label}>Champion</Text>
          <Pressable
            style={({ pressed }) => [
              styles.championSelectorCard,
              pressed && styles.pressed,
            ]}
            onPress={() => router.push("/modals/champion-picker")}
          >
            <HextechIconFrame
              uri={selectedChampion?.imageUrl}
              size={48}
              accent="gold"
              fallback={
                <Ionicons name="shield" size={22} color={colors.gold} />
              }
            />
            <View style={styles.championSelectorInfo}>
              <Text style={styles.championSelectorName}>
                {draft.championName || "Kies een champion"}
              </Text>
              <Text style={styles.championSelectorSub}>
                {selectedChampion
                  ? `${selectedChampion.title} • ${selectedChampion.role}`
                  : "Tik om een champion te kiezen"}
              </Text>
            </View>
            <View style={styles.changeBadge}>
              <Text style={styles.changeBadgeText}>Wijzig</Text>
            </View>
          </Pressable>

          <Pressable
            style={styles.pickerButton}
            onPress={() => router.push("/modals/item-picker")}
          >
            <Ionicons name="grid-outline" size={18} color={colors.gold} />
            <Text style={styles.pickerButtonText}>
              Items kiezen ({draft.itemIds.length}/6)
            </Text>
          </Pressable>

          <Pressable
            style={styles.pickerButton}
            onPress={() => router.push("/modals/rune-picker")}
          >
            <Ionicons name="sparkles-outline" size={18} color={colors.cyan} />
            <Text style={styles.pickerButtonText}>
              {draft.runeId ? "Rune gekozen ✓" : "Rune kiezen"}
            </Text>
          </Pressable>

          <View style={styles.spellsSection}>
            <Text style={styles.label}>Summoner Spells</Text>
            <View style={styles.spellSlotsRow}>
              {([0, 1] as const).map((slot) => {
                const isSlotActive = activeSpellSlot === slot;
                return (
                  <Pressable
                    key={slot}
                    onPress={() => setActiveSpellSlot(slot)}
                    style={[
                      styles.spellSlot,
                      isSlotActive && styles.spellSlotActive,
                    ]}
                  >
                    <Text style={styles.spellSlotLabel}>Spell {slot + 1}</Text>
                    <Text style={styles.spellSlotValue}>
                      {draft.spells[slot] || "Kiezen"}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.spellChipsWrap}>
              {SUMMONER_SPELLS.map((spell) => {
                const isChosen =
                  draft.spells[0] === spell || draft.spells[1] === spell;
                return (
                  <Pressable
                    key={spell}
                    onPress={() => handleSelectSpell(spell)}
                    style={[
                      styles.spellChip,
                      isChosen && styles.spellChipChosen,
                    ]}
                  >
                    <Text
                      style={[
                        styles.spellChipText,
                        isChosen && styles.spellChipTextChosen,
                      ]}
                    >
                      {spell}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={styles.switchRow}>
            <View style={styles.switchTextWrap}>
              <Text style={styles.switchTitle}>Openbaar (Community)</Text>
              <Text style={styles.switchSub}>
                {draft.isPublic
                  ? `Zichtbaar als ${authorName} (Supabase)`
                  : `Privé — Alleen voor ${authorName} (AsyncStorage)`}
              </Text>
            </View>
            <Switch
              value={draft.isPublic}
              onValueChange={setIsPublic}
              trackColor={{ false: colors.bgElevated, true: colors.cyanDark }}
              thumbColor={draft.isPublic ? colors.cyan : colors.gold}
            />
          </View>

          <Pressable
            style={[styles.submitButton, isSaving && styles.submitDisabled]}
            onPress={() => void handleCreate()}
            disabled={isSaving}
          >
            <Text style={styles.submitText}>
              {isSaving ? "Opslaan..." : "Build Aanmaken"}
            </Text>
          </Pressable>
        </View>
      </ScrollView>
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
    backgroundColor: colors.bg,
  },
  content: {
    padding: 16,
  },
  formCard: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.borderGold,
    borderRadius: radius.md,
    padding: 16,
    gap: 12,
  },
  formHeader: {
    fontSize: 17,
    fontWeight: "800",
    letterSpacing: 1.2,
    color: colors.gold,
  },
  errorBox: {
    backgroundColor: "rgba(232, 64, 87, 0.14)",
    borderWidth: 1,
    borderColor: colors.danger,
    borderRadius: radius.sm,
    padding: 10,
  },
  errorText: {
    color: colors.text,
    fontSize: 13,
    fontWeight: "600",
  },
  label: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.gold,
  },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    backgroundColor: colors.bgElevated,
    color: colors.text,
  },
  championSelectorCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: colors.bgElevated,
    borderWidth: 1,
    borderColor: colors.borderGold,
    borderRadius: radius.md,
    padding: 10,
  },
  pressed: {
    opacity: 0.85,
  },
  championSelectorInfo: {
    flex: 1,
    gap: 2,
  },
  championSelectorName: {
    fontSize: 15,
    fontWeight: "800",
    color: colors.text,
  },
  championSelectorSub: {
    fontSize: 12,
    color: colors.textSecondary,
  },
  changeBadge: {
    borderWidth: 1,
    borderColor: colors.cyan,
    borderRadius: radius.sm,
    paddingHorizontal: 10,
    paddingVertical: 5,
    backgroundColor: "rgba(10, 200, 185, 0.12)",
  },
  changeBadgeText: {
    color: colors.cyan,
    fontSize: 12,
    fontWeight: "700",
  },
  pickerButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingVertical: 12,
    backgroundColor: colors.bgElevated,
  },
  pickerButtonText: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.text,
  },
  spellsSection: {
    gap: 8,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: 12,
  },
  spellSlotsRow: {
    flexDirection: "row",
    gap: 8,
  },
  spellSlot: {
    flex: 1,
    backgroundColor: colors.bgElevated,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    padding: 10,
    gap: 2,
  },
  spellSlotActive: {
    borderColor: colors.cyan,
    backgroundColor: colors.cardHover,
  },
  spellSlotLabel: {
    fontSize: 10,
    fontWeight: "700",
    color: colors.textSecondary,
    textTransform: "uppercase",
  },
  spellSlotValue: {
    fontSize: 14,
    fontWeight: "800",
    color: colors.text,
  },
  spellChipsWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  spellChip: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: colors.bgElevated,
  },
  spellChipChosen: {
    borderColor: colors.cyan,
    backgroundColor: "rgba(10, 200, 185, 0.16)",
  },
  spellChipText: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.textSecondary,
  },
  spellChipTextChosen: {
    color: colors.cyan,
    fontWeight: "800",
  },
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: 12,
    gap: 12,
  },
  switchTextWrap: {
    flex: 1,
  },
  switchTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.text,
  },
  switchSub: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 2,
  },
  submitButton: {
    borderWidth: 1,
    borderColor: colors.cyan,
    borderRadius: radius.md,
    paddingVertical: 13,
    alignItems: "center",
    backgroundColor: colors.cyan,
    marginTop: 4,
  },
  submitDisabled: {
    opacity: 0.6,
  },
  submitText: {
    fontSize: 15,
    fontWeight: "800",
    color: colors.textDark,
  },
});
