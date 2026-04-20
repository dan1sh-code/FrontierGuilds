import { STORAGE_KEY } from "./utils.js";

export function loadGame() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (error) {
    console.warn("Gagal memuat save.", error);
    return null;
  }
}

export function saveGame(state) {
  if (!state) {
    return;
  }

  const payload = {
    ...state,
    savedAt: Date.now(),
  };

  localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
}

export function clearSave() {
  localStorage.removeItem(STORAGE_KEY);
}
