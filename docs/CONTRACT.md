# CONTRACT — GAME "ANYA" (LEVEL 1: HUJAN DI PAGAR)

## 1. IDENTITAS & ARAH ARTISTIK
- **Genre:** 2.5D side-scrolling stealth-platformer tanpa teks/dialog (mood *INSIDE*).
- **Palet Warna:** Biru malam sinematik *The X-Files* (`#040910` siluet depan, `#0E1A26` bidang main, `#233B52`–`#5E819D` kabut biru, `#CBEAF8` cahaya sorot).
- **Titik Fokus Hangat:** Jaket merah pudar Anya (`#8C3632`), lampu belakang truk (`#B82925`), dan bulu putih anjing Wire Fox Terrier yang memantulkan *rim light* biru pucat.
- **Cerita Level 1:** Anya menyusup dari hutan berkabut melewati pagar kawat, parit, area inspeksi truk misterius berpenjaga lampu sorot, lalu menyelamatkan anjing Wire Fox Terrier-nya di gudang karantina. Kunci yang tersangkut di kalung anjing membuka pintu terowongan bawah tanah sebelum gerbang hidrolik menutup di belakang mereka.

## 2. ATURAN ARSITEKTUR KODE (UNTUK AI STUDIO)
- **Isolasi Folder:** Perubahan hanya boleh dilakukan di dalam `src/levels/` dan `src/scenes/`. DILARANG mengubah `src/character3d/` dan `tests/`.
- **Batas Ukuran Berkas:** Maksimal **300 baris per file**.
- **Pemisahan Fisika & Visual:** Hitbox pemain dan interaksi selalu membaca dimensi kotak/kapsul konstan dari konfigurasi, tidak pernah membaca tulang atau mesh `anya.glb`.
- **Konstanta `TUNE`:** Semua parameter fisika yang belum diukur wajib diletakkan di `src/levels/levelConfig.ts`.
- **Data-Driven:** Geometri level dibaca 100% dari `src/levels/lv1_hujan_di_pagar.json`.

## 3. SISTEM KOORDINAT
- Satuan dalam **meter**.
- `x` = maju ke kanan, `y` = atas, bidang main utama `z = 0`.
- Permukaan tanah utama berada di `y = 0`.

## 4. PETA BERKAS LEVEL 1
| Tahap | Berkas | Peran |
|---|---|---|
| 0 | `docs/CONTRACT.md`, `src/levels/lv1_hujan_di_pagar.json` | Kontrak & data level |
| 1 | `src/levels/levelConfig.ts` | Konstanta TUNE + palet X-Files |
| 2 | `src/levels/LevelSchema.ts` | Tipe TypeScript + validasi data level |
| 3 | `src/levels/LevelLoader.ts` (+ `PropBuilders*.ts`) | Pembuat geometri greybox dari JSON |
| 4 | `src/scenes/Level1Scene.ts` (+ `Level1Logic`, `PlayerController`, `Detection`, `ProxyActors`, `LightRigs`, `InputControls`, `AudioFX`, `ToonKit`) | Alur Level 1, kamera, checkpoint, deteksi, penyelamatan, gerbang |
| 5 | `src/scenes/AtmosphereFX.ts` (+ `ForestLayers`, `ForestPaint`, `InsidePostFX`) | Paralaks 2.5D (hutan 2D berlapis), kabut melayang, sinar kabut lembut, rim light, kerucut cahaya, bloom opsional di desktop. Hujan miring tersedia tetapi dimatikan (`look.rain:false`). |

Catatan: `src/main.ts`, `index.html`, `tools/` adalah bootstrap prototipe di luar folder terlarang; karakter di prototipe memakai proxy prosedural (`ProxyActors.ts`), bukan `anya.glb`.
