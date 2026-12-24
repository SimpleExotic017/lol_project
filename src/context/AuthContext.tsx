import {
  clearBiometricCredentials,
  getBiometricCredentials,
  isBiometricAvailable,
  promptBiometric,
  saveBiometricCredentials,
  saveBiometricUsername,
} from "@/lib/biometrics";
import { fetchProfile, supabase } from "@/lib/supabase";
import type { Session, User } from "@supabase/supabase-js";
import { useRouter } from "expo-router";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  isLoading: boolean;
  biometricAvailable: boolean;
  hasBiometricEnrollment: boolean;
  biometricEmail: string | null;
  biometricUsername: string | null;
  requireAuth: (redirectTo?: string) => boolean;
  signInWithBiometrics: () => Promise<boolean>;
  enableBiometricsWithCredentials: (
    email: string,
    password: string,
    username?: string,
  ) => Promise<void>;
  updateBiometricUsername: (username: string) => Promise<void>;
  disableBiometrics: () => Promise<void>;
  signOut: (options?: { clearBiometrics?: boolean }) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function resolveUserDisplayName(
  user: User,
  profileName?: string | null,
): string {
  const cleanProfile = profileName?.trim();
  if (cleanProfile && cleanProfile.toLowerCase() !== "username") {
    return cleanProfile;
  }

  const meta = (user.user_metadata ?? {}) as Record<string, any>;
  const metaName =
    meta.full_name ??
    meta.name ??
    meta.preferred_username ??
    meta.user_name ??
    user.email?.split("@")[0];

  if (typeof metaName === "string" && metaName.trim().length > 0) {
    return metaName.trim();
  }

  return "Summoner";
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [session, setSession] = useState<Session | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [hasBiometricEnrollment, setHasBiometricEnrollment] = useState(false);
  const [biometricEmail, setBiometricEmail] = useState<string | null>(null);
  const [biometricUsername, setBiometricUsername] = useState<string | null>(
    null,
  );

  const refreshBiometricState = useCallback(async () => {
    const [available, stored] = await Promise.all([
      isBiometricAvailable(),
      getBiometricCredentials(),
    ]);

    setBiometricAvailable(available);
    setHasBiometricEnrollment(Boolean(stored.email && stored.password));
    setBiometricEmail(stored.email);
    setBiometricUsername(stored.username);
  }, []);

  useEffect(() => {
    let isMounted = true;

    void refreshBiometricState();

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (isMounted) {
          setSession(data.session ?? null);
          setIsLoading(false);
        }
      })
      .catch(() => {
        if (isMounted) setIsLoading(false);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (isMounted) {
        setSession(nextSession);
        setIsLoading(false);
      }
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, [refreshBiometricState]);

  function requireAuth(redirectTo?: string): boolean {
    if (session?.user) return true;
    router.push({
      pathname: "/auth/login",
      params: redirectTo ? { redirectTo } : undefined,
    });
    return false;
  }

  async function enableBiometricsWithCredentials(
    email: string,
    password: string,
    username?: string,
  ): Promise<void> {
    const available = await isBiometricAvailable();
    if (!available) {
      throw new Error(
        "Biometrische authenticatie is niet beschikbaar of niet ingesteld op dit toestel.",
      );
    }

    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !password) {
      throw new Error(
        "E-mailadres en wachtwoord zijn nodig om vingerafdruk te koppelen.",
      );
    }

    await saveBiometricCredentials(normalizedEmail, password, username);
    await refreshBiometricState();
  }

  const updateBiometricUsername = useCallback(
    async (username: string): Promise<void> => {
      const currentSessionUser = session?.user;
      if (!currentSessionUser?.email) return;

      const stored = await getBiometricCredentials();
      if (!stored.email || !stored.password) return;

      // Alleen bijwerken als de huidige gebruiker ook echt het gekoppelde biometrische account is
      if (
        stored.email.trim().toLowerCase() !==
        currentSessionUser.email.trim().toLowerCase()
      ) {
        return;
      }

      await saveBiometricUsername(username);
      await refreshBiometricState();
    },
    [session?.user, refreshBiometricState],
  );

  async function signInWithBiometrics(): Promise<boolean> {
    const available = await isBiometricAvailable();
    if (!available) {
      throw new Error("Biometrische authenticatie is niet beschikbaar.");
    }

    const { email, password } = await getBiometricCredentials();
    if (!email || !password) {
      throw new Error(
        "Geen opgeslagen e-mail en wachtwoord gevonden voor vingerafdruk.",
      );
    }

    const verified = await promptBiometric(
      "Bevestig met vingerafdruk of Face ID om in te loggen",
    );
    if (!verified) {
      return false;
    }

    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error || !data.session) {
      throw error ?? new Error("Inloggen met e-mail en wachtwoord is mislukt.");
    }

    const remoteProfile = await fetchProfile(data.session.user.id).catch(
      () => null,
    );
    const resolvedName = resolveUserDisplayName(
      data.session.user,
      remoteProfile?.summonerName,
    );
    await saveBiometricUsername(resolvedName);

    setSession(data.session);
    await refreshBiometricState();
    return true;
  }

  async function disableBiometrics(): Promise<void> {
    await clearBiometricCredentials();
    await refreshBiometricState();
  }

  async function signOut(options?: { clearBiometrics?: boolean }) {
    await supabase.auth.signOut();
    if (options?.clearBiometrics) {
      await clearBiometricCredentials();
      await refreshBiometricState();
    }
  }

  return (
    <AuthContext.Provider
      value={{
        session,
        user: session?.user ?? null,
        isLoading,
        biometricAvailable,
        hasBiometricEnrollment,
        biometricEmail,
        biometricUsername,
        requireAuth,
        signInWithBiometrics,
        enableBiometricsWithCredentials,
        updateBiometricUsername,
        disableBiometrics,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider.");
  }
  return ctx;
}
