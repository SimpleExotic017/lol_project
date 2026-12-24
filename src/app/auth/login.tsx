import { HextechTheme } from "@/constants/theme";
import { useAuth } from "@/context/AuthContext";
import { signInWithOAuthProvider, type OAuthProviderName } from "@/lib/oauth";
import { fetchProfile, supabase } from "@/lib/supabase";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const { colors, radius } = HextechTheme;

export default function LoginScreen() {
  const router = useRouter();
  const { redirectTo } = useLocalSearchParams<{ redirectTo?: string }>();
  const {
    biometricAvailable,
    hasBiometricEnrollment,
    biometricEmail,
    biometricUsername,
    signInWithBiometrics,
    enableBiometricsWithCredentials,
  } = useAuth();

  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [enableBiometricsAfterLogin, setEnableBiometricsAfterLogin] =
    useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [biometricLoading, setBiometricLoading] = useState(false);
  const [oauthLoading, setOauthLoading] = useState<OAuthProviderName | null>(
    null,
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  function finishAuth() {
    if (redirectTo) {
      router.replace(redirectTo as any);
    } else if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/(tabs)");
    }
  }

  async function maybeStoreEmailBiometrics(
    normalizedEmail: string,
    rawPassword: string,
    userId?: string,
  ) {
    if (!biometricAvailable || !enableBiometricsAfterLogin) return;
    try {
      let username: string | undefined;
      if (userId) {
        const remote = await fetchProfile(userId).catch(() => null);
        const candidate = remote?.summonerName?.trim();
        if (candidate && candidate.toLowerCase() !== "username") {
          username = candidate;
        }
      }
      await enableBiometricsWithCredentials(
        normalizedEmail,
        rawPassword,
        username,
      );
    } catch {
      // Geen blokkade voor de login zelf als biometrie-opslag faalt
    }
  }

  async function handleBiometricLogin() {
    setErrorMsg(null);
    try {
      setBiometricLoading(true);
      const ok = await signInWithBiometrics();
      if (ok) {
        finishAuth();
      } else {
        setErrorMsg("Biometrische verificatie is geannuleerd.");
      }
    } catch (err: any) {
      setErrorMsg(err?.message ?? "Inloggen met vingerafdruk is mislukt.");
    } finally {
      setBiometricLoading(false);
    }
  }

  async function handleOAuth(provider: OAuthProviderName) {
    setErrorMsg(null);
    try {
      setOauthLoading(provider);
      const ok = await signInWithOAuthProvider(provider);
      if (ok) {
        finishAuth();
      } else {
        setErrorMsg(
          `Inloggen met ${provider} is geannuleerd of niet afgerond.`,
        );
      }
    } catch (err: any) {
      setErrorMsg(err?.message ?? `Inloggen met ${provider} is mislukt.`);
    } finally {
      setOauthLoading(null);
    }
  }

  async function handleSubmit() {
    setErrorMsg(null);

    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !password) {
      setErrorMsg("Vul zowel je e-mailadres als wachtwoord in.");
      return;
    }

    try {
      setIsSubmitting(true);

      if (mode === "login") {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: normalizedEmail,
          password,
        });
        if (error) throw error;
        await maybeStoreEmailBiometrics(
          normalizedEmail,
          password,
          data.user?.id,
        );
        finishAuth();
      } else {
        const { data, error } = await supabase.auth.signUp({
          email: normalizedEmail,
          password,
        });
        if (error) throw error;

        if (data.session) {
          await maybeStoreEmailBiometrics(
            normalizedEmail,
            password,
            data.user?.id,
          );
          finishAuth();
          return;
        }

        const { data: signInData, error: signInError } =
          await supabase.auth.signInWithPassword({
            email: normalizedEmail,
            password,
          });
        if (signInError) {
          throw new Error(
            "Zet in Supabase Dashboard onder Authentication > Providers > Email de optie 'Confirm email' uit.",
          );
        }
        await maybeStoreEmailBiometrics(
          normalizedEmail,
          password,
          signInData.user?.id,
        );
        finishAuth();
      }
    } catch (err: any) {
      setErrorMsg(err?.message ?? "Inloggen is mislukt.");
    } finally {
      setIsSubmitting(false);
    }
  }

  const busy = isSubmitting || oauthLoading !== null || biometricLoading;
  const biometricLabel = biometricUsername
    ? `Inloggen als ${biometricUsername}`
    : biometricEmail
      ? `Inloggen als ${biometricEmail}`
      : "Inloggen met vingerafdruk / Face ID";

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.topBar}>
        <Pressable onPress={() => router.back()} style={styles.closeBtn}>
          <Ionicons name="close" size={22} color={colors.gold} />
          <Text style={styles.closeText}>Sluiten</Text>
        </Pressable>
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={styles.flex}
      >
        <ScrollView
          contentContainerStyle={styles.container}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={styles.headerTitle}>
            {mode === "login" ? "HEXTECH LOGIN" : "ACCOUNT AANMAKEN"}
          </Text>
          <Text style={styles.subtitle}>
            Log in om builds aan te maken en favorieten te bewaren.
          </Text>

          {errorMsg ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{errorMsg}</Text>
            </View>
          ) : null}

          <View style={styles.card}>
            <Text style={styles.label}>E-mailadres</Text>
            <TextInput
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              keyboardType="email-address"
              placeholder="naam@voorbeeld.com"
              placeholderTextColor={colors.textSecondary}
              style={styles.input}
            />

            <Text style={styles.label}>Wachtwoord</Text>
            <TextInput
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              placeholder="Minimaal 6 tekens"
              placeholderTextColor={colors.textSecondary}
              style={styles.input}
            />

            {biometricAvailable ? (
              <Pressable
                style={styles.checkboxRow}
                onPress={() => setEnableBiometricsAfterLogin((v) => !v)}
              >
                <Ionicons
                  name={
                    enableBiometricsAfterLogin ? "checkbox" : "square-outline"
                  }
                  size={20}
                  color={colors.cyan}
                />
                <Text style={styles.checkboxText}>
                  Sla e-mail & wachtwoord op voor vingerafdruk / Face ID
                </Text>
              </Pressable>
            ) : null}

            <Pressable
              style={[styles.primaryBtn, busy && styles.disabled]}
              onPress={() => void handleSubmit()}
              disabled={busy}
            >
              {isSubmitting ? (
                <ActivityIndicator color={colors.textDark} />
              ) : (
                <Text style={styles.primaryBtnText}>
                  {mode === "login" ? "Inloggen" : "Account aanmaken"}
                </Text>
              )}
            </Pressable>
          </View>

          <View style={styles.dividerRow}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerText}>OF LOG SNEL IN</Text>
            <View style={styles.dividerLine} />
          </View>

          {biometricAvailable && hasBiometricEnrollment ? (
            <Pressable
              style={[styles.biometricBtn, busy && styles.disabled]}
              onPress={() => void handleBiometricLogin()}
              disabled={busy}
            >
              {biometricLoading ? (
                <ActivityIndicator color={colors.gold} />
              ) : (
                <>
                  <Ionicons name="finger-print" size={20} color={colors.gold} />
                  <Text style={styles.biometricBtnText}>{biometricLabel}</Text>
                </>
              )}
            </Pressable>
          ) : null}

          <View style={styles.oauthGroup}>
            <Pressable
              style={[styles.oauthBtn, busy && styles.disabled]}
              onPress={() => void handleOAuth("google")}
              disabled={busy}
            >
              {oauthLoading === "google" ? (
                <ActivityIndicator color={colors.gold} />
              ) : (
                <>
                  <Ionicons name="logo-google" size={18} color={colors.gold} />
                  <Text style={styles.oauthBtnText}>Doorgaan met Google</Text>
                </>
              )}
            </Pressable>

            <Pressable
              style={[
                styles.oauthBtn,
                styles.discordBtn,
                busy && styles.disabled,
              ]}
              onPress={() => void handleOAuth("discord")}
              disabled={busy}
            >
              {oauthLoading === "discord" ? (
                <ActivityIndicator color={colors.cyan} />
              ) : (
                <>
                  <Ionicons name="logo-discord" size={18} color={colors.cyan} />
                  <Text style={styles.oauthBtnText}>Doorgaan met Discord</Text>
                </>
              )}
            </Pressable>
          </View>

          <Pressable
            onPress={() => {
              setErrorMsg(null);
              setMode((m) => (m === "login" ? "register" : "login"));
            }}
            style={styles.switchBtn}
          >
            <Text style={styles.switchText}>
              {mode === "login"
                ? "Nog geen account? Registreer hier"
                : "Al een account? Log in"}
            </Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.bg },
  flex: { flex: 1 },
  topBar: {
    flexDirection: "row",
    justifyContent: "flex-end",
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  closeBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingVertical: 6,
  },
  closeText: { color: colors.gold, fontWeight: "700", fontSize: 14 },
  container: {
    flexGrow: 1,
    justifyContent: "center",
    paddingHorizontal: 20,
    paddingBottom: 24,
    gap: 12,
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: "800",
    letterSpacing: 1.5,
    color: colors.gold,
    textAlign: "center",
  },
  subtitle: {
    fontSize: 13,
    color: colors.textSecondary,
    textAlign: "center",
    marginBottom: 4,
  },
  biometricBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    backgroundColor: colors.bgElevated,
    borderWidth: 1.5,
    borderColor: colors.gold,
    borderRadius: radius.md,
    paddingVertical: 14,
    paddingHorizontal: 14,
  },
  biometricBtnText: {
    color: colors.gold,
    fontWeight: "800",
    fontSize: 14,
  },
  oauthGroup: {
    gap: 10,
  },
  oauthBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.borderGold,
    borderRadius: radius.md,
    paddingVertical: 13,
  },
  discordBtn: {
    borderColor: colors.cyan,
  },
  oauthBtnText: {
    color: colors.text,
    fontWeight: "700",
    fontSize: 14,
  },
  dividerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginVertical: 2,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: colors.border,
  },
  dividerText: {
    fontSize: 11,
    fontWeight: "700",
    color: colors.textSecondary,
    letterSpacing: 1,
  },
  card: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.borderGold,
    borderRadius: radius.md,
    padding: 16,
    gap: 10,
  },
  label: { fontSize: 12, fontWeight: "700", color: colors.gold },
  input: {
    backgroundColor: colors.bgElevated,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 11,
    color: colors.text,
    fontSize: 15,
  },
  checkboxRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingTop: 2,
  },
  checkboxText: {
    color: colors.textSecondary,
    fontSize: 13,
    flex: 1,
  },
  primaryBtn: {
    backgroundColor: colors.cyan,
    borderRadius: radius.md,
    paddingVertical: 13,
    alignItems: "center",
    marginTop: 4,
  },
  primaryBtnText: { color: colors.textDark, fontWeight: "800", fontSize: 15 },
  switchBtn: { paddingVertical: 8, alignItems: "center" },
  switchText: { color: colors.gold, fontSize: 13, fontWeight: "600" },
  errorBox: {
    backgroundColor: "rgba(232, 64, 87, 0.15)",
    borderWidth: 1,
    borderColor: colors.danger,
    borderRadius: radius.sm,
    padding: 10,
  },
  errorText: { color: colors.text, fontSize: 13 },
  disabled: { opacity: 0.6 },
});
