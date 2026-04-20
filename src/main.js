import { PROFESSION_ORDER, PROFESSIONS } from "./game/data/catalog.js";
import { clearSave, loadGame, saveGame } from "./game/core/save.js";
import { createGameState, normalizeLoadedState } from "./game/core/state.js";
import {
  advanceDay,
  basicAttack,
  craftRecipe,
  createRuntime,
  equipItem,
  interact,
  performDialogueAction,
  queueMessage,
  respawnPlayer,
  setChapterBanner,
  togglePanel,
  updateGame,
  useItem,
  useProfessionSkill,
} from "./game/core/systems.js";
import { createVisualState, preloadVisualAssets } from "./game/render/assets.js";
import { renderCanvas } from "./game/render/canvas.js";
import { createUiRefs, renderUi } from "./game/render/ui.js";

const refs = createUiRefs();
const canvas = document.getElementById("gameCanvas");

let selectedProfessionId = PROFESSION_ORDER[0];
let runtime = createRuntime();
let state = null;
let visuals = createVisualState();
let hasSave = Boolean(normalizeLoadedState(loadGame()));
let lastFrameTime = performance.now();
let lastAutoSaveAt = performance.now();

function prettifyQuestId(questId) {
  return questId
    .split("_")
    .join(" ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function persist() {
  if (!state) {
    return;
  }
  saveGame(state);
  hasSave = true;
}

function refresh() {
  renderCanvas(canvas, state, runtime, visuals);
  renderUi(state, runtime, refs, selectedProfessionId, hasSave);
}

function startNewGame() {
  state = createGameState(selectedProfessionId);
  runtime = createRuntime();
  queueMessage(runtime, `${PROFESSIONS[selectedProfessionId].label} dipilih. Quest utama langsung aktif.`, "good");
  queueMessage(runtime, "Dekati Rowan atau mulai kumpulkan bahan di sekitar desa.", "warn");
  setChapterBanner(runtime, "Chapter I", "Guild Charter");
  persist();
  refresh();
}

function continueGame() {
  const loaded = normalizeLoadedState(loadGame());
  if (!loaded) {
    hasSave = false;
    queueMessage(runtime, "Save lama tidak ditemukan atau tidak kompatibel.", "warn");
    refresh();
    return;
  }

  state = loaded;
  runtime = createRuntime();
  queueMessage(runtime, "Save lama berhasil dimuat.", "good");
  if (state.quests?.activeQuestId) {
    setChapterBanner(runtime, "Continue Journey", prettifyQuestId(state.quests.activeQuestId));
  }
  refresh();
}

function resetGame() {
  const confirmed = window.confirm("Reset seluruh progress Frontier Guilds?");
  if (!confirmed) {
    return;
  }

  clearSave();
  state = null;
  runtime = createRuntime();
  hasSave = false;
  refresh();
}

refs.professionCards.addEventListener("click", (event) => {
  const card = event.target.closest("[data-profession]");
  if (!card) {
    return;
  }
  selectedProfessionId = card.dataset.profession;
  refresh();
});

refs.startGameButton.addEventListener("click", startNewGame);
refs.continueButton.addEventListener("click", continueGame);
refs.saveButton.addEventListener("click", () => {
  persist();
  queueMessage(runtime, "Progress tersimpan.", "good");
  refresh();
});
refs.resetButton.addEventListener("click", resetGame);
refs.respawnButton.addEventListener("click", () => {
  if (!state) {
    return;
  }
  respawnPlayer(state, runtime);
  persist();
  refresh();
});

refs.inventoryPanel.addEventListener("click", (event) => {
  const useButton = event.target.closest("[data-use-item]");
  if (useButton && state) {
    if (useItem(state, runtime, useButton.dataset.useItem)) {
      persist();
    }
    refresh();
    return;
  }

  const equipButton = event.target.closest("[data-equip-item]");
  if (!equipButton || !state) {
    return;
  }

  if (equipItem(state, runtime, equipButton.dataset.equipItem)) {
    persist();
  }
  refresh();
});

refs.craftingPanel.addEventListener("click", (event) => {
  const button = event.target.closest("[data-craft-recipe]");
  if (!button || !state) {
    return;
  }

  if (craftRecipe(state, runtime, button.dataset.craftRecipe)) {
    persist();
  }
  refresh();
});

refs.dialogueActions.addEventListener("click", (event) => {
  const button = event.target.closest("[data-dialogue-action]");
  if (!button || !state) {
    return;
  }

  performDialogueAction(state, runtime, button.dataset.dialogueAction);
  persist();
  refresh();
});

window.addEventListener("keydown", (event) => {
  const gameplayKey = ["KeyW", "KeyA", "KeyS", "KeyD", "Space", "KeyE", "KeyQ", "Digit1", "Digit2", "KeyC", "KeyI", "KeyN", "Enter", "Escape"].includes(
    event.code
  );

  if (gameplayKey) {
    event.preventDefault();
  }

  if (["KeyW", "KeyA", "KeyS", "KeyD"].includes(event.code)) {
    runtime.keys.add(event.code);
    return;
  }

  if (!state || event.repeat) {
    if (event.code === "Escape") {
      runtime.dialogue = null;
      refresh();
    }
    return;
  }

  const now = performance.now();

  if (runtime.dialogue && (event.code === "KeyE" || event.code === "Enter" || event.code === "Escape")) {
    runtime.dialogue = null;
    refresh();
    return;
  }

  if (event.code === "Space") {
    basicAttack(state, runtime, now);
    persist();
  }

  if (event.code === "KeyE") {
    interact(state, runtime, now);
    persist();
  }

  if (event.code === "KeyQ") {
    useProfessionSkill(state, runtime, now);
    persist();
  }

  if (event.code === "Digit1") {
    if (useItem(state, runtime, "bandage")) {
      persist();
    }
  }

  if (event.code === "Digit2") {
    if (useItem(state, runtime, "aetherTonic") || useItem(state, runtime, "ration")) {
      persist();
    }
  }

  if (event.code === "KeyC") {
    togglePanel(runtime, "crafting");
  }

  if (event.code === "KeyI") {
    togglePanel(runtime, "inventory");
  }

  if (event.code === "KeyN") {
    advanceDay(state, runtime);
    persist();
  }

  if (event.code === "Escape") {
    runtime.dialogue = null;
  }

  refresh();
});

window.addEventListener("keyup", (event) => {
  if (["KeyW", "KeyA", "KeyS", "KeyD"].includes(event.code)) {
    runtime.keys.delete(event.code);
  }
});

function loop(now) {
  const dtMs = now - lastFrameTime;
  lastFrameTime = now;

  if (state) {
    updateGame(state, runtime, dtMs, now);
    if (now - lastAutoSaveAt > 7000) {
      persist();
      lastAutoSaveAt = now;
    }
  }

  refresh();
  requestAnimationFrame(loop);
}

refresh();
preloadVisualAssets()
  .then((loadedVisuals) => {
    visuals = loadedVisuals;
    refresh();
  })
  .catch((error) => {
    console.warn(error);
    queueMessage(runtime, "Sebagian gambar visual gagal dimuat, game memakai fallback sederhana.", "warn");
    refresh();
  });
requestAnimationFrame(loop);
