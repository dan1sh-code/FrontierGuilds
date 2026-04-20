import {
  ENEMY_DEFS,
  ITEM_ORDER,
  PROFESSION_ORDER,
  PROFESSIONS,
  QUEST_ORDER,
  RECIPE_DEFS,
  SKILL_ORDER,
} from "../data/catalog.js";
import { ENEMY_SPAWNS, NODE_SPAWNS, NPC_SPAWNS, PLAYER_SPAWN } from "../data/world.js";
import { capRecordValues } from "./utils.js";

export const SAVE_VERSION = 2;

function createInventory(professionId) {
  const inventory = ITEM_ORDER.reduce((accumulator, itemId) => {
    accumulator[itemId] = 0;
    return accumulator;
  }, {});

  Object.entries(PROFESSIONS[professionId].startItems).forEach(([itemId, quantity]) => {
    inventory[itemId] = quantity;
  });

  return inventory;
}

function createSkills() {
  return SKILL_ORDER.reduce((accumulator, skillId) => {
    accumulator[skillId] = { xp: 0 };
    return accumulator;
  }, {});
}

function createUnlockedRecipes() {
  return Object.values(RECIPE_DEFS)
    .filter((recipe) => recipe.unlockByDefault)
    .map((recipe) => recipe.id);
}

function createNodes() {
  return NODE_SPAWNS.map((spawn, index) => ({
    instanceId: `node-${index}`,
    typeId: spawn.typeId,
    x: spawn.x,
    y: spawn.y,
    availableAt: 0,
  }));
}

function createEnemies() {
  return ENEMY_SPAWNS.map((spawn, index) => ({
    instanceId: `enemy-${index}`,
    typeId: spawn.typeId,
    x: spawn.x,
    y: spawn.y,
    homeX: spawn.x,
    homeY: spawn.y,
    hp: ENEMY_DEFS[spawn.typeId].maxHp,
    alive: true,
    respawnAt: 0,
    attackReadyAt: 0,
    wanderSeed: index * 0.91,
  }));
}

function createNpcs() {
  return NPC_SPAWNS.map((spawn) => ({
    npcId: spawn.npcId,
    x: spawn.x,
    y: spawn.y,
  }));
}

export function createGameState(professionId) {
  if (!PROFESSIONS[professionId]) {
    throw new Error(`Profesi tidak dikenal: ${professionId}`);
  }

  const profession = PROFESSIONS[professionId];

  return {
    version: SAVE_VERSION,
    gold: 20,
    day: 1,
    seasonIndex: 0,
    weatherId: "clear",
    storyComplete: false,
    worldTimeMs: 0,
    worldState: {
      guildTier: 0,
      farmRestored: false,
      forgeOnline: false,
      forestSafe: false,
      clinicEmpowered: false,
      minePurified: false,
    },
    player: {
      professionId,
      name: "Frontier Warden",
      x: PLAYER_SPAWN.x,
      y: PLAYER_SPAWN.y,
      radius: 22,
      hp: profession.startStats.maxHp,
      maxHp: profession.startStats.maxHp,
      stamina: profession.startStats.maxStamina,
      maxStamina: profession.startStats.maxStamina,
      attack: profession.startStats.attack,
      speed: profession.startStats.speed,
      shield: 0,
      facingX: 1,
      facingY: 0,
      attackReadyAt: 0,
      skillReadyAt: 0,
      attackBuff: 0,
      weaponName: "Guild Blade",
      toolName: "Frontier Kit",
      accessoryName: "Guild Token",
      skillPower: 0,
      charmEquipped: false,
      rainproof: false,
    },
    inventory: createInventory(professionId),
    skills: createSkills(),
    unlockedRecipes: createUnlockedRecipes(),
    nodes: createNodes(),
    enemies: createEnemies(),
    npcs: createNpcs(),
    stats: {
      defeated: {},
      crafted: {},
    },
    quests: {
      activeQuestId: QUEST_ORDER[0],
      completedIds: [],
    },
  };
}

function mergeById(defaultItems, loadedItems, idKey) {
  const loadedMap = new Map((loadedItems || []).map((item) => [item[idKey], item]));
  return defaultItems.map((item) => ({
    ...item,
    ...(loadedMap.get(item[idKey]) || {}),
  }));
}

export function normalizeLoadedState(rawState) {
  if (!rawState || !PROFESSION_ORDER.includes(rawState?.player?.professionId)) {
    return null;
  }

  const base = createGameState(rawState.player.professionId);

  if (rawState.version !== SAVE_VERSION) {
    return null;
  }

  const merged = {
    ...base,
    gold: Math.max(0, Number(rawState.gold ?? base.gold)),
    day: Math.max(1, Number(rawState.day ?? base.day)),
    seasonIndex: Math.max(0, Number(rawState.seasonIndex ?? base.seasonIndex)),
    weatherId: String(rawState.weatherId ?? base.weatherId),
    storyComplete: Boolean(rawState.storyComplete),
    worldTimeMs: Math.max(0, Number(rawState.worldTimeMs ?? 0)),
    worldState: {
      ...base.worldState,
      ...(rawState.worldState || {}),
    },
    inventory: capRecordValues(rawState.inventory, ITEM_ORDER),
    skills: SKILL_ORDER.reduce((accumulator, skillId) => {
      accumulator[skillId] = {
        xp: Math.max(0, Number(rawState.skills?.[skillId]?.xp || 0)),
      };
      return accumulator;
    }, {}),
    unlockedRecipes: (rawState.unlockedRecipes || []).filter((recipeId) => RECIPE_DEFS[recipeId]),
    stats: {
      defeated: rawState.stats?.defeated || {},
      crafted: rawState.stats?.crafted || {},
    },
    quests: {
      activeQuestId: rawState.quests?.activeQuestId || base.quests.activeQuestId,
      completedIds: Array.isArray(rawState.quests?.completedIds) ? rawState.quests.completedIds : [],
    },
  };

  merged.player = {
    ...base.player,
    ...rawState.player,
    professionId: rawState.player.professionId,
    x: Number(rawState.player?.x ?? base.player.x),
    y: Number(rawState.player?.y ?? base.player.y),
    hp: Math.max(1, Number(rawState.player?.hp ?? base.player.hp)),
    maxHp: Math.max(base.player.maxHp, Number(rawState.player?.maxHp ?? base.player.maxHp)),
    stamina: Math.max(0, Number(rawState.player?.stamina ?? base.player.stamina)),
    maxStamina: Math.max(base.player.maxStamina, Number(rawState.player?.maxStamina ?? base.player.maxStamina)),
    attack: Math.max(1, Number(rawState.player?.attack ?? base.player.attack)),
    speed: Math.max(120, Number(rawState.player?.speed ?? base.player.speed)),
    shield: Math.max(0, Number(rawState.player?.shield ?? 0)),
    attackReadyAt: 0,
    skillReadyAt: Math.max(0, Number(rawState.player?.skillReadyAt ?? 0)),
    attackBuff: Math.max(0, Number(rawState.player?.attackBuff ?? 0)),
    skillPower: Math.max(0, Number(rawState.player?.skillPower ?? 0)),
    charmEquipped: Boolean(rawState.player?.charmEquipped),
    toolName: String(rawState.player?.toolName ?? base.player.toolName),
    accessoryName: String(rawState.player?.accessoryName ?? base.player.accessoryName),
    rainproof: Boolean(rawState.player?.rainproof),
  };

  merged.nodes = mergeById(base.nodes, rawState.nodes, "instanceId").map((node) => ({
    ...node,
    availableAt: Math.max(0, Number(node.availableAt || 0)),
  }));

  merged.enemies = mergeById(base.enemies, rawState.enemies, "instanceId").map((enemy) => ({
    ...enemy,
    hp: Math.max(0, Number(enemy.hp || 0)),
    alive: Boolean(enemy.alive),
    respawnAt: Math.max(0, Number(enemy.respawnAt || 0)),
    attackReadyAt: Math.max(0, Number(enemy.attackReadyAt || 0)),
  }));

  merged.npcs = base.npcs;

  if (!merged.unlockedRecipes.length) {
    merged.unlockedRecipes = createUnlockedRecipes();
  }

  return merged;
}
