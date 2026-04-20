# Frontier Guilds

Frontier Guilds adalah browser action RPG sederhana yang dibangun sebagai aplikasi folder modular.
Game ini sudah punya:

- karakter dengan profesi awal
- aset gambar original untuk player, NPC, resource node, musuh, dan map besar
- gerak `WASD`
- map area besar
- kalender harian dengan 4 musim dan cuaca dinamis
- resource gathering
- crafting consumable dan workshop items
- weapon, herb, mineral, tool, dan gear yang lebih lengkap
- combat melawan monster
- NPC dialogue
- quest cerita berantai dengan turn-in otomatis lewat interaksi
- chapter banner untuk nuansa story action-adventure
- save dan continue lewat `localStorage`
- fondasi `C#` launcher dan modul `C++` combat core

## Cara main

1. Buka folder `C:\Users\lenovo\OneDrive\Documents\Playground\FrontierGuilds`
2. Klik `RUN_GAME.bat`
3. Browser akan terbuka otomatis ke `http://127.0.0.1:8010`

Kalau ingin manual:

```powershell
cd C:\Users\lenovo\OneDrive\Documents\Playground\FrontierGuilds
python -m http.server 8010 --bind 127.0.0.1
```

## Struktur

- `index.html`: shell aplikasi
- `styles.css`: tampilan UI
- `assets/`: map dan sprite original
- `src/main.js`: bootstrap, loop game, event listener
- `src/game/data/`: definisi profesi, item, quest, area, node, enemy, NPC
- `src/game/core/`: state, save system, quest logic, gameplay systems
- `src/game/render/`: render canvas dan panel UI
- `tools/csharp-launcher/`: launcher lokal berbasis `C#`
- `native/cpp-core/`: fondasi rumus combat, progression, kalender, dan cuaca berbasis `C++`

## Kontrol

- `WASD`: gerak
- `E`: interaksi
- `Space`: basic attack
- `Q`: skill profesi
- `1`: pakai bandage
- `2`: pakai ration atau tonic
- `C`: toggle crafting
- `I`: toggle inventory
- `N`: akhiri hari dan ganti cuaca

## Catatan Bahasa

- `JavaScript`: game playable saat ini
- `C#`: launcher HTTP lokal dan model kalender dunia
- `C++`: combat core demo plus kalender dan cuaca untuk arah native engine atau shared gameplay library
