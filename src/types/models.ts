export type RunePath =
  | "Precision"
  | "Domination"
  | "Sorcery"
  | "Resolve"
  | "Inspiration";

export interface Item {
  id: string;
  name: string;
  category: string;
  goldCost: number;
  iconUrl: string;
  statsSummary?: string;
}

export interface Rune {
  id: string;
  name: string;
  path: RunePath;
  iconUrl: string;
}

export interface Champion {
  id: string;
  name: string;
  title: string;
  role: string;
  imageUrl: string;
}

export interface Build {
  id: string;
  title: string;
  championId: string;
  championName: string;
  isPublic: boolean;
  itemIds: string[];
  runeId: string;
  spells: [string, string];
  authorId?: string;
  authorName?: string;
  createdAt?: string;
}

export interface Profile {
  id: string;
  summonerName: string;
  region: string;
  avatarUri?: string;
  biometricsEnabled: boolean;
  notificationsEnabled: boolean;
  darkModeEnabled: boolean;
}