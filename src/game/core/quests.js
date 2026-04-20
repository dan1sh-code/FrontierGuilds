import { ITEM_DEFS, NPC_DEFS, QUEST_DEFS, QUEST_ORDER } from "../data/catalog.js";

function ensureRecord(record, key) {
  record[key] = Math.max(0, Number(record[key] || 0));
  return record[key];
}

export function getActiveQuest(state) {
  return state?.quests?.activeQuestId ? QUEST_DEFS[state.quests.activeQuestId] : null;
}

export function getQuestIndex(questId) {
  return QUEST_ORDER.indexOf(questId);
}

export function isQuestCompleted(state, questId) {
  return state.quests.completedIds.includes(questId);
}

export function getSkillLevelFromXp(xp) {
  return 1 + Math.floor(Math.sqrt(Math.max(0, xp) / 45));
}

export function getObjectiveProgress(state, objective) {
  if (objective.type === "turnInItem") {
    return Math.min(objective.quantity, Number(state.inventory[objective.itemId] || 0));
  }

  if (objective.type === "craftedItem") {
    return Math.min(objective.quantity, Number(state.stats.crafted[objective.itemId] || 0));
  }

  if (objective.type === "defeat") {
    return Math.min(objective.quantity, Number(state.stats.defeated[objective.enemyType] || 0));
  }

  return 0;
}

export function isObjectiveComplete(state, objective) {
  return getObjectiveProgress(state, objective) >= objective.quantity;
}

export function isActiveQuestReady(state) {
  const quest = getActiveQuest(state);
  return Boolean(quest && quest.objectives.every((objective) => isObjectiveComplete(state, objective)));
}

export function recordCraft(state, itemId, quantity = 1) {
  ensureRecord(state.stats.crafted, itemId);
  state.stats.crafted[itemId] += quantity;
}

export function recordDefeat(state, enemyType, quantity = 1) {
  ensureRecord(state.stats.defeated, enemyType);
  state.stats.defeated[enemyType] += quantity;
}

export function startQuest(state, questId) {
  const quest = QUEST_DEFS[questId];
  if (!quest || isQuestCompleted(state, questId)) {
    return null;
  }

  state.quests.activeQuestId = questId;
  (quest.unlockOnStart || []).forEach((recipeId) => {
    if (!state.unlockedRecipes.includes(recipeId)) {
      state.unlockedRecipes.push(recipeId);
    }
  });
  return quest;
}

export function applySkillXp(state, rewards = {}) {
  Object.entries(rewards).forEach(([skillId, amount]) => {
    if (!state.skills[skillId]) {
      return;
    }
    state.skills[skillId].xp += amount;
  });
}

export function awardItems(state, items = {}) {
  Object.entries(items).forEach(([itemId, quantity]) => {
    state.inventory[itemId] = Math.max(0, Number(state.inventory[itemId] || 0)) + quantity;

    if (itemId === "ironBlade") {
      state.player.weaponName = "Iron Blade";
      state.player.attack += 2;
    }

    if (itemId === "steelBlade") {
      state.player.weaponName = "Steel Blade";
      state.player.attack += 4;
    }

    if (itemId === "travelerBow") {
      state.player.weaponName = "Traveler Bow";
      state.player.attack += 3;
      state.player.speed += 4;
    }

    if (itemId === "fieldHoe") {
      state.player.toolName = "Field Hoe";
      state.player.speed += 2;
    }

    if (itemId === "dawnSickle") {
      state.player.toolName = "Dawn Sickle";
      state.player.speed += 3;
    }

    if (itemId === "smithHammer") {
      state.player.toolName = "Smith Hammer";
      state.player.attack += 1;
    }

    if (itemId === "rainCloak") {
      state.player.accessoryName = "Rain Cloak";
      state.player.rainproof = true;
    }

    if (itemId === "herbalSatchel") {
      state.player.accessoryName = "Herbal Satchel";
      state.player.skillPower += 1;
    }

    if (itemId === "stormLantern") {
      state.player.accessoryName = "Storm Lantern";
      state.player.skillPower += 1;
      state.player.maxStamina += 4;
      state.player.stamina += 4;
    }

    if (itemId === "frontierCharm") {
      state.player.charmEquipped = true;
      state.player.accessoryName = "Frontier Charm";
    }
  });
}

export function tryCompleteQuestAtNpc(state, npcId) {
  const quest = getActiveQuest(state);
  if (!quest || quest.turnInId !== npcId || !isActiveQuestReady(state)) {
    return null;
  }

  quest.objectives.forEach((objective) => {
    if (objective.type === "turnInItem") {
      state.inventory[objective.itemId] -= objective.quantity;
    }
  });

  state.quests.completedIds.push(quest.id);
  state.quests.activeQuestId = null;

  state.gold += quest.rewards?.gold || 0;
  awardItems(state, quest.rewards?.items);
  applySkillXp(state, quest.rewards?.skillXp);

  Object.entries(quest.rewards?.permanent || {}).forEach(([key, value]) => {
    if (key === "attack") {
      state.player.attack += value;
    }

    if (key === "maxHp") {
      state.player.maxHp += value;
      state.player.hp += value;
    }

    if (key === "maxStamina") {
      state.player.maxStamina += value;
      state.player.stamina += value;
    }

    if (key === "skillPower") {
      state.player.skillPower += value;
    }
  });

  (quest.rewards?.unlockRecipes || []).forEach((recipeId) => {
    if (!state.unlockedRecipes.includes(recipeId)) {
      state.unlockedRecipes.push(recipeId);
    }
  });

  if (quest.rewards?.storyComplete) {
    state.storyComplete = true;
  }

  if (quest.id === "guild_charter") {
    state.worldState.guildTier = Math.max(state.worldState.guildTier, 1);
    state.worldState.farmRestored = true;
  }

  if (quest.id === "forge_the_path") {
    state.worldState.guildTier = Math.max(state.worldState.guildTier, 2);
    state.worldState.forgeOnline = true;
  }

  if (quest.id === "predators_at_dusk") {
    state.worldState.guildTier = Math.max(state.worldState.guildTier, 3);
    state.worldState.forestSafe = true;
  }

  if (quest.id === "tonic_for_the_rift") {
    state.worldState.clinicEmpowered = true;
  }

  if (quest.id === "heart_of_the_mine") {
    state.worldState.guildTier = Math.max(state.worldState.guildTier, 4);
    state.worldState.minePurified = true;
  }

  const nextQuestId = QUEST_ORDER[getQuestIndex(quest.id) + 1] || null;
  if (nextQuestId) {
    startQuest(state, nextQuestId);
  }

  return quest;
}

export function buildNpcDialogue(state, npcId) {
  const npc = NPC_DEFS[npcId];
  const quest = getActiveQuest(state);
  const ready = isActiveQuestReady(state);

  let title = `${npc.name} - ${npc.role}`;
  let body = npc.greeting;
  const actions = [{ id: "close", label: "Tutup", kind: "secondary" }];

  if (quest && quest.giverId === npcId) {
    body = `${quest.intro}\n\n${quest.progressText}`;
  }

  if (quest && quest.turnInId === npcId) {
    body = ready ? quest.completionText : quest.progressText;
  }

  if (!quest && state.storyComplete && npcId === "rowan") {
    title = "Elder Rowan - Guild Master";
    body = "Frontier kembali bernapas. Nama dan jejakmu sudah jadi bagian dari sejarah guild.";
  }

  if (!quest && !state.storyComplete) {
    body = npc.idleHint;
  }

  return {
    npcId,
    npcName: npc.name,
    title,
    body,
    actions,
  };
}

export function getQuestTurnInHint(state) {
  const quest = getActiveQuest(state);
  if (!quest) {
    return null;
  }
  return NPC_DEFS[quest.turnInId];
}

export function getItemLabel(itemId) {
  return ITEM_DEFS[itemId]?.label || itemId;
}
