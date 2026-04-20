function imageUrl(relativePath) {
  return new URL(relativePath, import.meta.url).href;
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.decoding = "async";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`Gagal memuat image: ${src}`));
    image.src = src;
  });
}

const SOURCES = {
  map: imageUrl("../../../assets/map/frontier-world.svg"),
  player: {
    farmer: imageUrl("../../../assets/sprites/player/farmer.svg"),
    rancher: imageUrl("../../../assets/sprites/player/rancher.svg"),
    hunter: imageUrl("../../../assets/sprites/player/hunter.svg"),
    miner: imageUrl("../../../assets/sprites/player/miner.svg"),
  },
  npc: {
    rowan: imageUrl("../../../assets/sprites/npc/rowan.svg"),
    mira: imageUrl("../../../assets/sprites/npc/mira.svg"),
    doran: imageUrl("../../../assets/sprites/npc/doran.svg"),
    cass: imageUrl("../../../assets/sprites/npc/cass.svg"),
    lyra: imageUrl("../../../assets/sprites/npc/lyra.svg"),
    nyra: imageUrl("../../../assets/sprites/npc/nyra.svg"),
  },
  enemy: {
    wolf: imageUrl("../../../assets/sprites/enemy/wolf.svg"),
    boar: imageUrl("../../../assets/sprites/enemy/boar.svg"),
    caveCrawler: imageUrl("../../../assets/sprites/enemy/crawler.svg"),
    stoneGolem: imageUrl("../../../assets/sprites/enemy/golem.svg"),
  },
  node: {
    wheatPatch: imageUrl("../../../assets/sprites/node/wheat-patch.svg"),
    herbPatch: imageUrl("../../../assets/sprites/node/herb-patch.svg"),
    mintPatch: imageUrl("../../../assets/sprites/node/herb-patch.svg"),
    emberFern: imageUrl("../../../assets/sprites/node/herb-patch.svg"),
    woodPile: imageUrl("../../../assets/sprites/node/wood-pile.svg"),
    hardwoodStump: imageUrl("../../../assets/sprites/node/wood-pile.svg"),
    dairyPen: imageUrl("../../../assets/sprites/node/animal-pen.svg"),
    coopNest: imageUrl("../../../assets/sprites/node/animal-pen.svg"),
    woolPen: imageUrl("../../../assets/sprites/node/animal-pen.svg"),
    oreVein: imageUrl("../../../assets/sprites/node/ore-vein.svg"),
    copperVein: imageUrl("../../../assets/sprites/node/ore-vein.svg"),
    crystalVein: imageUrl("../../../assets/sprites/node/crystal-vein.svg"),
  },
};

export function createVisualState() {
  return {
    ready: false,
    images: {
      map: null,
      player: {},
      npc: {},
      enemy: {},
      node: {},
    },
  };
}

export async function preloadVisualAssets() {
  const visuals = createVisualState();
  visuals.images.map = await loadImage(SOURCES.map);

  const sections = ["player", "npc", "enemy", "node"];
  await Promise.all(
    sections.flatMap((section) =>
      Object.entries(SOURCES[section]).map(async ([key, src]) => {
        visuals.images[section][key] = await loadImage(src);
      })
    )
  );

  visuals.ready = true;
  return visuals;
}
