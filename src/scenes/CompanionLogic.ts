// Logika pendamping Boku (murni, tanpa Three.js): AABB + gravitasi, follow/hold/task/hug, melewati celah smallGaps.
import type { LevelData, LevelSmallGap } from "../levels/LevelSchema";
import { BOKU_TUNE, LV2_PUZZLE_TUNE } from "../levels/level2Tune";
import type { CompanionSignals } from "./Level2Input";
import { type Box, overlap, type PlayerState } from "./PlayerController";

export type BokuMode = "follow" | "hold" | "task" | "hug";

export type BokuState = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  grounded: boolean;
  mode: BokuMode;
  taskTargetX: number;
  taskPlateId: string | null;
};

export class CompanionLogic {
  readonly state: BokuState;
  private taskLatch = false;

  constructor(private level: LevelData) {
    const hw = BOKU_TUNE.lengthM / 2;
    const x = Math.max(level.bounds.minX + hw, level.spawn.x - BOKU_TUNE.followGapM);
    this.state = {
      x, y: level.spawn.y, vx: 0, vy: 0, facing: 1, grounded: true,
      mode: "follow", taskTargetX: x, taskPlateId: null,
    };
  }

  get isHugging(): boolean {
    return this.state.mode === "hug";
  }

  box(x = this.state.x, y = this.state.y): Box {
    const hw = BOKU_TUNE.lengthM / 2;
    return { id: "boku", x0: x - hw, y0: y, x1: x + hw, y1: y + BOKU_TUNE.heightM };
  }

  whistle(anya: PlayerState): void {
    if (this.state.mode === "hug") this.dropNearAnya(anya);
    this.state.mode = "follow";
    this.state.taskPlateId = null;
    if (this.findAutoTask(anya)) this.taskLatch = true;
  }

  hold(): void {
    if (this.state.mode === "hug") return;
    this.state.mode = "hold";
    this.state.taskPlateId = null;
    this.state.vx = 0;
  }

  toggleHug(anya: PlayerState): boolean {
    if (this.state.mode === "hug") {
      this.dropNearAnya(anya);
      this.state.mode = "follow";
      return false;
    }
    if (this.state.mode === "task") return false;
    if (this.state.mode === "hold" && this.isOnPressurePlate()) return false;
    const dist = Math.hypot(this.state.x - anya.x, this.state.y - anya.y);
    if (dist > BOKU_TUNE.hugRangeM) return false;
    this.state.mode = "hug";
    this.state.taskPlateId = null;
    this.state.vx = 0;
    this.state.vy = 0;
    this.state.grounded = false;
    this.syncCarriedPose(anya);
    return true;
  }

  syncCarriedPose(anya: PlayerState): void {
    if (this.state.mode !== "hug") return;
    const hw = BOKU_TUNE.lengthM / 2;
    const rawX = anya.x + anya.facing * BOKU_TUNE.hugOffsetX;
    this.state.x = Math.max(this.level.bounds.minX + hw, Math.min(this.level.bounds.maxX - hw, rawX));
    this.state.y = anya.y + BOKU_TUNE.hugOffsetY;
    this.state.vx = anya.vx;
    this.state.vy = 0;
    this.state.facing = anya.facing;
    this.state.grounded = false;
  }

  private dropNearAnya(anya: PlayerState): void {
    const hw = BOKU_TUNE.lengthM / 2;
    this.state.x = Math.max(this.level.bounds.minX + hw, Math.min(this.level.bounds.maxX - hw, anya.x));
    this.state.y = anya.y;
    this.state.vx = 0;
    this.state.vy = 0;
    this.state.grounded = anya.grounded;
  }

  private isOnPressurePlate(): boolean {
    const bb = this.box();
    for (const pl of this.level.pressurePlates ?? []) {
      const box: Box = {
        id: pl.id, x0: pl.x, y0: pl.y,
        x1: pl.x + (pl.w ?? 1), y1: pl.y + LV2_PUZZLE_TUNE.plateTouchTolY,
      };
      if (overlap(bb, box)) return true;
    }
    return false;
  }

  respawnNear(x: number, y: number): void {
    const hw = BOKU_TUNE.lengthM / 2;
    const bx = Math.max(this.level.bounds.minX + hw, Math.min(this.level.bounds.maxX - hw, x - BOKU_TUNE.respawnOffsetM));
    this.state.x = bx;
    this.state.y = y;
    this.state.vx = 0;
    this.state.vy = 0;
    this.state.grounded = true;
    this.state.mode = "follow";
    this.state.taskPlateId = null;
    this.taskLatch = false;
  }

  step(dt: number, anya: PlayerState, solids: Box[], signal: CompanionSignals): void {
    if (signal.hugPressed) this.toggleHug(anya);
    if (signal.whistlePressed) this.whistle(anya);
    else if (signal.holdPressed) this.hold();

    if (this.state.mode === "hug") {
      this.syncCarriedPose(anya);
      return;
    }

    const task = this.findAutoTask(anya);
    if (!task) this.taskLatch = false;
    else if (this.state.mode === "follow" && !this.taskLatch) {
      this.state.mode = "task";
      this.state.taskTargetX = task.plateCenterX;
      this.state.taskPlateId = task.plateId;
    }

    const hw = BOKU_TUNE.lengthM / 2;
    const minX = this.level.bounds.minX + hw;
    const maxX = this.level.bounds.maxX - hw;
    let targetVx = 0;

    if (this.state.mode === "task") {
      const diff = this.state.taskTargetX - this.state.x;
      if (Math.abs(diff) <= BOKU_TUNE.stopEpsM) {
        this.state.x = Math.max(minX, Math.min(maxX, this.state.taskTargetX));
        this.state.vx = 0;
        this.state.mode = "hold";
      } else {
        targetVx = Math.sign(diff) * BOKU_TUNE.runSpeed;
      }
    } else if (this.state.mode === "follow") {
      const tx = Math.max(minX, Math.min(maxX, anya.x - anya.facing * BOKU_TUNE.followGapM));
      const diff = tx - this.state.x;
      if (Math.abs(diff) > BOKU_TUNE.stopEpsM) {
        const cap = Math.min(BOKU_TUNE.runSpeed, Math.max(BOKU_TUNE.walkSpeed, Math.abs(anya.vx) * BOKU_TUNE.followSpeedMult));
        targetVx = Math.sign(diff) * Math.min(cap, Math.abs(diff) * 4);
      }
    }

    const acc = BOKU_TUNE.groundAccel * dt;
    this.state.vx += Math.max(-acc, Math.min(acc, targetVx - this.state.vx));
    if (Math.abs(this.state.vx) > 0.08) this.state.facing = this.state.vx > 0 ? 1 : -1;
    this.state.vy = Math.max(-BOKU_TUNE.maxFallSpeed, this.state.vy - BOKU_TUNE.gravity * dt);

    const nx = Math.max(minX, Math.min(maxX, this.state.x + this.state.vx * dt));
    const bx = this.box(nx, this.state.y + 0.01);
    let resolvedX = nx;
    for (const s of solids) {
      if (s.isGround || !overlap(bx, s)) continue;
      resolvedX = nx > this.state.x ? Math.min(resolvedX, s.x0 - hw - 1e-4) : Math.max(resolvedX, s.x1 + hw + 1e-4);
      this.state.vx = 0;
    }
    this.state.x = Math.max(minX, Math.min(maxX, resolvedX));

    const ny = this.state.y + this.state.vy * dt;
    const by = this.box(this.state.x, ny);
    this.state.grounded = false;
    for (const s of solids) {
      if (!overlap(by, s)) continue;
      if (this.state.vy <= 0 && this.state.y >= s.y1 - 0.08) {
        this.state.y = s.y1;
        this.state.vy = 0;
        this.state.grounded = true;
        return;
      }
      if (this.state.vy > 0) {
        this.state.y = s.y0 - BOKU_TUNE.heightM - 1e-4;
        this.state.vy = 0;
        return;
      }
    }
    this.state.y = Math.max(this.level.bounds.killY, ny);
  }

  private findAutoTask(anya: PlayerState): { plateId: string; plateCenterX: number } | null {
    const gaps = this.level.smallGaps ?? [];
    const plates = this.level.pressurePlates ?? [];
    if (!gaps.length || !plates.length) return null;
    if (Math.abs(this.state.x - anya.x) > BOKU_TUNE.taskBokuRangeM) return null;

    for (const g of gaps) {
      if (BOKU_TUNE.heightM > g.h) continue;
      const gx0 = g.wallX0 ?? g.x;
      const gx1 = g.wallX1 ?? (g.x + g.w);
      const mid = (gx0 + gx1) / 2;
      const dist = anya.x < gx0 ? gx0 - anya.x : anya.x > gx1 ? anya.x - gx1 : 0;
      const facingGap = (anya.x < gx0 && anya.facing === 1) || (anya.x > gx1 && anya.facing === -1);
      if (dist > BOKU_TUNE.taskTriggerDistM || !facingGap) continue;

      const plate = plates.find((pl) => {
        if (g.targetPlateId && pl.id !== g.targetPlateId) return false;
        const pc = pl.x + (pl.w ?? 1) / 2;
        return (pc - mid) * (anya.x - mid) < 0;
      });
      if (plate) return { plateId: plate.id, plateCenterX: plate.x + (plate.w ?? 1) / 2 };
    }
    return null;
  }

  canPassGap(g: LevelSmallGap): boolean {
    return BOKU_TUNE.heightM <= g.h;
  }
}
