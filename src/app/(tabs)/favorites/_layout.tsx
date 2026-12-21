import { Stack } from "expo-router";

export default function FavoritesLayout() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" />
      <Stack.Screen
        name="build/[id]"
        options={{
          headerShown: true,
          title: "Favorieten",
          headerBackTitle: "Favorieten",
        }}
      />
    </Stack>
  );
}
