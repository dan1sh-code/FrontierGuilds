import {
  ITEM_DEFS,
  ITEM_ORDER,
  NPC_DEFS,
  PROFESSIONS,
  PROFESSION_ORDER,
  QUEST_DEFS,
  RECIPE_DEFS,
  SKILL_DEFS,
  SKILL_ORDER,
  STORY_HINTS,
} from "../data/catalog.js";
import { getCurrentArea, getCurrentSeason, getCurrentWeather } from "../core/systems.js";
import { getActiveQuest, getObjectiveProgress, getSkillLevelFromXp, isActiveQuestReady } from "../core/quests.js";
import { formatNumber } from "../core/utils.js";

function createProfessionCard(professionId, selectedProfessionId) {
  const profession = PROFESSIONS[professionId];
  return `
    <article class="profession-card ${professionId === selectedProfessionId ? "active" : ""}" data-profession="${professionId}">
      <p class="section-kicker">${profession.label}</p>
      <h3>${profession.skillName}</h3>
      <p>${profession.description}</p>
      <div class="profession-tags">
        <span class="tag-pill">ATK ${profession.startStats.attack}</span>
        <span class="tag-pill">HP ${profession.startStats.maxHp}</span>
        <span class="tag-pill">SPD ${profession.startStats.speed}</span>
      </div>
    </article>
  `;
}

function createQuestMarkup(state) {
  const quest = getActiveQuest(state);

  if (!quest) {
    if (state.storyComplete) {
      return `
        <article class="quest-card">
          <div class="quest-title-row">
            <strong>Story Complete</strong>
            <span class="tag-pill accent-good">Tuntas</span>
          </div>
          <p class="quest-copy">Frontier untuk sementara telah aman. Kamu bisa lanjut grinding, crafting, dan keliling map.</p>
        </article>
      `;
    }

    return `
      <article class="quest-card">
        <strong>Belum ada quest aktif</strong>
        <p class="quest-copy">Bicaralah dengan NPC utama untuk memulai progres cerita.</p>
      </article>
    `;
  }

  const ready = isActiveQuestReady(state);
  const turnInNpc = NPC_DEFS[quest.turnInId];

  return `
    <article class="quest-card">
      <div class="quest-title-row">
        <strong>${quest.title}</strong>
        <span class="tag-pill ${ready ? "accent-good" : ""}">${ready ? "Siap turn-in" : "Aktif"}</span>
      </div>
      <p class="quest-copy">${quest.summary}</p>
      <div class="objective-list">
        ${quest.objectives
          .map((objective) => {
            const progress = getObjectiveProgress(state, objective);
            const done = progress >= objective.quantity;
            return `<div class="objective ${done ? "done" : ""}">${objective.label} (${progress}/${objective.quantity})</div>`;
          })
          .join("")}
      </div>
      <p class="quest-copy">Turn in: ${turnInNpc.name}</p>
    </article>
  `;
}

function createInventoryMarkup(state) {
  const visibleItems = ITEM_ORDER.filter((itemId) => (state.inventory[itemId] || 0) > 0);

  if (!visibleItems.length) {
    return `
      <article class="inventory-item">
        <strong>Inventory kosong</strong>
        <p class="inventory-meta">Mulai gathering di sekitar desa untuk mengisi tasmu.</p>
      </article>
    `;
  }

  return visibleItems
    .map((itemId) => {
      const item = ITEM_DEFS[itemId];
      const isUsable = Boolean(item.consumable);
      const isEquipable = ["Gear", "Tool"].includes(item.category);

      return `
        <article class="inventory-item">
          <div class="inventory-title-row">
            <strong>${item.label}</strong>
            <span class="tag-pill">x${formatNumber(state.inventory[itemId])}</span>
          </div>
          <p class="inventory-meta">${item.description}</p>
          ${
            isUsable || isEquipable
              ? `<div class="inventory-actions">
                  ${isUsable ? `<button class="button button-small button-secondary" data-use-item="${itemId}">Pakai</button>` : ""}
                  ${isEquipable ? `<button class="button button-small button-ghost" data-equip-item="${itemId}">Equip</button>` : ""}
                </div>`
              : ""
          }
        </article>
      `;
    })
    .join("");
}

function createCraftingMarkup(state) {
  const recipes = Object.values(RECIPE_DEFS).filter((recipe) => state.unlockedRecipes.includes(recipe.id));

  if (!recipes.length) {
    return `
      <article class="recipe-card">
        <strong>Belum ada recipe baru</strong>
        <p>Majukan quest cerita untuk membuka workshop yang lebih luas.</p>
      </article>
    `;
  }

  return recipes
    .map((recipe) => {
      const canCraft = Object.entries(recipe.costs).every(([itemId, quantity]) => (state.inventory[itemId] || 0) >= quantity);
      return `
        <article class="recipe-card">
          <div class="recipe-title-row">
            <strong>${recipe.label}</strong>
            <span class="tag-pill">${ITEM_DEFS[recipe.output.itemId].label} x${recipe.output.quantity}</span>
          </div>
          <p>${recipe.description}</p>
          <div class="recipe-cost">
            ${Object.entries(recipe.costs)
              .map(([itemId, quantity]) => `<span class="cost-pill">${ITEM_DEFS[itemId].label} x${quantity}</span>`)
              .join("")}
          </div>
          <div class="inventory-actions">
            <button class="button button-small ${canCraft ? "button-primary" : "button-ghost"}" data-craft-recipe="${recipe.id}" ${
              canCraft ? "" : "disabled"
            }>Craft</button>
          </div>
        </article>
      `;
    })
    .join("");
}

function createSkillsMarkup(state) {
  return `
    <div class="skill-grid">
      ${SKILL_ORDER.map((skillId) => {
        const skill = SKILL_DEFS[skillId];
        const xp = state.skills[skillId].xp;
        const level = getSkillLevelFromXp(xp);
        return `
          <article class="skill-card">
            <strong>${skill.label} Lv. ${level}</strong>
            <p>${skill.description}</p>
            <p class="inventory-meta">XP ${formatNumber(xp)}</p>
          </article>
        `;
      }).join("")}
    </div>
  `;
}

function createStoryMarkup(state) {
  const area = getCurrentArea(state);
  const quest = getActiveQuest(state);
  const season = getCurrentSeason(state);
  const weather = getCurrentWeather(state);
  const storyCards = [
    {
      title: "Area Saat Ini",
      body: area.description,
    },
    {
      title: "Kalender Dunia",
      body: `Hari ${state.day}, ${season.label}. Cuaca hari ini: ${weather.label}. ${weather.description}`,
    },
    quest
      ? {
          title: "Fokus Sekarang",
          body: QUEST_DEFS[quest.id].progressText,
        }
      : {
          title: "Frontier Status",
          body: state.storyComplete ? "Guild sedang memasuki masa pemulihan setelah golem tumbang." : "Desa masih menunggu langkah berikutnya dari guild.",
        },
    {
      title: "Guild State",
      body: `Tier ${state.worldState.guildTier} • Farm ${state.worldState.farmRestored ? "Pulih" : "Belum"} • Forge ${
        state.worldState.forgeOnline ? "Aktif" : "Terkunci"
      } • Forest ${state.worldState.forestSafe ? "Lebih aman" : "Masih liar"}`,
    },
    ...STORY_HINTS.slice(0, 3).map((hint, index) => ({
      title: `Hint ${index + 1}`,
      body: hint,
    })),
  ];

  return storyCards
    .map(
      (card) => `
        <article class="story-card">
          <div class="story-title-row">
            <strong>${card.title}</strong>
          </div>
          <p>${card.body}</p>
        </article>
      `
    )
    .join("");
}

function setFillWidth(element, value) {
  element.style.width = `${Math.max(0, Math.min(100, value))}%`;
}

export function createUiRefs() {
  return {
    dayLabel: document.getElementById("dayLabel"),
    seasonLabel: document.getElementById("seasonLabel"),
    weatherLabel: document.getElementById("weatherLabel"),
    areaLabel: document.getElementById("areaLabel"),
    questHeaderLabel: document.getElementById("questHeaderLabel"),
    goldLabel: document.getElementById("goldLabel"),
    saveButton: document.getElementById("saveButton"),
    resetButton: document.getElementById("resetButton"),
    avatarBadge: document.getElementById("avatarBadge"),
    playerNameLabel: document.getElementById("playerNameLabel"),
    professionLabel: document.getElementById("professionLabel"),
    hpLabel: document.getElementById("hpLabel"),
    hpBar: document.getElementById("hpBar"),
    staminaLabel: document.getElementById("staminaLabel"),
    staminaBar: document.getElementById("staminaBar"),
    skillCooldownLabel: document.getElementById("skillCooldownLabel"),
    skillCooldownBar: document.getElementById("skillCooldownBar"),
    attackLabel: document.getElementById("attackLabel"),
    speedLabel: document.getElementById("speedLabel"),
    shieldLabel: document.getElementById("shieldLabel"),
    weaponLabel: document.getElementById("weaponLabel"),
    toolLabel: document.getElementById("toolLabel"),
    questPanel: document.getElementById("questPanel"),
    inventoryPanel: document.getElementById("inventoryPanel"),
    craftingPanel: document.getElementById("craftingPanel"),
    skillsPanel: document.getElementById("skillsPanel"),
    storyPanel: document.getElementById("storyPanel"),
    dialogueOverlay: document.getElementById("dialogueOverlay"),
    dialogueNpc: document.getElementById("dialogueNpc"),
    dialogueTitle: document.getElementById("dialogueTitle"),
    dialogueBody: document.getElementById("dialogueBody"),
    dialogueActions: document.getElementById("dialogueActions"),
    introOverlay: document.getElementById("introOverlay"),
    professionCards: document.getElementById("professionCards"),
    startGameButton: document.getElementById("startGameButton"),
    continueButton: document.getElementById("continueButton"),
    gameOverOverlay: document.getElementById("gameOverOverlay"),
    gameOverBody: document.getElementById("gameOverBody"),
    respawnButton: document.getElementById("respawnButton"),
    interactionHint: document.getElementById("interactionHint"),
    messageFeed: document.getElementById("messageFeed"),
    inventorySection: document.getElementById("inventorySection"),
    craftingSection: document.getElementById("craftingSection"),
  };
}

export function renderUi(state, runtime, refs, selectedProfessionId, hasSave) {
  refs.professionCards.innerHTML = PROFESSION_ORDER.map((professionId) => createProfessionCard(professionId, selectedProfessionId)).join("");
  refs.startGameButton.disabled = !selectedProfessionId;
  refs.continueButton.classList.toggle("hidden", !hasSave);
  refs.introOverlay.classList.toggle("hidden", Boolean(state));
  refs.dialogueOverlay.classList.toggle("hidden", !runtime.dialogue);
  refs.gameOverOverlay.classList.toggle("hidden", !(state && state.player.hp <= 0));
  refs.inventorySection.classList.toggle("hidden", !runtime.inventoryVisible);
  refs.craftingSection.classList.toggle("hidden", !runtime.craftingVisible);
  refs.saveButton.disabled = !state;
  refs.resetButton.disabled = !state && !hasSave;

  refs.messageFeed.innerHTML = runtime.messages
    .map((message) => `<div class="message-chip ${message.tone}">${message.text}</div>`)
    .join("");

  refs.interactionHint.textContent = runtime.interactionHint || "";
  refs.interactionHint.classList.toggle("visible", Boolean(runtime.interactionHint));

  if (!state) {
    refs.areaLabel.textContent = "Village Green";
    refs.dayLabel.textContent = "Day 1";
    refs.seasonLabel.textContent = "Springtide";
    refs.weatherLabel.textContent = "Cerah";
    refs.questHeaderLabel.textContent = "Belum aktif";
    refs.goldLabel.textContent = "0 g";
    refs.avatarBadge.textContent = "FG";
    refs.playerNameLabel.textContent = "Frontier Warden";
    refs.professionLabel.textContent = "Pilih profesi utama dulu.";
    refs.hpLabel.textContent = "0 / 0";
    refs.staminaLabel.textContent = "0 / 0";
    refs.skillCooldownLabel.textContent = "Siap";
    refs.toolLabel.textContent = "Tool Basic";
    setFillWidth(refs.hpBar, 0);
    setFillWidth(refs.staminaBar, 0);
    setFillWidth(refs.skillCooldownBar, 0);
    refs.questPanel.innerHTML = createQuestMarkup({ storyComplete: false, quests: { activeQuestId: null } });
    refs.inventoryPanel.innerHTML = `<article class="inventory-item"><strong>Belum ada save aktif</strong><p class="inventory-meta">Mulai game baru atau lanjutkan save lama.</p></article>`;
    refs.craftingPanel.innerHTML = `<article class="recipe-card"><strong>Workshop belum aktif</strong><p>Pilih profesi untuk membuka permainan.</p></article>`;
    refs.skillsPanel.innerHTML = `<article class="skill-card"><strong>Skill Table</strong><p>Pilih profesi untuk melihat mastery karakter.</p></article>`;
    refs.storyPanel.innerHTML = `<article class="story-card"><strong>Frontier Menunggu</strong><p>Setiap profesi memberi pendekatan yang beda untuk menyelamatkan desa.</p></article>`;
    refs.dialogueActions.innerHTML = "";
    return;
  }

  const profession = PROFESSIONS[state.player.professionId];
  const quest = getActiveQuest(state);
  const season = getCurrentSeason(state);
  const weather = getCurrentWeather(state);
  const now = performance.now();
  const cooldownRemaining = Math.max(0, state.player.skillReadyAt - now);
  const maxCooldown = profession.skillCooldownMs || 1;
  const currentArea = getCurrentArea(state);

  refs.dayLabel.textContent = `Day ${state.day}`;
  refs.seasonLabel.textContent = season.label;
  refs.weatherLabel.textContent = weather.label;
  refs.areaLabel.textContent = currentArea.label;
  refs.questHeaderLabel.textContent = quest ? quest.title : state.storyComplete ? "Story Tuntas" : "Belum aktif";
  refs.goldLabel.textContent = `${formatNumber(state.gold)} g`;
  refs.avatarBadge.textContent = profession.shortLabel;
  refs.playerNameLabel.textContent = state.player.name;
  refs.professionLabel.textContent = `${profession.label} - ${profession.passive}`;
  refs.hpLabel.textContent = `${Math.round(state.player.hp)} / ${state.player.maxHp}`;
  refs.staminaLabel.textContent = `${Math.round(state.player.stamina)} / ${state.player.maxStamina}`;
  refs.skillCooldownLabel.textContent = cooldownRemaining <= 0 ? "Siap" : `${Math.ceil(cooldownRemaining / 1000)} dtk`;
  refs.attackLabel.textContent = `ATK ${state.player.attack}`;
  refs.speedLabel.textContent = `SPD ${state.player.speed}`;
  refs.shieldLabel.textContent = `Shield ${Math.round(state.player.shield)}`;
  refs.weaponLabel.textContent = `Weapon ${state.player.weaponName}`;
  refs.toolLabel.textContent = `Tool ${state.player.toolName}`;
  setFillWidth(refs.hpBar, (state.player.hp / state.player.maxHp) * 100);
  setFillWidth(refs.staminaBar, (state.player.stamina / state.player.maxStamina) * 100);
  setFillWidth(refs.skillCooldownBar, 100 - (cooldownRemaining / maxCooldown) * 100);

  refs.questPanel.innerHTML = createQuestMarkup(state);
  refs.inventoryPanel.innerHTML = createInventoryMarkup(state);
  refs.craftingPanel.innerHTML = createCraftingMarkup(state);
  refs.skillsPanel.innerHTML = createSkillsMarkup(state);
  refs.storyPanel.innerHTML = createStoryMarkup(state);

  if (runtime.dialogue) {
    refs.dialogueNpc.textContent = runtime.dialogue.npcName;
    refs.dialogueTitle.textContent = runtime.dialogue.title;
    refs.dialogueBody.textContent = runtime.dialogue.body;
    refs.dialogueActions.innerHTML = runtime.dialogue.actions
      .map(
        (action) =>
          `<button class="button ${action.kind === "primary" ? "button-primary" : "button-secondary"}" data-dialogue-action="${action.id}">${action.label}</button>`
      )
      .join("");
  } else {
    refs.dialogueActions.innerHTML = "";
  }

  refs.gameOverBody.textContent = "Kamu akan respawn di Village Green dengan HP, stamina, dan posisi aman.";
}
