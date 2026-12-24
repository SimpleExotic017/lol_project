import { AuthGateCard } from "@/components/AuthGateCard";
import { HextechIconFrame } from "@/components/HextechIconFrame";
import { HextechTheme } from "@/constants/theme";
import { useAuth } from "@/context/AuthContext";
import { useFavorites } from "@/context/FavotiesContext";
import { promptBiometric } from "@/lib/biometrics";
import {
  fetchProfile,
  updatePublicBuildsAuthorName,
  upsertProfile,
} from "@/lib/supabase";
import { uploadProfileAvatar } from "@/storage/avatarStorage";
import {
  DEFAULT_PROFILE_PREFERENCES,
  loadPrivateBuilds,
  loadProfilePreferences,
  mergeProfileWithPreferences,
  saveProfilePreferences,
  type StoredProfilePreferences,
} from "@/storage/localStore";
import type { Build, Profile } from "@/types/models";
import { Ionicons } from "@expo/vector-icons";
import type { User } from "@supabase/supabase-js";
import * as ImagePicker from "expo-image-picker";
import * as Notifications from "expo-notifications";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
  Alert,
  FlatList,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const { colors, radius } = HextechTheme;
const DAILY_REMINDER_TAG = "daily_champion_reminder";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

function extractOAuthDefaults(user: User): {
  oauthName?: string;
  oauthAvatar?: string;
} {
  const meta = (user.user_metadata ?? {}) as Record<string, any>;
  const rawName =
    meta.full_name ??
    meta.name ??
    meta.preferred_username ??
    meta.user_name ??
    meta.custom_claims?.global_name;
  const rawAvatar = meta.avatar_url ?? meta.picture;

  return {
    oauthName:
      typeof rawName === "string" && rawName.trim().length > 0
        ? rawName.trim()
        : undefined,
    oauthAvatar:
      typeof rawAvatar === "string" && rawAvatar.trim().length > 0
        ? rawAvatar.trim()
        : undefined,
  };
}

async function scheduleDailyReminder(): Promise<void> {
  const existing = await Notifications.getAllScheduledNotificationsAsync();
  for (const item of existing) {
    if (item.content.data?.tag === DAILY_REMINDER_TAG) {
      await Notifications.cancelScheduledNotificationAsync(item.identifier);
    }
  }

  await Notifications.scheduleNotificationAsync({
    content: {
      title: "League Companion",
      body: "Tijd om je favoriete champion Ahri weer te oefenen!",
      data: { tag: DAILY_REMINDER_TAG },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DAILY,
      hour: 19,
      minute: 0,
    },
  });
}

async function cancelDailyReminders(): Promise<void> {
  const existing = await Notifications.getAllScheduledNotificationsAsync();
  for (const item of existing) {
    if (item.content.data?.tag === DAILY_REMINDER_TAG) {
      await Notifications.cancelScheduledNotificationAsync(item.identifier);
    }
  }
}

export default function ProfileScreen() {
  const router = useRouter();
  const {
    user,
    isLoading: authLoading,
    biometricAvailable,
    hasBiometricEnrollment,
    updateBiometricUsername,
    disableBiometrics,
    signOut,
  } = useAuth();
  const { favoriteChampionIds, favoriteBuildIds } = useFavorites();

  const profileId = user?.id ?? "guest";

  const [prefs, setPrefs] = useState<StoredProfilePreferences>(
    DEFAULT_PROFILE_PREFERENCES,
  );
  const [profile, setProfile] = useState<Profile>(() =>
    mergeProfileWithPreferences(null, DEFAULT_PROFILE_PREFERENCES),
  );
  const [privateBuilds, setPrivateBuilds] = useState<Build[]>([]);
  const [isEditing, setIsEditing] = useState(false);
  const [isUpdatingBiometrics, setIsUpdatingBiometrics] = useState(false);

  useEffect(() => {
    let isMounted = true;
    if (!user) {
      setPrefs(DEFAULT_PROFILE_PREFERENCES);
      setProfile(
        mergeProfileWithPreferences(null, DEFAULT_PROFILE_PREFERENCES),
      );
      return;
    }

    async function hydrateProfile() {
      const currentUser = user!;
      const userId = currentUser.id;
      const { oauthName, oauthAvatar } = extractOAuthDefaults(currentUser);
      const emailPrefix = currentUser.email?.split("@")[0];

      const savedPrefs = await loadProfilePreferences(userId);
      if (!isMounted) {
        return;
      }

      const hasCustomLocalName =
        Boolean(savedPrefs.summonerName) &&
        savedPrefs.summonerName !== DEFAULT_PROFILE_PREFERENCES.summonerName;

      const resolvedLocalName = hasCustomLocalName
        ? savedPrefs.summonerName
        : (oauthName ?? emailPrefix ?? savedPrefs.summonerName);
      const resolvedLocalAvatar = savedPrefs.avatarUri ?? oauthAvatar;

      const initialPrefs: StoredProfilePreferences = {
        ...savedPrefs,
        summonerName: resolvedLocalName,
        avatarUri: resolvedLocalAvatar,
      };

      setPrefs(initialPrefs);
      setProfile({
        ...mergeProfileWithPreferences(null, initialPrefs),
        id: userId,
      });

      try {
        const remote = await fetchProfile(userId);
        if (!isMounted) {
          return;
        }

        if (!remote) {
          if (oauthName || oauthAvatar) {
            const persisted = await saveProfilePreferences(
              {
                summonerName: resolvedLocalName,
                avatarUri: resolvedLocalAvatar,
              },
              userId,
            );
            const seededProfile: Profile = {
              ...mergeProfileWithPreferences(null, persisted),
              id: userId,
            };
            if (isMounted) {
              setPrefs(persisted);
              setProfile(seededProfile);
            }
            await upsertProfile(seededProfile).catch(() => {});
          }
          return;
        }

        const hasCustomRemoteName =
          Boolean(remote.summonerName) &&
          remote.summonerName !== DEFAULT_PROFILE_PREFERENCES.summonerName;

        const finalName = hasCustomRemoteName
          ? remote.summonerName
          : resolvedLocalName;

        const avatarToUse = savedPrefs.avatarUri?.startsWith("data:")
          ? savedPrefs.avatarUri
          : (remote.avatarUri ?? savedPrefs.avatarUri ?? oauthAvatar);

        const resolvedBiometricsEnabled =
          savedPrefs.biometricsEnabled && hasBiometricEnrollment;

        const merged: Profile = {
          ...mergeProfileWithPreferences(
            {
              ...remote,
              summonerName: finalName,
              avatarUri: avatarToUse,
              biometricsEnabled: resolvedBiometricsEnabled,
            },
            {
              ...savedPrefs,
              summonerName: finalName,
              avatarUri: avatarToUse,
              biometricsEnabled: resolvedBiometricsEnabled,
            },
          ),
          id: userId,
        };

        setPrefs((prev) => ({
          ...prev,
          summonerName: merged.summonerName,
          region: merged.region,
          avatarUri: avatarToUse,
          biometricsEnabled: merged.biometricsEnabled,
        }));
        setProfile(merged);
      } catch (error) {
        console.warn(
          "Could not load remote profile, using local cache:",
          error,
        );
      }
    }

    void hydrateProfile();

    return () => {
      isMounted = false;
    };
  }, [user, hasBiometricEnrollment]);

  useFocusEffect(
    useCallback(() => {
      let isMounted = true;
      if (!user) return;
      loadPrivateBuilds().then((builds) => {
        if (isMounted) {
          setPrivateBuilds(builds);
        }
      });
      return () => {
        isMounted = false;
      };
    }, [user]),
  );

  async function handlePickAvatar() {
    if (!user) return;

    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert(
        "Toegang geweigerd",
        "Geef toegang tot je fotogalerij om een profielfoto te kiezen.",
      );
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.4,
      base64: true,
    });

    if (result.canceled || !result.assets[0]) {
      return;
    }

    const asset = result.assets[0];
    const mimeType = asset.mimeType ?? "image/jpeg";
    const offlineDataUri = asset.base64
      ? `data:${mimeType};base64,${asset.base64}`
      : asset.uri;

    const localPrefs = await saveProfilePreferences(
      { avatarUri: offlineDataUri },
      user.id,
    );
    setPrefs(localPrefs);
    setProfile((prev) => ({ ...prev, avatarUri: offlineDataUri }));

    try {
      const publicAvatarUrl = await uploadProfileAvatar(
        user.id,
        asset.uri,
        mimeType,
      );

      await upsertProfile({
        ...profile,
        id: user.id,
        summonerName: localPrefs.summonerName,
        region: localPrefs.region,
        avatarUri: publicAvatarUrl,
      });
    } catch (error) {
      console.warn(
        "Avatar upload mislukt, offline kopie blijft actief:",
        error,
      );
      Alert.alert(
        "Offline opgeslagen",
        "Je profielfoto staat in je lokale opslag en wordt gedeeld zodra je weer online bent.",
      );
    }
  }

  async function handleSaveIdentity() {
    if (!user) return;

    const next = await saveProfilePreferences(
      {
        summonerName: prefs.summonerName.trim() || "username",
        region: prefs.region.trim() || "EUW",
      },
      user.id,
    );

    const updatedProfile: Profile = {
      ...profile,
      id: user.id,
      summonerName: next.summonerName,
      region: next.region,
      biometricsEnabled: next.biometricsEnabled,
      notificationsEnabled: next.notificationsEnabled,
      darkModeEnabled: next.darkModeEnabled,
    };

    setPrefs(next);
    setProfile(updatedProfile);
    setIsEditing(false);

    if (next.summonerName && next.summonerName.toLowerCase() !== "username") {
      await updateBiometricUsername(next.summonerName);
      try {
        await updatePublicBuildsAuthorName(user.id, next.summonerName);
      } catch (error) {
        console.warn("Could not sync author name to public builds:", error);
      }
    }

    try {
      await upsertProfile(updatedProfile);
    } catch (error) {
      console.warn("Could not sync profile identity to Supabase:", error);
    }
  }

  async function handleToggleBiometrics(enabled: boolean) {
    if (!user || isUpdatingBiometrics) return;

    setIsUpdatingBiometrics(true);
    try {
      if (enabled) {
        if (!biometricAvailable) {
          Alert.alert(
            "Biometrie niet beschikbaar",
            "Stel eerst Face ID of vingerafdruk in op je toestel.",
          );
          return;
        }

        const verified = await promptBiometric(
          "Bevestig met vingerafdruk of Face ID voor je profiel",
        );
        if (!verified) {
          return;
        }

        if (!hasBiometricEnrollment) {
          Alert.alert(
            "Koppelen bij login",
            "Log eenmalig uit en weer in met je e-mailadres en wachtwoord (met het vinkje aan) om vingerafdruk te koppelen.",
          );
          return;
        }
      } else {
        await disableBiometrics();
      }

      const next = await saveProfilePreferences(
        { biometricsEnabled: enabled },
        user.id,
      );
      const updatedProfile: Profile = {
        ...profile,
        id: user.id,
        summonerName: next.summonerName,
        region: next.region,
        biometricsEnabled: enabled,
        notificationsEnabled: next.notificationsEnabled,
        darkModeEnabled: next.darkModeEnabled,
      };

      setPrefs(next);
      setProfile(updatedProfile);

      try {
        await upsertProfile(updatedProfile);
      } catch (error) {
        console.warn("Could not sync biometrics setting to Supabase:", error);
      }
    } catch (error: any) {
      Alert.alert(
        "Biometrie mislukt",
        error?.message ?? "Kon biometrische instelling niet bijwerken.",
      );
    } finally {
      setIsUpdatingBiometrics(false);
    }
  }

  async function handleToggleNotifications(enabled: boolean) {
    if (!user) return;

    if (enabled) {
      const permission = await Notifications.requestPermissionsAsync();
      if (!permission.granted) {
        Alert.alert(
          "Notificaties geblokkeerd",
          "Sta meldingen toe in je Android-instellingen voor herinneringen.",
        );
        return;
      }
      await scheduleDailyReminder();
    } else {
      await cancelDailyReminders();
    }

    const next = await saveProfilePreferences(
      { notificationsEnabled: enabled },
      user.id,
    );
    setPrefs(next);
    setProfile((prev) => ({ ...prev, notificationsEnabled: enabled }));
  }

  async function handleToggleDarkMode(enabled: boolean) {
    if (!user) return;

    const next = await saveProfilePreferences(
      { darkModeEnabled: enabled },
      user.id,
    );
    setPrefs(next);
    setProfile((prev) => ({ ...prev, darkModeEnabled: enabled }));
  }

  async function handleSignOut() {
    setIsEditing(false);
    await signOut({ clearBiometrics: false });
  }

  if (!authLoading && !user) {
    return (
      <SafeAreaView style={styles.safeArea} edges={["top", "left", "right"]}>
        <Text style={styles.headerTitle}>PROFIEL</Text>
        <View style={styles.gatePadding}>
          <AuthGateCard
            description="Log in met je e-mailadres om je profiel, avatars en privé builds te synchroniseren."
            onPressLogin={() =>
              router.push({
                pathname: "/auth/login",
                params: { redirectTo: "/(tabs)/profile" },
              })
            }
          />
        </View>
      </SafeAreaView>
    );
  }

  const totalFavorites = favoriteChampionIds.length + favoriteBuildIds.length;
  const totalBuilds = privateBuilds.length;

  return (
    <SafeAreaView style={styles.safeArea} edges={["top", "left", "right"]}>
      <FlatList
        data={privateBuilds}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          <>
            <View style={styles.avatarSection}>
              <Pressable onPress={() => void handlePickAvatar()}>
                <HextechIconFrame
                  uri={profile.avatarUri}
                  size={96}
                  accent="gold"
                  rounded
                  fallback={
                    <Ionicons name="person" size={42} color={colors.gold} />
                  }
                />
                <View style={styles.cameraBadge}>
                  <Ionicons name="camera" size={14} color={colors.textDark} />
                </View>
              </Pressable>

              {isEditing ? (
                <View style={styles.editBox}>
                  <TextInput
                    value={prefs.summonerName}
                    onChangeText={(text) =>
                      setPrefs((p) => ({ ...p, summonerName: text }))
                    }
                    placeholder="Summoner Name"
                    placeholderTextColor={colors.textSecondary}
                    style={styles.input}
                  />
                  <TextInput
                    value={prefs.region}
                    onChangeText={(text) =>
                      setPrefs((p) => ({ ...p, region: text }))
                    }
                    placeholder="Regio (bijv. EUW)"
                    placeholderTextColor={colors.textSecondary}
                    style={styles.input}
                  />
                  <Pressable
                    style={styles.saveBtn}
                    onPress={() => void handleSaveIdentity()}
                  >
                    <Text style={styles.saveBtnText}>Opslaan</Text>
                  </Pressable>
                </View>
              ) : (
                <>
                  <Text style={styles.displayName}>{profile.summonerName}</Text>
                  <Text style={styles.handle}>
                    @{profile.summonerName.toLowerCase().replace(/\s+/g, "")} •{" "}
                    {profile.region}
                  </Text>
                  {user?.email ? (
                    <Text style={styles.emailCaption}>{user.email}</Text>
                  ) : null}
                  <Pressable
                    style={styles.editChip}
                    onPress={() => setIsEditing(true)}
                  >
                    <Text style={styles.editChipText}>Profiel bewerken</Text>
                  </Pressable>
                </>
              )}
            </View>

            <View style={styles.card}>
              <Text style={styles.sectionTitle}>
                Profile Info & Stats Summary
              </Text>
              <View style={styles.statsRow}>
                <View style={styles.statBox}>
                  <Text style={styles.statValue}>{totalFavorites}</Text>
                  <Text style={styles.statLabel}>Favor.</Text>
                </View>
                <View style={styles.statBox}>
                  <Text style={styles.statValue}>
                    {favoriteChampionIds.length}
                  </Text>
                  <Text style={styles.statLabel}>Champs</Text>
                </View>
                <View style={styles.statBox}>
                  <Text style={styles.statValue}>{totalBuilds}</Text>
                  <Text style={styles.statLabel}>Privé</Text>
                </View>
              </View>
            </View>

            <View style={styles.card}>
              <Text style={styles.sectionTitle}>
                Beveiliging & Instellingen
              </Text>

              <View style={styles.settingRow}>
                <View style={styles.settingLeft}>
                  <Ionicons name="finger-print" size={20} color={colors.cyan} />
                  <Text style={styles.settingText}>Face ID / Vingerafdruk</Text>
                </View>
                <Switch
                  value={prefs.biometricsEnabled}
                  disabled={isUpdatingBiometrics}
                  onValueChange={(v) => void handleToggleBiometrics(v)}
                  trackColor={{
                    false: colors.bgElevated,
                    true: colors.cyanDark,
                  }}
                  thumbColor={
                    prefs.biometricsEnabled ? colors.cyan : colors.gold
                  }
                />
              </View>

              <View style={styles.settingRow}>
                <View style={styles.settingLeft}>
                  <Ionicons
                    name="notifications"
                    size={20}
                    color={colors.gold}
                  />
                  <Text style={styles.settingText}>Dagelijkse Herinnering</Text>
                </View>
                <Switch
                  value={prefs.notificationsEnabled}
                  onValueChange={(v) => void handleToggleNotifications(v)}
                  trackColor={{
                    false: colors.bgElevated,
                    true: colors.cyanDark,
                  }}
                  thumbColor={
                    prefs.notificationsEnabled ? colors.cyan : colors.gold
                  }
                />
              </View>

              <View style={styles.settingRow}>
                <View style={styles.settingLeft}>
                  <Ionicons name="moon-outline" size={20} color={colors.gold} />
                  <Text style={styles.settingText}>Dark Mode voorkeur</Text>
                </View>
                <Switch
                  value={prefs.darkModeEnabled}
                  onValueChange={(v) => void handleToggleDarkMode(v)}
                  trackColor={{
                    false: colors.bgElevated,
                    true: colors.cyanDark,
                  }}
                  thumbColor={prefs.darkModeEnabled ? colors.cyan : colors.gold}
                />
              </View>
            </View>

            <Text style={styles.sectionTitleOutside}>Mijn Privé Builds</Text>
          </>
        }
        renderItem={({ item }) => (
          <Pressable
            style={styles.buildCard}
            onPress={() =>
              router.push({
                pathname: "/(tabs)/builds/build/[id]",
                params: { id: item.id },
              })
            }
          >
            <View style={styles.buildRow}>
              <Ionicons name="lock-closed" size={16} color={colors.gold} />
              <Text style={styles.buildTitle}>{item.title}</Text>
            </View>
            <Text style={styles.buildSub}>
              {item.championName} • {item.itemIds.length}/6 items
            </Text>
          </Pressable>
        )}
        ListFooterComponent={
          <Pressable
            style={styles.logoutBtn}
            onPress={() => void handleSignOut()}
          >
            <Ionicons name="log-out-outline" size={18} color={colors.danger} />
            <Text style={styles.logoutText}>
              Uitloggen ({profileId.slice(0, 8)})
            </Text>
          </Pressable>
        }
        ListEmptyComponent={
          <Text style={styles.emptyText}>
            Nog geen privé builds opgeslagen.
          </Text>
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: "800",
    letterSpacing: 1.5,
    textAlign: "center",
    color: colors.gold,
    marginVertical: 14,
  },
  gatePadding: {
    flex: 1,
    paddingHorizontal: 16,
  },
  content: {
    padding: 16,
    paddingBottom: 32,
    gap: 12,
  },
  avatarSection: {
    alignItems: "center",
    marginBottom: 6,
  },
  cameraBadge: {
    position: "absolute",
    right: 0,
    bottom: 0,
    backgroundColor: colors.cyan,
    borderRadius: 14,
    padding: 6,
    borderWidth: 1.5,
    borderColor: colors.bg,
  },
  displayName: {
    fontSize: 20,
    fontWeight: "700",
    color: colors.text,
    marginTop: 10,
  },
  handle: {
    fontSize: 13,
    color: colors.textSecondary,
  },
  emailCaption: {
    fontSize: 12,
    color: colors.cyan,
    marginTop: 2,
  },
  editChip: {
    marginTop: 8,
    borderWidth: 1,
    borderColor: colors.borderGold,
    borderRadius: radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 5,
    backgroundColor: colors.card,
  },
  editChipText: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.gold,
  },
  editBox: {
    width: "100%",
    gap: 8,
    marginTop: 10,
  },
  input: {
    borderWidth: 1,
    borderColor: colors.borderGold,
    borderRadius: radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: colors.card,
    color: colors.text,
  },
  saveBtn: {
    backgroundColor: colors.cyan,
    borderRadius: radius.sm,
    paddingVertical: 10,
    alignItems: "center",
  },
  saveBtnText: {
    color: colors.textDark,
    fontWeight: "800",
  },
  card: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: 14,
    gap: 10,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: colors.gold,
  },
  sectionTitleOutside: {
    fontSize: 16,
    fontWeight: "700",
    color: colors.gold,
    marginTop: 4,
  },
  statsRow: {
    flexDirection: "row",
    justifyContent: "space-around",
  },
  statBox: {
    alignItems: "center",
  },
  statValue: {
    fontSize: 18,
    fontWeight: "800",
    color: colors.cyan,
  },
  statLabel: {
    fontSize: 12,
    color: colors.textSecondary,
  },
  settingRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 4,
  },
  settingLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  settingText: {
    fontSize: 14,
    fontWeight: "600",
    color: colors.text,
  },
  buildCard: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    padding: 12,
    gap: 4,
  },
  buildRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  buildTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: colors.text,
  },
  buildSub: {
    fontSize: 12,
    color: colors.textSecondary,
  },
  logoutBtn: {
    marginTop: 8,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderWidth: 1,
    borderColor: colors.danger,
    borderRadius: radius.md,
    paddingVertical: 12,
    backgroundColor: "rgba(232, 64, 87, 0.12)",
  },
  logoutText: {
    color: colors.text,
    fontWeight: "700",
    fontSize: 14,
  },
  emptyText: {
    textAlign: "center",
    color: colors.textSecondary,
    paddingVertical: 12,
  },
});
