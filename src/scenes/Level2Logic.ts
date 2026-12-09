// Simulasi alur Level 2 (murni, tanpa Three.js): Anya, Boku, pelat tekanan, pintu hidrolik, checkpoint, respawn.
import type { LevelData } from "../levels/LevelSchema";
import { LV2_PUZZLE_TUNE } from "../levels/level2Tune";
import { createTerrainSampler, type TerrainSampler } from "../levels/Terrain";
import { CompanionLogic } from "./CompanionLogic";
import type { CompanionSignals } from "./Level2Input";
import { Level2Puzzles } from "./Level2Puzzles";
import { type Box, createPlayer, PlayerController, type PlayerInput, type PlayerState, type Pushable } from "./PlayerController";

export type Level2Event = "checkpoint" | "levelEnd" | "jump" | "land" | "respawn" | "drown";

export class Level2Logic {
  readonly ctrl: PlayerController;
  readonly terrain: TerrainSampler;
  readonly boku: CompanionLogic;
  readonly puzzles: Level2Puzzles;
  player: PlayerState;
  crates: Pushable[] = [];
  time = 0;
  cp = -1;
  fade = 0;
  finished = false;
  events: Level2Event[] = [];
  private fadeT = -1;
  private solidsStatic: Box[];

  constructor(readonly level: LevelData) {
    this.terrain = createTerrainSampler(level);
    this.ctrl = new PlayerController(level.player, this.terrain);
    this.player = createPlayer(level.spawn.x, level.spawn.y);
    this.boku = new CompanionLogic(level);
    this.puzzles = new Level2Puzzles(level);
    this.solidsStatic = buildSolids(level);
  }

  solids(): Box[] {
    const out = this.solidsStatic.slice();
    for (const d of this.puzzles.doors) {
      if (this.puzzles.isDoorSolid(d)) {
        out.push({ id: d.def.id, x0: d.def.x, y0: d.def.y, x1: d.def.x + d.def.w, y1: d.def.y + d.def.h });
      }
    }
    for (const g of this.level.smallGaps ?? []) {
      const door = g.doorId ? this.puzzles.doors.find((d) => d.def.id === g.doorId) : undefined;
      if (!door || this.puzzles.isDoorSolid(door)) {
        out.push({
          id: g.id,
          x0: g.wallX0 ?? g.x,
          y0: g.y + g.h,
          x1: g.wallX1 ?? (g.x + g.w),
          y1: g.y + (g.wallH ?? LV2_PUZZLE_TUNE.wallHeightM),
        });
      }
    }
    return out;
  }

  solidsForBoku(): Box[] {
    const out = this.solidsStatic.slice();
    const gaps = this.level.smallGaps ?? [];
    for (const g of gaps) {
      const y0 = this.boku.canPassGap(g) ? g.y + g.h : g.y;
      out.push({
        id: g.id,
        x0: g.wallX0 ?? g.x,
        y0,
        x1: g.wallX1 ?? (g.x + g.w),
        y1: g.y + (g.wallH ?? LV2_PUZZLE_TUNE.wallHeightM),
      });
    }
    for (const d of this.puzzles.doors) {
      if (!this.puzzles.isDoorSolid(d)) continue;
      const bypassed = gaps.some((g) => g.doorId === d.def.id && this.boku.canPassGap(g));
      if (!bypassed) out.push({ id: d.def.id, x0: d.def.x, y0: d.def.y, x1: d.def.x + d.def.w, y1: d.def.y + d.def.h });
    }
    return out;
  }

  step(dt: number, inp: PlayerInput, signals: CompanionSignals = { whistlePressed: false, holdPressed: false }): void {
    this.time += dt;
    if (this.finished) return;
    if (this.fadeT >= 0) return this.stepFade(dt);
    const p = this.player;
    const wasGrounded = p.grounded;
    if (inp.jumpPressed && p.grounded) this.events.push("jump");
    this.ctrl.step(p, inp, dt, this.solids(), this.crates, this.level.bounds);
    if (!wasGrounded && p.grounded) this.events.push("land");
    this.boku.step(dt, p, this.solidsForBoku(), signals);
    this.puzzles.step(dt, p, this.ctrl.height(p.pose), this.boku.state, this.crates);
    this.stepCheckpoints();
    this.stepTriggers();
    if (p.y < this.level.bounds.killY) {
      this.events.push("drown");
      this.fadeT = 0;
    }
  }

  private stepCheckpoints(): void {
    const p = this.player;
    const cps = this.level.checkpoints;
    for (let i = this.cp + 1; i < cps.length; i++) {
      if (p.x >= cps[i].x && p.grounded && Math.abs(p.y - cps[i].y) < 0.6) {
        this.cp = i;
        this.events.push("checkpoint");
      }
    }
  }

  private stepTriggers(): void {
    const p = this.player;
    for (const t of this.level.triggers) {
      if (t.kind === "levelEnd" && p.x >= t.x && !this.finished) {
        this.finished = true;
        this.events.push("levelEnd");
      }
    }
  }

  private stepFade(dt: number): void {
    const dur = this.level.rules.respawnFadeSec;
    const before = this.fadeT;
    this.fadeT += dt;
    if (before < dur / 2 && this.fadeT >= dur / 2) this.respawn();
    this.fade = this.fadeT < dur / 2 ? this.fadeT / (dur / 2) : Math.max(0, 1 - (this.fadeT - dur / 2) / (dur / 2));
    if (this.fadeT >= dur) {
      this.fadeT = -1;
      this.fade = 0;
    }
  }

  respawn(): void {
    const c = this.level.checkpoints[Math.max(0, this.cp)];
    Object.assign(this.player, createPlayer(c.x, c.y));
    this.boku.respawnNear(c.x, c.y);
    this.events.push("respawn");
  }

  warpTo(cpIndex: number): void {
    this.cp = Math.max(0, Math.min(this.level.checkpoints.length - 1, cpIndex));
    this.respawn();
  }
}

function buildSolids(level: LevelData): Box[] {
  const out: Box[] = [];
  for (const pl of level.platforms) {
    if (pl.kind === "catwalk") continue;
    out.push({
      id: pl.id, x0: pl.x, y0: pl.y, x1: pl.x + pl.w, y1: pl.y + pl.h,
      hangLeft: pl.hangableLeftEdge, isGround: pl.kind === "ground",
    });
  }
  return out;
}
