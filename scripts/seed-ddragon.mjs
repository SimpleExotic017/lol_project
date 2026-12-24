import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL = process.env.SUPABASE_URL?.trim();
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
const LOCALE = process.env.DDRAGON_LOCALE?.trim() || "en_US";
const CHUNK_SIZE = 200;

if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
  console.error(
    "Ontbrekende env vars: zet SUPABASE_URL en SUPABASE_SERVICE_ROLE_KEY.",
  );
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

function stripHtml(input = "") {
  return String(input)
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function mapItemCategory(item) {
  const tags = Array.isArray(item?.tags) ? item.tags : [];

  const magicTags = new Set([
    "SpellDamage",
    "Mana",
    "ManaRegen",
    "AbilityHaste",
    "CooldownReduction",
    "SpellVamp",
    "Active",
  ]);
  const defenseTags = new Set([
    "Armor",
    "SpellBlock",
    "Health",
    "HealthRegen",
    "Tenacity",
  ]);

  if (tags.some((t) => magicTags.has(t))) return "Magic";
  if (tags.some((t) => defenseTags.has(t))) return "Defense";
  return "Attack";
}

function pickBetterItem(current, candidate) {
  const currentScore =
    (current._purchasable ? 10 : 0) +
    (current._hasRecipe ? 2 : 0) +
    (current.gold_cost > 0 ? 1 : 0);
  const candidateScore =
    (candidate._purchasable ? 10 : 0) +
    (candidate._hasRecipe ? 2 : 0) +
    (candidate.gold_cost > 0 ? 1 : 0);

  if (candidateScore !== currentScore) {
    return candidateScore > currentScore ? candidate : current;
  }
  // Bij gelijke score: kies de laagste numerieke ID (vaak de originele item-ID)
  return Number(candidate.id) < Number(current.id) ? candidate : current;
}

function chunkArray(items, size) {
  const chunks = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

async function upsertInChunks(table, rows, onConflict = "id") {
  const chunks = chunkArray(rows, CHUNK_SIZE);
  let total = 0;

  for (const chunk of chunks) {
    if (chunk.length === 0) continue;
    const { error } = await supabase.from(table).upsert(chunk, { onConflict });
    if (error) {
      throw new Error(`Upsert mislukt op '${table}': ${error.message}`);
    }
    total += chunk.length;
    process.stdout.write(`\r${table}: ${total}/${rows.length}`);
  }
  console.log("");
}

async function fetchJson(url) {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} bij ophalen van ${url}`);
  }
  return res.json();
}

async function main() {
  const versions = await fetchJson(
    "https://ddragon.leagueoflegends.com/api/versions.json",
  );
  const patch = versions[0];
  const baseUrl = `https://ddragon.leagueoflegends.com/cdn/${patch}`;
  console.log(`Patch: ${patch} | Locale: ${LOCALE}`);

  // 1. Runes
  const runePaths = await fetchJson(
    `${baseUrl}/data/${LOCALE}/runesReforged.json`,
  );
  const runeRows = [];
  for (const path of runePaths) {
    for (const slot of path.slots ?? []) {
      for (const rune of slot.runes ?? []) {
        runeRows.push({
          id: String(rune.id),
          name: rune.name,
          path: path.name,
          icon_url: `https://ddragon.leagueoflegends.com/cdn/img/${rune.icon}`,
        });
      }
    }
  }
  await upsertInChunks("runes", runeRows);

  // 2. Items (alleen Summoner's Rift winkel-items, zonder Ornn/dubbele namen)
  const itemData = await fetchJson(`${baseUrl}/data/${LOCALE}/item.json`);
  const dedupedByName = new Map();

  for (const [id, item] of Object.entries(itemData.data ?? {})) {
    const goldCost = Number(item?.gold?.total ?? 0);
    const purchasable = item?.gold?.purchasable !== false;
    const onSummonersRift = item?.maps?.["11"] === true;
    const inStore = item?.inStore !== false;
    const isAllyRestricted = Boolean(item?.requiredAlly);

    if (
      !item?.name ||
      !onSummonersRift ||
      !inStore ||
      !purchasable ||
      isAllyRestricted ||
      goldCost <= 0
    ) {
      continue;
    }

    const candidate = {
      id: String(id),
      name: item.name.trim(),
      category: mapItemCategory(item),
      icon_url: `${baseUrl}/img/item/${id}.png`,
      gold_cost: goldCost,
      _purchasable: purchasable,
      _hasRecipe:
        (Array.isArray(item.from) && item.from.length > 0) ||
        (Array.isArray(item.into) && item.into.length > 0),
    };

    const key = candidate.name.toLowerCase();
    const existing = dedupedByName.get(key);
    dedupedByName.set(
      key,
      existing ? pickBetterItem(existing, candidate) : candidate,
    );
  }

  const itemRows = Array.from(dedupedByName.values()).map(
    ({ _purchasable, _hasRecipe, ...row }) => row,
  );
  await upsertInChunks("items", itemRows);

  // 3. Champions + Abilities
  const champIndex = await fetchJson(`${baseUrl}/data/${LOCALE}/champion.json`);
  const champIds = Object.keys(champIndex.data ?? {});
  const championRows = [];
  const abilityRows = [];
  const slots = ["Q", "W", "E", "R"];

  for (const champId of champIds) {
    const detailRes = await fetchJson(
      `${baseUrl}/data/${LOCALE}/champion/${champId}.json`,
    );
    const champ = detailRes.data?.[champId];
    if (!champ) continue;

    championRows.push({
      id: String(champ.id),
      name: champ.name,
      title: champ.title,
      role: mapChampionRole(champ.tags),
      lore: stripHtml(champ.lore),
      image_url: `${baseUrl}/img/champion/${champ.id}.png`,
      stats: champ.stats ?? {},
    });

    if (champ.passive) {
      abilityRows.push({
        id: `${champ.id}_P`,
        champion_id: String(champ.id),
        slot: "P",
        name: champ.passive.name,
        description: stripHtml(champ.passive.description),
        icon_url: `${baseUrl}/img/passive/${champ.passive.image?.full}`,
      });
    }

    (champ.spells ?? []).forEach((spell, idx) => {
      const slot = slots[idx] ?? `S${idx + 1}`;
      abilityRows.push({
        id: spell.id || `${champ.id}_${slot}`,
        champion_id: String(champ.id),
        slot,
        name: spell.name,
        description: stripHtml(spell.tooltip || spell.description),
        icon_url: `${baseUrl}/img/spell/${spell.image?.full}`,
      });
    });
  }

  await upsertInChunks("champions", championRows);
  await upsertInChunks("abilities", abilityRows);

  console.log("Klaar met seeden.");
}

function mapChampionRole(tags = []) {
  const list = Array.isArray(tags) ? tags : [];

  if (list.includes("Tank")) return "Tank";
  if (list.includes("Mage")) return "Mage";
  if (list.includes("Assassin")) return "Assassin";
  if (list.includes("Marksman")) return "Assassin";
  if (list.includes("Support")) return "Mage";
  if (list.includes("Fighter")) return "Tank";
  return "Tank";
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
