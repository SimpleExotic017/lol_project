import { Stack } from "expo-router";

export default function BuildsLayout() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" />
      <Stack.Screen
        name="build/[id]"
        options={{
          headerShown: false,
          title: "Community Builds",
          headerBackTitle: "Community Builds",
        }}
      />
    </Stack>
  );
}
