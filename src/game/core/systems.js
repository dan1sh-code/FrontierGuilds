import {
  ENEMY_DEFS,
  ITEM_DEFS,
  NODE_DEFS,
  NPC_DEFS,
  PROFESSIONS,
  RECIPE_DEFS,
  SKILL_DEFS,
} from "../data/catalog.js";
import { AREAS, PLAYER_SPAWN, SEASONS, WEATHER_DEFS, WORLD_HEIGHT, WORLD_WIDTH } from "../data/world.js";
import {
  buildNpcDialogue,
  getActiveQuest,
  getItemLabel,
  getQuestTurnInHint,
  isActiveQuestReady,
  getSkillLevelFromXp,
  recordCraft,
  recordDefeat,
  tryCompleteQuestAtNpc,
} from "./quests.js";
import { clamp, distance, normalize, randomInt, round } from "./utils.js";

function prettifyQuestId(questId) {
  return questId
    .split("_")
    .join(" ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function chooseDailyWeather(seasonIndex) {
  const season = SEASONS[seasonIndex] || SEASONS[0];
  const pool = season.weatherPool || ["clear"];
  return pool[Math.floor(Math.random() * pool.length)];
}

function createMessage(text, tone = "warn") {
  return {
    id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
    text,
    tone,
    ttl: 3.8,
    maxTtl: 3.8,
  };
}

function createEffect(type, x, y, extras = {}) {
  return {
    id: `${type}-${Date.now()}-${Math.random().toString(16).slice(2)}`,
    type,
    x,
    y,
    ttl: extras.ttl || 0.42,
    maxTtl: extras.ttl || 0.42,
    ...extras,
  };
}

function isGameplayBlocked(state, runtime) {
  return !state || runtime.dialogue || state.player.hp <= 0;
}

function getProfession(state) {
  return PROFESSIONS[state.player.professionId];
}

export function getCurrentSeason(state) {
  return SEASONS[state.seasonIndex] || SEASONS[0];
}

export function getCurrentWeather(state) {
  return WEATHER_DEFS[state.weatherId] || WEATHER_DEFS.clear;
}

function getNodeDef(node) {
  return NODE_DEFS[node.typeId];
}

function getEnemyDef(enemy) {
  return ENEMY_DEFS[enemy.typeId];
}

function clampVitals(state) {
  state.player.hp = clamp(state.player.hp, 0, state.player.maxHp);
  state.player.stamina = clamp(state.player.stamina, 0, state.player.maxStamina);
  state.player.shield = Math.max(0, state.player.shield);
}

function getMovementFactor(state) {
  const weather = getCurrentWeather(state);
  if (state.player.rainproof && ["rain", "storm", "drizzle"].includes(weather.id)) {
    return Math.max(0.98, weather.movementFactor);
  }
  return weather.movementFactor;
}

function getEnemyWeatherDamage(state, enemyDamage) {
  return Math.round(enemyDamage * getCurrentWeather(state).enemyDamageFactor);
}

function maybeLevelUpSkill(state, runtime, skillId, previousXp) {
  const previousLevel = getSkillLevelFromXp(previousXp);
  const nextLevel = getSkillLevelFromXp(state.skills[skillId].xp);

  if (nextLevel > previousLevel) {
    queueMessage(runtime, `${SKILL_DEFS[skillId].label} naik ke level ${nextLevel}.`, "good");
  }
}

function grantSkillXp(state, runtime, skillId, amount) {
  if (!state.skills[skillId] || amount <= 0) {
    return;
  }
  const previousXp = state.skills[skillId].xp;
  state.skills[skillId].xp += amount;
  maybeLevelUpSkill(state, runtime, skillId, previousXp);
}

function grantSkillXpBatch(state, runtime, payload = {}) {
  Object.entries(payload).forEach(([skillId, amount]) => grantSkillXp(state, runtime, skillId, amount));
}

function addInventory(state, itemId, quantity) {
  state.inventory[itemId] = Math.max(0, Number(state.inventory[itemId] || 0)) + quantity;
}

function spendInventory(state, itemId, quantity) {
  if ((state.inventory[itemId] || 0) < quantity) {
    return false;
  }
  state.inventory[itemId] -= quantity;
  return true;
}

function getAttackRange(state) {
  const combatLevel = getSkillLevelFromXp(state.skills.combat.xp);
  const hunterBonus = state.player.professionId === "hunter" ? 20 : 0;
  return 74 + combatLevel * 2 + hunterBonus;
}

function getSkillCooldownMs(state) {
  const profession = getProfession(state);
  const charmFactor = state.player.charmEquipped ? 0.9 : 1;
  return profession.skillCooldownMs * charmFactor;
}

function damagePlayer(state, runtime, amount) {
  let remaining = amount;

  if (state.player.shield > 0) {
    const absorbed = Math.min(state.player.shield, remaining);
    state.player.shield -= absorbed;
    remaining -= absorbed;
  }

  if (remaining > 0) {
    state.player.hp -= remaining;
  }

  clampVitals(state);
  runtime.effects.push(createEffect("hurt", state.player.x, state.player.y, { ttl: 0.26, amount }));

  if (state.player.hp <= 0) {
    queueMessage(runtime, "Kamu tumbang. Respawn untuk lanjut bertualang.", "risk");
  }
}

function awardEnemyLoot(state, runtime, enemyDef) {
  const professionId = state.player.professionId;
  const drops = [];

  enemyDef.loot.forEach((loot) => {
    if (Math.random() > loot.chance) {
      return;
    }

    let quantity = randomInt(loot.min, loot.max);

    if (professionId === "hunter" && (loot.itemId === "meat" || loot.itemId === "hide") && Math.random() < 0.35) {
      quantity += 1;
    }

    addInventory(state, loot.itemId, quantity);
    drops.push(`${getItemLabel(loot.itemId)} x${quantity}`);
  });

  if (drops.length) {
    queueMessage(runtime, `Loot didapat: ${drops.join(", ")}.`, "good");
  }
}

function handleEnemyDefeat(state, runtime, enemy, now) {
  const enemyDef = getEnemyDef(enemy);
  enemy.alive = false;
  enemy.hp = 0;
  enemy.respawnAt = enemyDef.boss ? Number.POSITIVE_INFINITY : now + enemyDef.respawnMs;
  enemy.attackReadyAt = 0;

  state.gold += enemyDef.boss ? 80 : randomInt(4, 9);
  recordDefeat(state, enemy.typeId, 1);
  awardEnemyLoot(state, runtime, enemyDef);
  grantSkillXpBatch(state, runtime, enemyDef.xp);
  runtime.effects.push(createEffect("burst", enemy.x, enemy.y, { ttl: 0.5, radius: enemyDef.radius * 2, color: enemyDef.color }));
  queueMessage(runtime, `${enemyDef.label} tumbang.`, enemyDef.boss ? "good" : "warn");
}

function damageEnemy(state, runtime, enemy, damage, now) {
  if (!enemy.alive) {
    return false;
  }

  enemy.hp -= damage;
  runtime.effects.push(createEffect("hit", enemy.x, enemy.y, { ttl: 0.22, amount: damage }));

  if (enemy.hp <= 0) {
    handleEnemyDefeat(state, runtime, enemy, now);
    return true;
  }

  return false;
}

function getCandidateTarget(state, now) {
  const player = state.player;
  let best = null;

  state.npcs.forEach((npc) => {
    const npcDef = NPC_DEFS[npc.npcId];
    const dist = distance(player.x, player.y, npc.x, npc.y);
    if (dist <= 74 && (!best || dist < best.distance)) {
      best = {
        type: "npc",
        id: npc.npcId,
        x: npc.x,
        y: npc.y,
        distance: dist,
        hint: `Tekan E untuk bicara dengan ${npcDef.name}.`,
      };
    }
  });

  state.nodes.forEach((node) => {
    const def = getNodeDef(node);
    const dist = distance(player.x, player.y, node.x, node.y);
    if (dist <= 74 && (!best || dist < best.distance)) {
      const seconds = Math.max(0, (node.availableAt - now) / 1000);
      best = {
        type: "node",
        id: node.instanceId,
        x: node.x,
        y: node.y,
        distance: dist,
        hint: node.availableAt > now ? `${def.label} siap lagi dalam ${round(seconds, 1)} detik.` : `Tekan E untuk ${def.hint.toLowerCase()}.`,
      };
    }
  });

  return best;
}

function getNearestEnemy(state, maxDistance = 99999) {
  let best = null;

  state.enemies.forEach((enemy) => {
    if (!enemy.alive) {
      return;
    }

    const dist = distance(state.player.x, state.player.y, enemy.x, enemy.y);
    if (dist <= maxDistance && (!best || dist < best.distance)) {
      best = { enemy, distance: dist };
    }
  });

  return best;
}

function gatherNode(state, runtime, node, now) {
  const def = getNodeDef(node);
  const professionId = state.player.professionId;
  const weather = getCurrentWeather(state);
  const season = getCurrentSeason(state);

  if (node.availableAt > now) {
    queueMessage(runtime, `${def.label} masih belum siap.`, "warn");
    return false;
  }

  if (state.player.stamina < def.staminaCost) {
    queueMessage(runtime, "Stamina kurang untuk melakukan gathering.", "risk");
    return false;
  }

  state.player.stamina -= def.staminaCost;
  node.availableAt = now + def.respawnMs;

  const drops = [];

  def.drops.forEach((drop) => {
    let quantity = randomInt(drop.min, drop.max);

    if (professionId === "farmer" && def.gatherSkill === "farming") {
      quantity += 1;
    }

    if (professionId === "rancher" && def.gatherSkill === "ranching") {
      quantity += 1;
    }

    if (professionId === "miner" && def.gatherSkill === "mining" && Math.random() < 0.55) {
      quantity += 1;
    }

    if (def.tags?.includes("crop")) {
      quantity += Math.max(0, season.cropBonus) + Math.max(0, weather.cropBonus);
      if (state.player.toolName === "Field Hoe") {
        quantity += 1;
      }
    }

    if (def.tags?.includes("herb")) {
      quantity += Math.max(0, season.herbBonus) + Math.max(0, weather.herbBonus);
      if (state.player.toolName === "Dawn Sickle") {
        quantity += 1;
      }
      if (state.player.accessoryName === "Herbal Satchel") {
        quantity += 1;
      }
    }

    if (def.gatherSkill === "mining" && state.player.toolName === "Smith Hammer" && Math.random() < 0.5) {
      quantity += 1;
    }

    addInventory(state, drop.itemId, quantity);
    drops.push(`${getItemLabel(drop.itemId)} x${quantity}`);
  });

  grantSkillXp(state, runtime, def.gatherSkill, 14);
  state.player.hp = clamp(state.player.hp + (professionId === "farmer" ? 2 : 0), 0, state.player.maxHp);
  runtime.effects.push(createEffect("gather", node.x, node.y, { ttl: 0.44, radius: def.radius * 1.6, color: def.color }));
  queueMessage(runtime, `${def.label}: ${drops.join(", ")}.`, "good");
  clampVitals(state);
  return true;
}

function runFarmerSkill(state, runtime, now) {
  const farmingLevel = getSkillLevelFromXp(state.skills.farming.xp);
  const combatLevel = getSkillLevelFromXp(state.skills.combat.xp);
  const heal = 12 + farmingLevel * 2 + state.player.skillPower * 3;
  const damage = state.player.attack + 12 + combatLevel * 2 + state.player.skillPower * 2;
  const radius = 98;

  state.player.hp = clamp(state.player.hp + heal, 0, state.player.maxHp);
  let hits = 0;

  state.enemies.forEach((enemy) => {
    if (!enemy.alive || distance(state.player.x, state.player.y, enemy.x, enemy.y) > radius) {
      return;
    }
    hits += 1;
    damageEnemy(state, runtime, enemy, damage, now);
  });

  runtime.effects.push(createEffect("skill-bloom", state.player.x, state.player.y, { ttl: 0.55, radius, color: "#d8b15d" }));
  queueMessage(runtime, `Harvest Bloom aktif. HP pulih ${heal}${hits ? ` dan ${hits} musuh terkena.` : "."}`, "good");
  grantSkillXp(state, runtime, "combat", 6);
  grantSkillXp(state, runtime, "farming", 10);
}

function runRancherSkill(state, runtime, now) {
  const ranchingLevel = getSkillLevelFromXp(state.skills.ranching.xp);
  const damage = state.player.attack + 10 + ranchingLevel * 2 + state.player.skillPower * 2;
  const shieldGain = 24 + ranchingLevel * 2 + state.player.skillPower * 3;
  const radius = 92;
  let hits = 0;

  state.player.shield += shieldGain;

  state.enemies.forEach((enemy) => {
    if (!enemy.alive || distance(state.player.x, state.player.y, enemy.x, enemy.y) > radius) {
      return;
    }
    hits += 1;
    damageEnemy(state, runtime, enemy, damage, now);
  });

  runtime.effects.push(createEffect("skill-bell", state.player.x, state.player.y, { ttl: 0.56, radius, color: "#81a779" }));
  queueMessage(runtime, `Guardian Bell aktif. Shield +${shieldGain}${hits ? ` dan ${hits} musuh terpukul.` : "."}`, "good");
  grantSkillXp(state, runtime, "combat", 6);
  grantSkillXp(state, runtime, "ranching", 10);
}

function runHunterSkill(state, runtime, now) {
  const huntingLevel = getSkillLevelFromXp(state.skills.hunting.xp);
  const target = getNearestEnemy(state, 360);
  const damage = state.player.attack + 26 + huntingLevel * 3 + state.player.skillPower * 3;

  runtime.effects.push(
    createEffect("skill-shot", state.player.x, state.player.y, {
      ttl: 0.38,
      targetX: target ? target.enemy.x : state.player.x + state.player.facingX * 240,
      targetY: target ? target.enemy.y : state.player.y + state.player.facingY * 240,
      color: "#6eb1b0",
    })
  );

  if (target) {
    damageEnemy(state, runtime, target.enemy, damage, now);
    queueMessage(runtime, `Falcon Shot menghantam ${getEnemyDef(target.enemy).label}.`, "good");
    grantSkillXp(state, runtime, "combat", 8);
    grantSkillXp(state, runtime, "hunting", 10);
    return;
  }

  queueMessage(runtime, "Falcon Shot dilepas, tapi tidak ada target dalam jangkauan.", "warn");
}

function runMinerSkill(state, runtime, now) {
  const miningLevel = getSkillLevelFromXp(state.skills.mining.xp);
  const damage = state.player.attack + 18 + miningLevel * 2 + state.player.skillPower * 3;
  const radius = 110;
  let hits = 0;
  let crackedNode = false;

  state.enemies.forEach((enemy) => {
    if (!enemy.alive || distance(state.player.x, state.player.y, enemy.x, enemy.y) > radius) {
      return;
    }
    hits += 1;
    damageEnemy(state, runtime, enemy, damage, now);
  });

  state.nodes.forEach((node) => {
    const def = getNodeDef(node);
    if (def.gatherSkill === "mining" && node.availableAt <= now && distance(state.player.x, state.player.y, node.x, node.y) <= radius) {
      if (!crackedNode) {
        crackedNode = true;
        gatherNode(state, runtime, node, now);
      }
    }
  });

  runtime.effects.push(createEffect("skill-quake", state.player.x, state.player.y, { ttl: 0.62, radius, color: "#c48d67" }));
  queueMessage(runtime, `Seismic Break aktif.${hits ? ` ${hits} musuh kena hantam.` : ""}${crackedNode ? " Vein terdekat ikut pecah." : ""}`, "good");
  grantSkillXp(state, runtime, "combat", 7);
  grantSkillXp(state, runtime, "mining", 10);
}

function regeneratePlayer(state, dtSeconds) {
  const staminaRegen = state.player.professionId === "rancher" ? 9 : 7.4;
  const hpRegen = state.storyComplete ? 0.9 : 0.35;
  state.player.stamina += staminaRegen * dtSeconds;
  if (state.player.hp > 0) {
    state.player.hp += hpRegen * dtSeconds;
  }
  clampVitals(state);
}

function updateEnemy(state, runtime, enemy, dtSeconds, now) {
  const enemyDef = getEnemyDef(enemy);

  if (!enemy.alive) {
    if (now >= enemy.respawnAt && Number.isFinite(enemy.respawnAt)) {
      enemy.alive = true;
      enemy.hp = enemyDef.maxHp;
      enemy.x = enemy.homeX;
      enemy.y = enemy.homeY;
    }
    return;
  }

  if (enemy.hp <= 0) {
    enemy.hp = enemyDef.maxHp;
  }

  const distToPlayer = distance(enemy.x, enemy.y, state.player.x, state.player.y);
  const distToHome = distance(enemy.x, enemy.y, enemy.homeX, enemy.homeY);
  let targetX = enemy.homeX + Math.cos(state.worldTimeMs / 1300 + enemy.wanderSeed) * 18;
  let targetY = enemy.homeY + Math.sin(state.worldTimeMs / 1100 + enemy.wanderSeed) * 18;
  let speed = enemyDef.speed * 0.35;

  if (distToPlayer <= enemyDef.aggroRange && state.player.hp > 0) {
    targetX = state.player.x;
    targetY = state.player.y;
    speed = enemyDef.speed;
  } else if (distToHome > 10) {
    targetX = enemy.homeX;
    targetY = enemy.homeY;
    speed = enemyDef.speed * 0.65;
  }

  const heading = normalize(targetX - enemy.x, targetY - enemy.y);
  enemy.x += heading.x * speed * dtSeconds;
  enemy.y += heading.y * speed * dtSeconds;

  if (distToPlayer <= enemyDef.attackRange + state.player.radius && now >= enemy.attackReadyAt && state.player.hp > 0) {
    enemy.attackReadyAt = now + enemyDef.attackCooldownMs;
    const damage = getEnemyWeatherDamage(state, enemyDef.damage);
    damagePlayer(state, runtime, damage);
    queueMessage(runtime, `${enemyDef.label} menyerangmu sebesar ${damage} damage.`, "risk");
  }
}

export function createRuntime() {
  return {
    keys: new Set(),
    dialogue: null,
    interactionTarget: null,
    interactionHint: "",
    messages: [],
    effects: [],
    inventoryVisible: true,
    craftingVisible: true,
    chapterBanner: null,
  };
}

export function queueMessage(runtime, text, tone = "warn") {
  runtime.messages.unshift(createMessage(text, tone));
  runtime.messages = runtime.messages.slice(0, 5);
}

export function getCurrentArea(state) {
  return (
    AREAS.find(
      (area) =>
        state.player.x >= area.x &&
        state.player.x <= area.x + area.width &&
        state.player.y >= area.y &&
        state.player.y <= area.y + area.height
    ) || AREAS[0]
  );
}

export function togglePanel(runtime, panelName) {
  if (panelName === "inventory") {
    runtime.inventoryVisible = !runtime.inventoryVisible;
  }

  if (panelName === "crafting") {
    runtime.craftingVisible = !runtime.craftingVisible;
  }
}

export function advanceDay(state, runtime) {
  if (!state) {
    return;
  }

  const previousSeason = getCurrentSeason(state);
  state.day += 1;
  state.seasonIndex = Math.floor((state.day - 1) / 7) % SEASONS.length;
  state.weatherId = chooseDailyWeather(state.seasonIndex);
  state.player.hp = state.player.maxHp;
  state.player.stamina = state.player.maxStamina;
  state.player.shield = 0;
  state.player.attackBuff = 0;

  state.nodes.forEach((node) => {
    node.availableAt = 0;
  });

  state.enemies.forEach((enemy) => {
    const enemyDef = getEnemyDef(enemy);
    if (!enemyDef.boss) {
      enemy.alive = true;
      enemy.hp = enemyDef.maxHp;
      enemy.x = enemy.homeX;
      enemy.y = enemy.homeY;
      enemy.respawnAt = 0;
      enemy.attackReadyAt = 0;
    }
  });

  const currentSeason = getCurrentSeason(state);
  const weather = getCurrentWeather(state);
  queueMessage(runtime, `Hari ${state.day} dimulai. Cuaca: ${weather.label}.`, "good");
  queueMessage(runtime, weather.description, "warn");

  if (currentSeason.id !== previousSeason.id) {
    queueMessage(runtime, `Musim berganti ke ${currentSeason.label}. Frontier terasa berubah.`, "good");
    setChapterBanner(runtime, "Season Shift", currentSeason.label);
  }
}

export function equipItem(state, runtime, itemId) {
  const item = ITEM_DEFS[itemId];
  if (!item || (state.inventory[itemId] || 0) <= 0) {
    return false;
  }

  if (item.category === "Gear") {
    if (["Iron Blade", "Steel Blade", "Traveler Bow"].includes(item.label)) {
      state.player.weaponName = item.label;
    } else {
      state.player.accessoryName = item.label;
    }

    if (itemId === "rainCloak") {
      state.player.rainproof = true;
    }
  }

  if (item.category === "Tool") {
    state.player.toolName = item.label;
  }

  queueMessage(runtime, `${item.label} dipasang sebagai perlengkapan aktif.`, "good");
  return true;
}

export function updateGame(state, runtime, dtMs, now) {
  if (!state) {
    return;
  }

  const dtSeconds = Math.min(dtMs / 1000, 0.035);
  state.worldTimeMs += dtMs;

  runtime.messages = runtime.messages
    .map((message) => ({ ...message, ttl: message.ttl - dtSeconds }))
    .filter((message) => message.ttl > 0);

  runtime.effects = runtime.effects
    .map((effect) => ({ ...effect, ttl: effect.ttl - dtSeconds }))
    .filter((effect) => effect.ttl > 0);

  if (runtime.chapterBanner) {
    runtime.chapterBanner.ttl -= dtSeconds;
    if (runtime.chapterBanner.ttl <= 0) {
      runtime.chapterBanner = null;
    }
  }

  if (runtime.dialogue || state.player.hp <= 0) {
    runtime.interactionTarget = getCandidateTarget(state, now);
    runtime.interactionHint = runtime.interactionTarget?.hint || "";
    return;
  }

  regeneratePlayer(state, dtSeconds);

  const axisX = (runtime.keys.has("KeyD") ? 1 : 0) - (runtime.keys.has("KeyA") ? 1 : 0);
  const axisY = (runtime.keys.has("KeyS") ? 1 : 0) - (runtime.keys.has("KeyW") ? 1 : 0);

  if (axisX || axisY) {
    const heading = normalize(axisX, axisY);
    state.player.facingX = heading.x;
    state.player.facingY = heading.y;
    const weatherSpeed = state.player.speed * getMovementFactor(state);
    state.player.x += heading.x * weatherSpeed * dtSeconds;
    state.player.y += heading.y * weatherSpeed * dtSeconds;

    if (getCurrentWeather(state).id === "heatwave") {
      state.player.stamina -= 4.2 * dtSeconds;
    }
  }

  state.player.x = clamp(state.player.x, state.player.radius, WORLD_WIDTH - state.player.radius);
  state.player.y = clamp(state.player.y, state.player.radius, WORLD_HEIGHT - state.player.radius);

  state.enemies.forEach((enemy) => updateEnemy(state, runtime, enemy, dtSeconds, now));
  runtime.interactionTarget = getCandidateTarget(state, now);
  runtime.interactionHint = runtime.interactionTarget?.hint || `Area: ${getCurrentArea(state).label}`;
  clampVitals(state);
}

export function interact(state, runtime, now) {
  if (isGameplayBlocked(state, runtime)) {
    return;
  }

  const target = getCandidateTarget(state, now);
  runtime.interactionTarget = target;

  if (!target) {
    queueMessage(runtime, "Tidak ada apa-apa di dekatmu untuk diinteraksikan.", "warn");
    return;
  }

  if (target.type === "npc") {
    const quest = getActiveQuest(state);
    if (quest && quest.turnInId === target.id && isActiveQuestReady(state)) {
      const completedQuest = tryCompleteQuestAtNpc(state, target.id);
      if (completedQuest) {
        queueMessage(runtime, `Quest selesai: ${completedQuest.title}.`, "good");
        if (state.quests.activeQuestId) {
          runtime.chapterBanner = {
            title: "Quest Baru",
            subtitle: prettifyQuestId(state.quests.activeQuestId),
            ttl: 4.5,
            maxTtl: 4.5,
          };
        }

        const nextTurnIn = getQuestTurnInHint(state);
        if (nextTurnIn) {
          queueMessage(runtime, `Langkah berikutnya: temui ${nextTurnIn.name}.`, "warn");
        } else if (state.storyComplete) {
          queueMessage(runtime, "Arc utama selesai. Frontier memasuki fase pemulihan.", "good");
        }
        return;
      }
    }

    runtime.dialogue = buildNpcDialogue(state, target.id);
    return;
  }

  const node = state.nodes.find((entry) => entry.instanceId === target.id);
  if (node) {
    gatherNode(state, runtime, node, now);
  }
}

export function basicAttack(state, runtime, now) {
  if (isGameplayBlocked(state, runtime)) {
    return;
  }

  if (now < state.player.attackReadyAt) {
    return;
  }

  state.player.attackReadyAt = now + 460;

  const range = getAttackRange(state);
  const facing = normalize(state.player.facingX || 1, state.player.facingY || 0);
  const combatLevel = getSkillLevelFromXp(state.skills.combat.xp);
  const bonus = state.player.attackBuff;
  const damage = state.player.attack + combatLevel * 2 + bonus;
  let hits = 0;

  state.enemies.forEach((enemy) => {
    if (!enemy.alive) {
      return;
    }

    const dx = enemy.x - state.player.x;
    const dy = enemy.y - state.player.y;
    const dist = Math.hypot(dx, dy);

    if (dist > range) {
      return;
    }

    const heading = normalize(dx, dy);
    const dot = heading.x * facing.x + heading.y * facing.y;
    if (dot < 0.1) {
      return;
    }

    hits += 1;
    damageEnemy(state, runtime, enemy, damage, now);
  });

  runtime.effects.push(
    createEffect("slash", state.player.x, state.player.y, {
      ttl: 0.28,
      radius: range,
      angleX: facing.x,
      angleY: facing.y,
      color: getProfession(state).color,
    })
  );

  if (hits) {
    queueMessage(runtime, `Serangan dasar mengenai ${hits} target.`, "warn");
    grantSkillXp(state, runtime, "combat", 5);
  }

  if (bonus > 0) {
    state.player.attackBuff = 0;
    queueMessage(runtime, "Buff Hunter Trap telah terpakai.", "warn");
  }
}

export function useProfessionSkill(state, runtime, now) {
  if (isGameplayBlocked(state, runtime)) {
    return;
  }

  if (now < state.player.skillReadyAt) {
    queueMessage(runtime, "Skill masih cooldown.", "warn");
    return;
  }

  state.player.skillReadyAt = now + getSkillCooldownMs(state);

  if (state.player.professionId === "farmer") {
    runFarmerSkill(state, runtime, now);
    return;
  }

  if (state.player.professionId === "rancher") {
    runRancherSkill(state, runtime, now);
    return;
  }

  if (state.player.professionId === "hunter") {
    runHunterSkill(state, runtime, now);
    return;
  }

  runMinerSkill(state, runtime, now);
}

export function useItem(state, runtime, itemId) {
  const item = ITEM_DEFS[itemId];

  if (!item?.consumable) {
    return false;
  }

  if ((state.inventory[itemId] || 0) <= 0) {
    queueMessage(runtime, `${item.label} tidak tersedia di inventory.`, "warn");
    return false;
  }

  spendInventory(state, itemId, 1);

  if (item.consumable.heal) {
    state.player.hp += item.consumable.heal;
  }

  if (item.consumable.stamina) {
    state.player.stamina += item.consumable.stamina;
  }

  if (item.consumable.cooldownFactor) {
    const now = performance.now();
    const remaining = Math.max(0, state.player.skillReadyAt - now);
    state.player.skillReadyAt = now + remaining * item.consumable.cooldownFactor;
  }

  if (item.consumable.attackBuff) {
    state.player.attackBuff += item.consumable.attackBuff;
  }

  clampVitals(state);
  queueMessage(runtime, `${item.label} dipakai.`, "good");
  runtime.effects.push(createEffect("consume", state.player.x, state.player.y, { ttl: 0.3, color: "#d8b15d" }));
  return true;
}

export function craftRecipe(state, runtime, recipeId) {
  const recipe = RECIPE_DEFS[recipeId];

  if (!recipe || !state.unlockedRecipes.includes(recipeId)) {
    queueMessage(runtime, "Recipe belum terbuka.", "warn");
    return false;
  }

  const missing = Object.entries(recipe.costs).find(([itemId, quantity]) => (state.inventory[itemId] || 0) < quantity);
  if (missing) {
    queueMessage(runtime, `Bahan kurang: ${getItemLabel(missing[0])}.`, "risk");
    return false;
  }

  Object.entries(recipe.costs).forEach(([itemId, quantity]) => {
    spendInventory(state, itemId, quantity);
  });

  addInventory(state, recipe.output.itemId, recipe.output.quantity);
  recordCraft(state, recipe.output.itemId, recipe.output.quantity);
  grantSkillXp(state, runtime, "crafting", 14);
  queueMessage(runtime, `${recipe.label} berhasil dibuat.`, "good");

  if (["Gear", "Tool"].includes(ITEM_DEFS[recipe.output.itemId]?.category)) {
    equipItem(state, runtime, recipe.output.itemId);
  }

  runtime.effects.push(createEffect("craft", state.player.x, state.player.y, { ttl: 0.46, color: "#c48d67" }));
  return true;
}

export function performDialogueAction(state, runtime, actionId) {
  if (!runtime.dialogue) {
    return;
  }

  if (actionId === "close") {
    runtime.dialogue = null;
    return;
  }

  if (actionId === "turnin") {
    const completedQuest = tryCompleteQuestAtNpc(state, runtime.dialogue.npcId);
    if (!completedQuest) {
      queueMessage(runtime, "Quest belum bisa diselesaikan di sini.", "warn");
      runtime.dialogue = buildNpcDialogue(state, runtime.dialogue.npcId);
      return;
    }

    queueMessage(runtime, `Quest selesai: ${completedQuest.title}.`, "good");

    if (state.quests.activeQuestId) {
      runtime.chapterBanner = {
        title: "Quest Baru",
        subtitle: prettifyQuestId(state.quests.activeQuestId),
        ttl: 4.5,
        maxTtl: 4.5,
      };
    }

    const nextTurnIn = getQuestTurnInHint(state);
    if (nextTurnIn) {
      queueMessage(runtime, `Quest baru aktif. Temui ${nextTurnIn.name} saat siap.`, "warn");
    } else if (state.storyComplete) {
      queueMessage(runtime, "Story utama selesai. Frontier selamat untuk saat ini.", "good");
    }

    runtime.dialogue = buildNpcDialogue(state, runtime.dialogue.npcId);
  }
}

export function respawnPlayer(state, runtime) {
  state.player.x = PLAYER_SPAWN.x;
  state.player.y = PLAYER_SPAWN.y;
  state.player.hp = state.player.maxHp;
  state.player.stamina = state.player.maxStamina;
  state.player.shield = 0;
  state.player.attackReadyAt = 0;
  state.player.skillReadyAt = 0;
  runtime.dialogue = null;
  queueMessage(runtime, "Kamu respawn di Village Green.", "good");
}

export function setChapterBanner(runtime, title, subtitle) {
  runtime.chapterBanner = {
    title,
    subtitle,
    ttl: 4.8,
    maxTtl: 4.8,
  };
}
