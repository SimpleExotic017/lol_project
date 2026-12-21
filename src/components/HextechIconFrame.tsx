import { HextechTheme } from "@/constants/theme";
import React from "react";
import {
  Image,
  StyleSheet,
  View,
  type ImageStyle,
  type StyleProp,
} from "react-native";

const { colors } = HextechTheme;

interface Props {
  uri?: string | null;
  size?: number;
  accent?: "gold" | "cyan";
  rounded?: boolean;
  imageStyle?: StyleProp<ImageStyle>;
  fallback?: React.ReactNode;
}

export function HextechIconFrame({
  uri,
  size = 44,
  accent = "gold",
  rounded = false,
  imageStyle,
  fallback,
}: Props) {
  const borderColor = accent === "cyan" ? colors.cyan : colors.borderGold;
  const radius = rounded ? size / 2 : 8;

  return (
    <View
      style={[
        styles.frame,
        {
          width: size,
          height: size,
          borderRadius: radius,
          borderColor,
        },
      ]}
    >
      {uri ? (
        <Image
          source={{ uri }}
          style={[
            {
              width: size - 4,
              height: size - 4,
              borderRadius: Math.max(0, radius - 2),
            },
            imageStyle,
          ]}
        />
      ) : (
        fallback
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    borderWidth: 1.5,
    backgroundColor: colors.bgElevated,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
});
