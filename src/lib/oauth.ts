import Constants from "expo-constants";
import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import { Platform } from "react-native";
import { supabase } from "./supabase";

WebBrowser.maybeCompleteAuthSession();

export type OAuthProviderName = "google" | "discord";

function getWebRedirectUri(): string {
  if (typeof window !== "undefined" && window.location?.origin) {
    return `${window.location.origin}/auth/callback`;
  }
  return "exp://192.168.200.192:8081/auth/callback";
}

function getNativeRedirectUri(): string {
  const hostUri = Constants.expoConfig?.hostUri;
  if (hostUri) {
    return `exp://${hostUri}/auth/callback`;
  }
  return Linking.createURL("auth/callback", { scheme: "exp" });
}

export async function signInWithOAuthProvider(
  provider: OAuthProviderName,
): Promise<boolean> {
  if (Platform.OS === "web") {
    const redirectTo = getWebRedirectUri();
    const { error } = await supabase.auth.signInWithOAuth({
      provider,
      options: {
        redirectTo,
        skipBrowserRedirect: false,
      },
    });
    if (error) {
      throw error;
    }
    return true;
  }

  const redirectTo = getNativeRedirectUri();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider,
    options: {
      redirectTo,
      skipBrowserRedirect: true,
    },
  });

  if (error || !data?.url) {
    throw error ?? new Error("Geen OAuth-URL ontvangen van Supabase.");
  }

  const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (result.type !== "success" || !result.url) {
    return false;
  }

  const normalizedUrl = result.url.replace(
    /^http:\/\/localhost(?::\d+)?/i,
    redirectTo.replace(/\/auth\/callback$/, ""),
  );
  const parsedUrl = new URL(normalizedUrl);

  const oauthError =
    parsedUrl.searchParams.get("error_description") ??
    parsedUrl.searchParams.get("error");
  if (oauthError) {
    throw new Error(decodeURIComponent(oauthError));
  }

  const code = parsedUrl.searchParams.get("code");
  if (code) {
    const { error: exchangeError } =
      await supabase.auth.exchangeCodeForSession(code);
    if (exchangeError) {
      throw exchangeError;
    }
    return true;
  }

  const hashParams = new URLSearchParams(parsedUrl.hash.replace(/^#/, ""));
  const access_token = hashParams.get("access_token");
  const refresh_token = hashParams.get("refresh_token");

  if (access_token && refresh_token) {
    const { error: sessionError } = await supabase.auth.setSession({
      access_token,
      refresh_token,
    });
    if (sessionError) {
      throw sessionError;
    }
    return true;
  }

  return false;
}
