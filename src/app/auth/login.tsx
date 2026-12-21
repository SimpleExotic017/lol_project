import { HextechTheme } from "@/constants/theme";
import { signInWithOAuthProvider, type OAuthProviderName } from "@/lib/oauth";
import { supabase } from "@/lib/supabase";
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

  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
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
        const { error } = await supabase.auth.signInWithPassword({
          email: normalizedEmail,
          password,
        });
        if (error) throw error;
        finishAuth();
      } else {
        const { data, error } = await supabase.auth.signUp({
          email: normalizedEmail,
          password,
        });
        if (error) throw error;

        if (data.session) {
          finishAuth();
          return;
        }

        const { error: signInError } = await supabase.auth.signInWithPassword({
          email: normalizedEmail,
          password,
        });
        if (signInError) {
          throw new Error(
            "Zet in Supabase Dashboard onder Authentication > Providers > Email de optie 'Confirm email' uit.",
          );
        }
        finishAuth();
      }
    } catch (err: any) {
      setErrorMsg(err?.message ?? "Inloggen is mislukt.");
    } finally {
      setIsSubmitting(false);
    }
  }

  const busy = isSubmitting || oauthLoading !== null;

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

          <View style={styles.dividerRow}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerText}>OF MET E-MAIL</Text>
            <View style={styles.dividerLine} />
          </View>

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
