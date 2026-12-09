// Simulasi alur Level 2 (murni, tanpa Three.js): Anya, Boku (peluk), denyut kalung, pemindai, pelat, pintu, checkpoint.
import type { LevelData } from "../levels/LevelSchema";
import { BOKU_TUNE, LV2_PUZZLE_TUNE, SCANNER_TUNE } from "../levels/level2Tune";
import { createTerrainSampler, type TerrainSampler } from "../levels/Terrain";
import { CompanionLogic } from "./CompanionLogic";
import type { CompanionSignals } from "./Level2Input";
import { Level2Puzzles } from "./Level2Puzzles";
import { type Box, createPlayer, PlayerController, type PlayerInput, type PlayerState, type Pushable } from "./PlayerController";
import { ResonancePulse } from "./ResonancePulse";
import { ResonanceScanner } from "./ResonanceScanner";

export type Level2Event = "checkpoint" | "levelEnd" | "jump" | "land" | "respawn" | "drown" | "caught";

const NO_SIG: CompanionSignals = { whistlePressed: false, holdPressed: false, hugPressed: false };

export class Level2Logic {
  readonly ctrl: PlayerController;
  readonly terrain: TerrainSampler;
  readonly boku: CompanionLogic;
  readonly pulse: ResonancePulse;
  readonly scanners: ResonanceScanner;
  readonly puzzles: Level2Puzzles;
  player: PlayerState;
  crates: Pushable[] = [];
  time = 0;
  cp = -1;
  fade = 0;
  finished = false;
  caughtT = -1;
  events: Level2Event[] = [];
  private fadeT = -1;
  private solidsStatic: Box[];

  constructor(readonly level: LevelData) {
    this.terrain = createTerrainSampler(level);
    this.ctrl = new PlayerController(level.player, this.terrain);
    this.player = createPlayer(level.spawn.x, level.spawn.y);
    this.boku = new CompanionLogic(level);
    this.pulse = new ResonancePulse();
    this.scanners = new ResonanceScanner(level);
    this.puzzles = new Level2Puzzles(level);
    this.solidsStatic = buildSolids(level);
    this.scanners.update(0, this.boku.state.x, this.pulse);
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

  step(dt: number, inp: PlayerInput, signals: CompanionSignals = NO_SIG): void {
    if (this.finished) return;
    if (this.caughtT >= 0) {
      this.caughtT += dt;
      if (this.caughtT >= SCANNER_TUNE.caughtFreezeSec) {
        this.caughtT = -1;
        this.respawn();
      }
      return;
    }
    this.time += dt;
    this.pulse.update(this.time);
    if (this.fadeT >= 0) return this.stepFade(dt);

    const p = this.player;
    const prevX = p.x;
    const wasGrounded = p.grounded;
    const hugging = this.boku.isHugging;
    if (hugging) p.vx /= BOKU_TUNE.hugSpeedK;
    if (inp.jumpPressed && p.grounded) this.events.push("jump");
    this.ctrl.step(p, inp, dt, this.solids(), this.crates, this.level.bounds);
    if (!wasGrounded && p.grounded) this.events.push("land");

    if (hugging) {
      p.vx *= BOKU_TUNE.hugSpeedK;
      const moved = p.x - prevX;
      if (!p.climb && moved !== 0) {
        p.x = Math.max(this.level.bounds.minX, Math.min(this.level.bounds.maxX, prevX + moved * BOKU_TUNE.hugSpeedK));
      }
    }

    this.boku.step(dt, p, this.solidsForBoku(), signals);
    if (!hugging && this.boku.isHugging) p.vx *= BOKU_TUNE.hugSpeedK;
    this.pulse.muffled = this.boku.isHugging;
    this.puzzles.step(dt, p, this.ctrl.height(p.pose), this.boku.state, this.crates);

    if (this.scanners.update(this.time, this.boku.state.x, this.pulse)) {
      this.caughtT = 0;
      this.events.push("caught");
      return;
    }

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

  respawn(emit = true): void {
    const c = this.level.checkpoints[Math.max(0, this.cp)];
    Object.assign(this.player, createPlayer(c.x, c.y));
    this.boku.respawnNear(c.x, c.y);
    this.pulse.muffled = false;
    this.caughtT = -1;
    this.scanners.clearAlert();
    if (emit) this.events.push("respawn");
  }

  warpTo(cpIndex: number): void {
    this.cp = Math.max(0, Math.min(this.level.checkpoints.length - 1, cpIndex));
    this.events.length = 0;
    this.respawn(false);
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
