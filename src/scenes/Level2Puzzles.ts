// Pelat tekanan dan pintu hidrolik Level 2 (murni, tanpa Three.js).
import type { LevelData, LevelDoor, LevelPressurePlate } from "../levels/LevelSchema";
import { BOKU_TUNE, LV2_PUZZLE_TUNE as P } from "../levels/level2Tune";
import { PLAYER_TUNE } from "../levels/levelConfig";
import { type Box, overlap, type PlayerState, type Pushable } from "./PlayerController";

export type PlateRuntime = { def: LevelPressurePlate; pressed: boolean };
export type DoorRuntime = { def: LevelDoor; open: number };

export class Level2Puzzles {
  readonly plates: PlateRuntime[];
  readonly doors: DoorRuntime[];

  constructor(level: LevelData) {
    this.plates = (level.pressurePlates ?? []).map((def) => ({ def, pressed: false }));
    this.doors = (level.doors ?? []).map((def) => ({ def, open: 0 }));
  }

  step(dt: number, anya: PlayerState, anyaH: number, boku: { x: number; y: number }, crates: readonly Pushable[]): void {
    const anyaBox: Box = {
      id: "anya", x0: anya.x - PLAYER_TUNE.width / 2, y0: anya.y,
      x1: anya.x + PLAYER_TUNE.width / 2, y1: anya.y + anyaH,
    };
    const bokuBox: Box = {
      id: "boku", x0: boku.x - BOKU_TUNE.lengthM / 2, y0: boku.y,
      x1: boku.x + BOKU_TUNE.lengthM / 2, y1: boku.y + BOKU_TUNE.heightM,
    };

    for (const pl of this.plates) {
      const w = pl.def.w ?? 1;
      const box: Box = {
        id: pl.def.id, x0: pl.def.x, y0: pl.def.y,
        x1: pl.def.x + w, y1: pl.def.y + P.plateTouchTolY,
      };
      const allowAnya = pl.def.by !== "boku";
      const allowBoku = pl.def.by !== "anya";
      pl.pressed =
        (allowBoku && overlap(bokuBox, box)) ||
        (allowAnya && overlap(anyaBox, box)) ||
        crates.some((c) => overlap(c, box));
    }

    for (const d of this.doors) {
      const wantOpen = this.plates.some((pl) => {
        const linked = pl.def.targetDoorId === d.def.id || (d.def.plateIds?.includes(pl.def.id) ?? false);
        return linked && pl.pressed;
      });
      const zone: Box = {
        id: d.def.id, x0: d.def.x - P.doorSafePadM, y0: d.def.y,
        x1: d.def.x + d.def.w + P.doorSafePadM, y1: d.def.y + d.def.h,
      };
      const occupied = overlap(anyaBox, zone) || overlap(bokuBox, zone);
      const dur = Math.max(0.05, d.def.openDurationSec ?? P.doorOpenSec);
      if (wantOpen) d.open = Math.min(1, d.open + dt / dur);
      else if (!occupied) d.open = Math.max(0, d.open - dt / dur);
    }
  }

  isDoorSolid(d: DoorRuntime): boolean {
    return d.open < P.doorSolidThreshold;
  }
}
