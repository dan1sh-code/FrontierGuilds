import { ENEMY_DEFS, NODE_DEFS, NPC_DEFS, PROFESSIONS } from "../data/catalog.js";
import { AREAS, LANDMARKS, ROADS, WORLD_HEIGHT, WORLD_WIDTH } from "../data/world.js";
import { getActiveQuest, isActiveQuestReady } from "../core/quests.js";
import { getCurrentSeason, getCurrentWeather } from "../core/systems.js";
import { clamp } from "../core/utils.js";

function createCamera(canvas, player) {
  return {
    x: clamp(player.x - canvas.width / 2, 0, WORLD_WIDTH - canvas.width),
    y: clamp(player.y - canvas.height / 2, 0, WORLD_HEIGHT - canvas.height),
  };
}

function toScreen(camera, x, y) {
  return {
    x: x - camera.x,
    y: y - camera.y,
  };
}

function drawAreaLabels(ctx, camera) {
  ctx.save();
  ctx.textAlign = "center";
  ctx.font = "700 22px 'Trebuchet MS', sans-serif";

  AREAS.forEach((area) => {
    const center = toScreen(camera, area.x + area.width / 2, area.y + area.height / 2);
    ctx.fillStyle = "rgba(255,255,255,0.08)";
    ctx.fillText(area.label, center.x, center.y);
  });
  ctx.restore();
}

function drawClimateOverlay(ctx, canvas, state) {
  const season = getCurrentSeason(state);
  const weather = getCurrentWeather(state);

  if (season?.tint) {
    ctx.save();
    ctx.fillStyle = season.tint;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.restore();
  }

  if (["drizzle", "rain", "storm"].includes(weather.id)) {
    ctx.save();
    ctx.strokeStyle = weather.id === "storm" ? "rgba(165, 209, 255, 0.42)" : "rgba(196, 225, 255, 0.35)";
    ctx.lineWidth = weather.id === "storm" ? 2.2 : 1.6;
    for (let index = 0; index < 110; index += 1) {
      const x = (index * 43 + state.worldTimeMs * 0.35) % (canvas.width + 120) - 60;
      const y = (index * 31 + state.worldTimeMs * 0.56) % (canvas.height + 80) - 40;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - 8, y + 20);
      ctx.stroke();
    }
    ctx.restore();
  }

  if (weather.id === "mist") {
    ctx.save();
    const gradient = ctx.createLinearGradient(0, 0, 0, canvas.height);
    gradient.addColorStop(0, "rgba(220, 232, 255, 0.12)");
    gradient.addColorStop(1, "rgba(255, 255, 255, 0.04)");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.restore();
  }

  if (weather.id === "heatwave") {
    ctx.save();
    ctx.fillStyle = "rgba(255, 199, 112, 0.08)";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.restore();
  }
}

function drawRoundedRect(ctx, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawImageCentered(ctx, image, x, y, width, height) {
  ctx.drawImage(image, x - width / 2, y - height / 2, width, height);
}

function drawBackgroundFallback(ctx, canvas, camera) {
  const gradient = ctx.createLinearGradient(0, 0, 0, canvas.height);
  gradient.addColorStop(0, "#183029");
  gradient.addColorStop(1, "#0e1c18");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  AREAS.forEach((area) => {
    const position = toScreen(camera, area.x, area.y);
    ctx.fillStyle = area.fill;
    ctx.fillRect(position.x, position.y, area.width, area.height);
    ctx.strokeStyle = area.accent;
    ctx.lineWidth = 6;
    ctx.strokeRect(position.x, position.y, area.width, area.height);
  });

  ctx.save();
  ctx.lineCap = "round";
  ctx.strokeStyle = "rgba(203, 181, 120, 0.34)";
  ctx.lineWidth = 26;
  ROADS.forEach((road) => {
    ctx.beginPath();
    road.forEach((point, index) => {
      const screen = toScreen(camera, point.x, point.y);
      if (index === 0) {
        ctx.moveTo(screen.x, screen.y);
      } else {
        ctx.lineTo(screen.x, screen.y);
      }
    });
    ctx.stroke();
  });
  ctx.restore();

  LANDMARKS.forEach((landmark) => {
    ctx.save();
    ctx.fillStyle = landmark.fill;
    ctx.strokeStyle = landmark.stroke;
    ctx.lineWidth = 4;

    if (landmark.type === "rect") {
      const position = toScreen(camera, landmark.x, landmark.y);
      ctx.fillRect(position.x, position.y, landmark.width, landmark.height);
      ctx.strokeRect(position.x, position.y, landmark.width, landmark.height);
      ctx.fillStyle = "rgba(245, 239, 221, 0.85)";
      ctx.font = "700 18px 'Trebuchet MS', sans-serif";
      ctx.fillText(landmark.label, position.x + 14, position.y + 26);
    }

    if (landmark.type === "circle") {
      const center = toScreen(camera, landmark.x, landmark.y);
      ctx.beginPath();
      ctx.arc(center.x, center.y, landmark.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "rgba(245, 239, 221, 0.85)";
      ctx.font = "700 18px 'Trebuchet MS', sans-serif";
      ctx.fillText(landmark.label, center.x - 48, center.y);
    }

    ctx.restore();
  });

  drawAreaLabels(ctx, camera);
}

function drawBackground(ctx, canvas, camera, visuals) {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  if (visuals?.images?.map) {
    ctx.fillStyle = "#112021";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(visuals.images.map, -camera.x, -camera.y);
    drawAreaLabels(ctx, camera);
    return;
  }

  drawBackgroundFallback(ctx, canvas, camera);
}

function drawNode(ctx, camera, node, highlight, visuals) {
  const def = NODE_DEFS[node.typeId];
  const position = toScreen(camera, node.x, node.y);
  const sprite = visuals?.images?.node?.[node.typeId];

  ctx.save();
  ctx.globalAlpha = node.availableAt > performance.now() ? 0.45 : 1;
  if (sprite) {
    drawImageCentered(ctx, sprite, position.x, position.y, 72, 72);
  } else {
    ctx.fillStyle = def.color;
    ctx.beginPath();
    ctx.arc(position.x, position.y, def.radius, 0, Math.PI * 2);
    ctx.fill();
  }

  if (highlight) {
    ctx.strokeStyle = "rgba(255,255,255,0.92)";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(position.x, position.y, def.radius + 10, 0, Math.PI * 2);
    ctx.stroke();
  }

  if (highlight) {
    ctx.fillStyle = "rgba(245, 239, 221, 0.92)";
    ctx.font = "600 15px 'Trebuchet MS', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(def.label, position.x, position.y - def.radius - 16);
  }
  ctx.restore();
}

function drawNpc(ctx, camera, npc, state, quest, highlight, visuals) {
  const npcDef = NPC_DEFS[npc.npcId];
  const position = toScreen(camera, npc.x, npc.y);
  const needsTalk = quest && (quest.giverId === npc.npcId || (quest.turnInId === npc.npcId && isActiveQuestReady(state)));
  const sprite = visuals?.images?.npc?.[npc.npcId];

  ctx.save();
  if (highlight) {
    ctx.strokeStyle = "rgba(255,255,255,0.94)";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(position.x, position.y + 6, 34, 0, Math.PI * 2);
    ctx.stroke();
  }

  if (sprite) {
    drawImageCentered(ctx, sprite, position.x, position.y + 2, 66, 84);
  } else {
    ctx.fillStyle = npcDef.color;
    ctx.beginPath();
    ctx.arc(position.x, position.y, 22, 0, Math.PI * 2);
    ctx.fill();
  }

  if (needsTalk) {
    ctx.fillStyle = "#f5efdd";
    ctx.font = "700 28px 'Trebuchet MS', sans-serif";
    ctx.fillText("!", position.x, position.y - 40);
  }

  ctx.fillStyle = "rgba(245, 239, 221, 0.88)";
  ctx.font = "700 14px 'Trebuchet MS', sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(npcDef.name.split(" ")[0], position.x, position.y + 42);
  ctx.restore();
}

function drawEnemy(ctx, camera, enemy, visuals) {
  if (!enemy.alive) {
    return;
  }

  const def = ENEMY_DEFS[enemy.typeId];
  const position = toScreen(camera, enemy.x, enemy.y);
  const sprite = visuals?.images?.enemy?.[enemy.typeId];

  ctx.save();
  if (sprite) {
    const size = enemy.typeId === "stoneGolem" ? { w: 90, h: 90 } : { w: 74, h: 62 };
    drawImageCentered(ctx, sprite, position.x, position.y + (enemy.typeId === "stoneGolem" ? -2 : 0), size.w, size.h);
  } else {
    ctx.fillStyle = def.color;
    ctx.beginPath();
    ctx.arc(position.x, position.y, def.radius, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = "rgba(0,0,0,0.34)";
  ctx.fillRect(position.x - 32, position.y - def.radius - 18, 64, 8);
  ctx.fillStyle = "#df6f73";
  ctx.fillRect(position.x - 32, position.y - def.radius - 18, 64 * Math.max(0, enemy.hp / def.maxHp), 8);

  ctx.fillStyle = "rgba(245, 239, 221, 0.88)";
  ctx.font = "600 14px 'Trebuchet MS', sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(def.label, position.x, position.y - def.radius - 26);
  ctx.restore();
}

function drawPlayer(ctx, camera, state, visuals) {
  const profession = PROFESSIONS[state.player.professionId];
  const position = toScreen(camera, state.player.x, state.player.y);
  const facingX = state.player.facingX || 1;
  const facingY = state.player.facingY || 0;
  const sprite = visuals?.images?.player?.[state.player.professionId];

  ctx.save();

  if (state.player.shield > 0) {
    ctx.strokeStyle = "rgba(173, 226, 190, 0.8)";
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(position.x, position.y, state.player.radius + 8, 0, Math.PI * 2);
    ctx.stroke();
  }

  if (sprite) {
    drawImageCentered(ctx, sprite, position.x, position.y + 4, 74, 90);
  } else {
    ctx.fillStyle = profession.color;
    ctx.beginPath();
    ctx.arc(position.x, position.y, state.player.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#101616";
    ctx.font = "700 16px 'Trebuchet MS', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(profession.shortLabel, position.x, position.y + 5);
  }

  ctx.strokeStyle = "#f5efdd";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(position.x, position.y + 10);
  ctx.lineTo(position.x + facingX * 22, position.y + 10 + facingY * 22);
  ctx.stroke();
  ctx.restore();
}

function drawEffects(ctx, camera, runtime) {
  runtime.effects.forEach((effect) => {
    const alpha = Math.max(0, effect.ttl / effect.maxTtl);
    const position = toScreen(camera, effect.x, effect.y);
    ctx.save();
    ctx.globalAlpha = alpha;

    if (effect.type === "slash") {
      ctx.strokeStyle = effect.color || "#f5efdd";
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.arc(position.x, position.y, effect.radius * 0.75, -0.9, 0.9);
      ctx.stroke();
    }

    if (effect.type === "skill-shot") {
      const target = toScreen(camera, effect.targetX, effect.targetY);
      ctx.strokeStyle = effect.color || "#6eb1b0";
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(position.x, position.y);
      ctx.lineTo(target.x, target.y);
      ctx.stroke();
    }

    if (["skill-bloom", "skill-bell", "skill-quake", "burst", "gather", "craft", "consume"].includes(effect.type)) {
      ctx.strokeStyle = effect.color || "#f5efdd";
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(position.x, position.y, effect.radius || 38, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (["hit", "hurt"].includes(effect.type)) {
      ctx.fillStyle = effect.type === "hit" ? "#f5efdd" : "#df6f73";
      ctx.beginPath();
      ctx.arc(position.x, position.y, 12 + (1 - alpha) * 8, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  });
}

function drawChapterBanner(ctx, canvas, runtime) {
  if (!runtime.chapterBanner) {
    return;
  }

  const alpha = Math.min(1, runtime.chapterBanner.ttl / runtime.chapterBanner.maxTtl);
  const width = 420;
  const height = 88;
  const x = canvas.width / 2 - width / 2;
  const y = 28;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = "rgba(8, 16, 18, 0.78)";
  ctx.strokeStyle = "rgba(216, 177, 93, 0.62)";
  ctx.lineWidth = 3;
  drawRoundedRect(ctx, x, y, width, height, 22);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.fillStyle = "#d8b15d";
  ctx.font = "700 16px 'Trebuchet MS', sans-serif";
  ctx.fillText(runtime.chapterBanner.title, canvas.width / 2, y + 28);
  ctx.fillStyle = "#f5efdd";
  ctx.font = "700 28px 'Palatino Linotype', serif";
  ctx.fillText(runtime.chapterBanner.subtitle, canvas.width / 2, y + 60);
  ctx.restore();
}

function drawMiniMap(ctx, canvas, state) {
  const width = 220;
  const height = 128;
  const x = canvas.width - width - 18;
  const y = 18;

  ctx.save();
  ctx.fillStyle = "rgba(5, 10, 11, 0.7)";
  ctx.fillRect(x, y, width, height);
  ctx.strokeStyle = "rgba(216, 177, 93, 0.5)";
  ctx.lineWidth = 2;
  ctx.strokeRect(x, y, width, height);

  AREAS.forEach((area) => {
    const rx = x + (area.x / WORLD_WIDTH) * width;
    const ry = y + (area.y / WORLD_HEIGHT) * height;
    const rw = (area.width / WORLD_WIDTH) * width;
    const rh = (area.height / WORLD_HEIGHT) * height;
    ctx.fillStyle = area.fill;
    ctx.fillRect(rx, ry, rw, rh);
    ctx.strokeStyle = area.accent;
    ctx.strokeRect(rx, ry, rw, rh);
  });

  ctx.fillStyle = "#f5efdd";
  ctx.beginPath();
  ctx.arc(x + (state.player.x / WORLD_WIDTH) * width, y + (state.player.y / WORLD_HEIGHT) * height, 5, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawBootScreen(ctx, canvas) {
  const gradient = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
  gradient.addColorStop(0, "#1a352c");
  gradient.addColorStop(1, "#0d1416");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = "rgba(255,255,255,0.08)";
  for (let i = 0; i < 28; i += 1) {
    ctx.fillRect(i * 80, 0, 1, canvas.height);
  }

  ctx.textAlign = "center";
  ctx.fillStyle = "#f5efdd";
  ctx.font = "700 52px 'Palatino Linotype', serif";
  ctx.fillText("Frontier Guilds", canvas.width / 2, canvas.height / 2 - 22);
  ctx.font = "600 22px 'Trebuchet MS', sans-serif";
  ctx.fillStyle = "rgba(245, 239, 221, 0.82)";
  ctx.fillText("Pilih profesi di overlay untuk memulai petualangan.", canvas.width / 2, canvas.height / 2 + 26);
}

export function renderCanvas(canvas, state, runtime, visuals) {
  const ctx = canvas.getContext("2d");

  if (!state) {
    drawBootScreen(ctx, canvas);
    return;
  }

  const camera = createCamera(canvas, state.player);
  const activeQuest = getActiveQuest(state);

  drawBackground(ctx, canvas, camera, visuals);

  state.nodes.forEach((node) => {
    const highlight = runtime.interactionTarget?.type === "node" && runtime.interactionTarget.id === node.instanceId;
    drawNode(ctx, camera, node, highlight, visuals);
  });

  state.npcs.forEach((npc) => {
    const highlight = runtime.interactionTarget?.type === "npc" && runtime.interactionTarget.id === npc.npcId;
    drawNpc(ctx, camera, npc, state, activeQuest, highlight, visuals);
  });
  state.enemies.forEach((enemy) => drawEnemy(ctx, camera, enemy, visuals));
  drawPlayer(ctx, camera, state, visuals);
  drawEffects(ctx, camera, runtime);
  drawClimateOverlay(ctx, canvas, state);
  drawChapterBanner(ctx, canvas, runtime);
  drawMiniMap(ctx, canvas, state);
}
