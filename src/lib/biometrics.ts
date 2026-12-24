import * as LocalAuthentication from "expo-local-authentication";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

const EMAIL_KEY = "hextech_biometric_email";
const PASSWORD_KEY = "hextech_biometric_password";
const USERNAME_KEY = "hextech_biometric_username";

export interface StoredBiometricCredentials {
  email: string | null;
  password: string | null;
  username: string | null;
}

export async function isBiometricAvailable(): Promise<boolean> {
  if (Platform.OS === "web") return false;

  const hasHardware = await LocalAuthentication.hasHardwareAsync();
  if (!hasHardware) return false;

  return LocalAuthentication.isEnrolledAsync();
}

export async function promptBiometric(
  promptMessage = "Log in met vingerafdruk of Face ID",
): Promise<boolean> {
  if (Platform.OS === "web") return false;

  const result = await LocalAuthentication.authenticateAsync({
    promptMessage,
    cancelLabel: "Annuleren",
    disableDeviceFallback: false,
  });

  return result.success;
}

export async function saveBiometricCredentials(
  email: string,
  password: string,
  username?: string,
): Promise<void> {
  if (Platform.OS === "web") return;

  const options: SecureStore.SecureStoreOptions = {
    keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
  };

  const tasks: Promise<void>[] = [
    SecureStore.setItemAsync(EMAIL_KEY, email.trim().toLowerCase(), options),
    SecureStore.setItemAsync(PASSWORD_KEY, password, options),
  ];

  if (username && username.trim().length > 0) {
    tasks.push(
      SecureStore.setItemAsync(USERNAME_KEY, username.trim(), options),
    );
  }

  await Promise.all(tasks);
}

export async function saveBiometricUsername(username: string): Promise<void> {
  if (Platform.OS === "web") return;
  const trimmed = username.trim();
  if (!trimmed) return;

  await SecureStore.setItemAsync(USERNAME_KEY, trimmed, {
    keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
  });
}

export async function getBiometricCredentials(): Promise<StoredBiometricCredentials> {
  if (Platform.OS === "web") {
    return { email: null, password: null, username: null };
  }

  const [email, password, username] = await Promise.all([
    SecureStore.getItemAsync(EMAIL_KEY),
    SecureStore.getItemAsync(PASSWORD_KEY),
    SecureStore.getItemAsync(USERNAME_KEY),
  ]);

  return { email, password, username };
}

export async function clearBiometricCredentials(): Promise<void> {
  if (Platform.OS === "web") return;

  await Promise.all([
    SecureStore.deleteItemAsync(EMAIL_KEY),
    SecureStore.deleteItemAsync(PASSWORD_KEY),
    SecureStore.deleteItemAsync(USERNAME_KEY),
  ]);
}
