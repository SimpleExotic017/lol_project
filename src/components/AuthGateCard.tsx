import { HextechTheme } from "@/constants/theme";
import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleSheet, Text, View } from "react-native";

const { colors, radius } = HextechTheme;

type AuthGateCardProps = {
  title?: string;
  description: string;
  buttonLabel?: string;
  onPressLogin: () => void;
};

export function AuthGateCard({
  title = "Account vereist",
  description,
  buttonLabel = "Inloggen",
  onPressLogin,
}: AuthGateCardProps) {
  return (
    <View style={styles.wrapper}>
      <View style={styles.card}>
        <View style={styles.iconBadge}>
          <Ionicons name="lock-closed-outline" size={24} color={colors.gold} />
        </View>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.description}>{description}</Text>
        <Pressable
          style={({ pressed }) => [styles.button, pressed && styles.pressed]}
          onPress={onPressLogin}
        >
          <Text style={styles.buttonText}>{buttonLabel}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    flex: 1,
    justifyContent: "center",
    paddingVertical: 24,
  },
  card: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.borderGold,
    borderRadius: radius.md,
    padding: 24,
    alignItems: "center",
    gap: 10,
  },
  iconBadge: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.bgElevated,
    borderWidth: 1,
    borderColor: colors.borderGold,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 2,
  },
  title: {
    fontSize: 17,
    fontWeight: "800",
    letterSpacing: 0.6,
    color: colors.gold,
    textAlign: "center",
  },
  description: {
    fontSize: 13,
    lineHeight: 19,
    color: colors.textSecondary,
    textAlign: "center",
  },
  button: {
    width: "100%",
    backgroundColor: colors.cyan,
    borderRadius: radius.md,
    paddingVertical: 12,
    paddingHorizontal: 24,
    alignItems: "center",
    marginTop: 6,
  },
  buttonText: {
    color: colors.textDark,
    fontWeight: "800",
    fontSize: 14,
  },
  pressed: {
    opacity: 0.85,
  },
});
