import * as Crypto from "expo-crypto";
import "react-native-get-random-values";

if (typeof globalThis.crypto === "undefined") {
  (globalThis as any).crypto = {};
}

if (typeof globalThis.crypto.subtle === "undefined") {
  (globalThis as any).crypto.subtle = {
    digest: async (algorithm: AlgorithmIdentifier, data: BufferSource) => {
      const algoName =
        typeof algorithm === "string" ? algorithm : algorithm.name;
      const normalized = algoName.toUpperCase().replace("-", "");
      const hashAlg =
        normalized === "SHA256"
          ? Crypto.CryptoDigestAlgorithm.SHA256
          : normalized === "SHA1"
            ? Crypto.CryptoDigestAlgorithm.SHA1
            : Crypto.CryptoDigestAlgorithm.SHA512;

      const bytes =
        data instanceof ArrayBuffer
          ? new Uint8Array(data)
          : new Uint8Array(data.buffer, data.byteOffset, data.byteLength);

      const digest = await Crypto.digest(hashAlg, bytes);
      return digest;
    },
  };
}

import { HextechTheme } from "@/constants/theme";
import { AuthProvider } from "@/context/AuthContext";
import { BuildDraftProvider } from "@/context/BuildDraftContext";
import { FavoritesProvider } from "@/context/FavotiesContext";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";

const { colors } = HextechTheme;

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <FavoritesProvider>
          <BuildDraftProvider>
            <StatusBar
              style="light"
              translucent
              backgroundColor="transparent"
            />
            <Stack
              screenOptions={{
                headerStyle: { backgroundColor: colors.bgElevated },
                headerTintColor: colors.gold,
                headerTitleStyle: {
                  fontWeight: "700",
                  color: colors.text,
                },
                contentStyle: { backgroundColor: colors.bg },
              }}
            >
              <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
              <Stack.Screen
                name="auth/login"
                options={{ headerShown: false, presentation: "modal" }}
              />
              <Stack.Screen
                name="champion/[id]"
                options={{ headerShown: false }}
              />
              <Stack.Screen
                name="build/create"
                options={{
                  headerShown: true,
                  title: "Nieuwe Build",
                  presentation: "modal",
                }}
              />
              <Stack.Screen
                name="modals/champion-picker"
                options={{
                  headerShown: true,
                  title: "Kies Champion",
                  presentation: "modal",
                }}
              />
              <Stack.Screen
                name="modals/item-picker"
                options={{
                  headerShown: true,
                  title: "Kies Items",
                  presentation: "modal",
                }}
              />
              <Stack.Screen
                name="modals/rune-picker"
                options={{
                  headerShown: true,
                  title: "Kies Rune",
                  presentation: "modal",
                }}
              />
            </Stack>
          </BuildDraftProvider>
        </FavoritesProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}
