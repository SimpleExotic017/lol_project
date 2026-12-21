import React, { createContext, useContext, useState } from "react";

export interface BuildDraft {
  title: string;
  championId: string;
  championName: string;
  itemIds: string[];
  runeId: string;
  spells: [string, string];
  isPublic: boolean;
}

const DEFAULT_DRAFT: BuildDraft = {
  title: "",
  championId: "",
  championName: "",
  itemIds: [],
  runeId: "",
  spells: ["Flash", "Ignite"],
  isPublic: false,
};

interface BuildDraftContextValue {
  draft: BuildDraft;
  setTitle: (title: string) => void;
  setChampion: (championId: string, championName: string) => void;
  setItemIds: (itemIds: string[]) => void;
  setRuneId: (runeId: string) => void;
  setSpells: (spells: [string, string]) => void;
  setIsPublic: (isPublic: boolean) => void;
  resetDraft: () => void;
}

const BuildDraftContext = createContext<BuildDraftContextValue | null>(null);

export function BuildDraftProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [draft, setDraft] = useState<BuildDraft>(DEFAULT_DRAFT);

  function setTitle(title: string) {
    setDraft((prev) => ({ ...prev, title }));
  }

  function setChampion(championId: string, championName: string) {
    setDraft((prev) => ({ ...prev, championId, championName }));
  }

  function setItemIds(itemIds: string[]) {
    setDraft((prev) => ({ ...prev, itemIds: itemIds.slice(0, 6) }));
  }

  function setRuneId(runeId: string) {
    setDraft((prev) => ({ ...prev, runeId }));
  }

  function setSpells(spells: [string, string]) {
    setDraft((prev) => ({ ...prev, spells }));
  }

  function setIsPublic(isPublic: boolean) {
    setDraft((prev) => ({ ...prev, isPublic }));
  }

  function resetDraft() {
    setDraft(DEFAULT_DRAFT);
  }

  return (
    <BuildDraftContext.Provider
      value={{
        draft,
        setTitle,
        setChampion,
        setItemIds,
        setRuneId,
        setSpells,
        setIsPublic,
        resetDraft,
      }}
    >
      {children}
    </BuildDraftContext.Provider>
  );
}

export function useBuildDraft(): BuildDraftContextValue {
  const ctx = useContext(BuildDraftContext);
  if (!ctx) {
    throw new Error("useBuildDraft must be used within a BuildDraftProvider.");
  }
  return ctx;
}
