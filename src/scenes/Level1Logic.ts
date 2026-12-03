// Simulasi alur Level 1 (murni, tanpa Three.js) — bisa diuji headless.
// Level1Scene hanya membaca state ini untuk render + memutar event audio/visual.
import type { LevelData, LevelProp } from "../levels/LevelSchema";
import { DETECT_TUNE, DOG_TUNE, PLAYER_TUNE, TERRAIN_TUNE } from "../levels/levelConfig";
import { createTerrainSampler, type TerrainSampler } from "../levels/Terrain";
import { type Box, createPlayer, PlayerController, type PlayerInput, type PlayerState, type Pushable } from "./PlayerController";
import {
  createSentry, hearNoise, isHidden, litBySearchlight, noiseRadius, sentrySees, type SentryState, stepSentry,
} from "./Detection";

export type GameEvent =
  | "caught" | "respawn" | "checkpoint" | "rescueStart" | "rescued" | "alarm"
  | "gateUnlock" | "gateClosed" | "levelEnd" | "jump" | "land" | "drown";

export type DogState = { x: number; y: number; vx: number; facing: 1 | -1; free: boolean; crawl: boolean };

export class Level1Logic {
  readonly ctrl: PlayerController;
  readonly terrain: TerrainSampler;
  player: PlayerState;
  crates: Pushable[];
  sentries: SentryState[];
  lightOn: Record<string, boolean> = {};
  dog: DogState;
  time = 0;
  lit = 0; // 0..1 meter ketahuan
  hidden = false;
  cp = 0;
  alarm = false;
  gateOpen = 0; // 0 tertutup .. 1 terbuka
  gateState: "locked" | "opening" | "open" | "closing" | "sealed" = "locked";
  fade = 0; // 0..1 layar hitam
  private fadeT = -1;
  finished = false;
  events: GameEvent[] = [];
  private solidsStatic: Box[];
  private cage: LevelProp;
  private gate: LevelProp;
  private lastRun = false;

  constructor(readonly level: LevelData) {
    this.terrain = createTerrainSampler(level);
    this.ctrl = new PlayerController(level.player, this.terrain);
    const spawnY = TERRAIN_TUNE.enabled ? this.terrain.groundY(level.spawn.x) : level.spawn.y;
    this.player = createPlayer(level.spawn.x, spawnY);
    this.crates = level.props.filter((p) => p.pushable).map((p) => ({
      id: p.id, x0: p.x, y0: p.y, x1: p.x + p.w, y1: p.y + p.h, w: p.w, h: p.h,
    }));
    this.sentries = level.sentries.map(createSentry);
    for (const l of level.searchlights) this.lightOn[l.id] = l.enabled;
    this.cage = level.props.find((p) => p.interactable === "rescueDog")!;
    this.gate = level.props.find((p) => p.interactable === "unlockGate")!;
    this.dog = { x: this.cage.x + this.cage.w / 2, y: this.cage.y, vx: 0, facing: -1, free: false, crawl: false };
    this.solidsStatic = buildStaticSolids(level);
  }

  solids(): Box[] {
    const s = this.solidsStatic.slice();
    if (this.gateOpen < 0.7) {
      const g = this.gate;
      s.push({ id: g.id, x0: g.x, y0: g.y + g.h * this.gateOpen, x1: g.x + g.w, y1: g.y + g.h + 2 });
    }
    return s;
  }

  step(dt: number, inp: PlayerInput): void {
    this.time += dt;
    if (this.finished) return;
    if (this.fadeT >= 0) return this.stepFade(dt);
    const p = this.player;
    const wasGrounded = p.grounded;
    this.lastRun = inp.run;
    if (inp.jumpPressed && p.grounded) this.events.push("jump");
    this.ctrl.step(p, inp, dt, this.solids(), this.crates, this.level.bounds);
    if (!wasGrounded && p.grounded) this.events.push("land");

    this.stepInteract(inp);
    this.stepGate(dt);
    for (const s of this.sentries) {
      stepSentry(s, dt);
      hearNoise(s, p, noiseRadius(p, this.lastRun, this.level.rules.noiseRadiusM));
    }
    this.stepDog(dt);
    this.stepCheckpoints();
    this.stepTriggers();
    this.stepHazards();
    this.stepDetection(dt);
  }

  private stepInteract(inp: PlayerInput): void {
    const p = this.player;
    if (!inp.actionPressed || p.frozen > 0 || !p.grounded) return;
    const near = (pr: LevelProp) => Math.abs(p.x - (pr.x + pr.w / 2)) < PLAYER_TUNE.interactRange && Math.abs(p.y - pr.y) < 0.5;
    if (!this.dog.free && near(this.cage)) {
      p.frozen = PLAYER_TUNE.rescueSec;
      p.facing = p.x < this.cage.x + this.cage.w / 2 ? 1 : -1;
      this.events.push("rescueStart");
      this.dog.free = true;
      this.pendingAlarm = PLAYER_TUNE.rescueSec;
    } else if (this.dog.free && this.gateState === "locked" && near(this.gate)) {
      p.frozen = PLAYER_TUNE.unlockSec;
      this.gateState = "opening";
      this.events.push("gateUnlock");
    }
  }
  private pendingAlarm = -1;

  private stepGate(dt: number): void {
    if (this.pendingAlarm > 0) {
      this.pendingAlarm -= dt;
      if (this.pendingAlarm <= 0) {
        this.alarm = true;
        for (const l of this.level.searchlights) if (!l.enabled) this.lightOn[l.id] = true;
        this.events.push("rescued", "alarm");
      }
    }
    if (this.gateState === "opening") {
      this.gateOpen = Math.min(1, this.gateOpen + dt / DETECT_TUNE.gateOpenSec);
      if (this.gateOpen >= 1) this.gateState = "open";
    } else if (this.gateState === "closing") {
      this.gateOpen = Math.max(0, this.gateOpen - dt / DETECT_TUNE.gateCloseSec);
      if (this.gateOpen <= 0) {
        this.gateState = "sealed";
        this.events.push("gateClosed");
      }
    }
  }

  private stepDog(dt: number): void {
    const d = this.dog;
    const p = this.player;
    if (!d.free) return;
    if (p.frozen > 0 && this.pendingAlarm > 0) return; // masih dipeluk
    const tx = p.x - p.facing * DOG_TUNE.followGap;
    const diff = tx - d.x;
    if (Math.abs(p.x - d.x) > DOG_TUNE.teleportIfFarM || (Math.abs(p.y - d.y) > 2.5 && p.grounded)) {
      d.x = tx;
      d.y = p.y;
      d.vx = 0;
      return;
    }
    const want = Math.abs(diff) < 0.15 ? 0 : Math.sign(diff) * Math.min(DOG_TUNE.maxSpeed, Math.abs(diff) * 3);
    d.vx += (want - d.vx) * Math.min(1, dt * 8);
    d.x += d.vx * dt;
    if (Math.abs(d.vx) > 0.2) d.facing = d.vx > 0 ? 1 : -1;
    const top = groundTopAt(this.solids(), d.x, p.y + 0.6, TERRAIN_TUNE.enabled ? this.terrain : undefined);
    d.y += (top - d.y) * Math.min(1, dt * 14);
    d.crawl = p.pose !== "stand";
  }

  private stepCheckpoints(): void {
    const p = this.player;
    const cps = this.level.checkpoints;
    for (let i = this.cp + 1; i < cps.length; i++) {
      const cy = TERRAIN_TUNE.enabled ? Math.max(cps[i].y, this.terrain.groundY(cps[i].x)) : cps[i].y;
      if (p.x >= cps[i].x && p.grounded && Math.abs(p.y - cy) < 0.6) {
        this.cp = i;
        this.events.push("checkpoint");
      }
    }
  }

  private stepTriggers(): void {
    const p = this.player;
    for (const t of this.level.triggers) {
      if (p.x < t.x) continue;
      if (t.kind === "gateClose" && this.gateState === "open") {
        this.gateState = "closing";
        if (this.dog.x < this.gate.x + 1) this.dog.x = p.x - 1; // anjing ikut melompat masuk
      }
      if (t.kind === "levelEnd" && this.gateState === "sealed" && !this.finished) {
        this.finished = true;
        this.events.push("levelEnd");
      }
    }
  }

  private stepHazards(): void {
    const p = this.player;
    for (const h of this.level.hazards) {
      if (p.x > h.x && p.x < h.x + h.w && p.y < -h.depth + 0.3) return this.caught("drown");
    }
    if (p.y < this.level.bounds.killY) this.caught("drown");
  }

  private stepDetection(dt: number): void {
    const p = this.player;
    const rules = this.level.rules;
    this.hidden = isHidden(p, this.level.props);
    const h = this.ctrl.height(p.pose);
    let seen = false;
    if (rules.caughtBy.includes("light")) {
      for (const l of this.level.searchlights) seen ||= litBySearchlight(l, this.lightOn[l.id], this.time, p, this.hidden);
    }
    if (rules.caughtBy.includes("sentry")) {
      for (const s of this.sentries) seen ||= sentrySees(s, p, h, this.hidden);
    }
    if (seen) this.lit += dt / rules.caughtAfterLitSec;
    else this.lit = Math.max(0, this.lit - dt * DETECT_TUNE.litDecayRate);
    if (this.lit >= 1) this.caught("caught");
  }

  private caught(ev: "caught" | "drown"): void {
    if (this.fadeT >= 0) return;
    this.events.push(ev);
    this.fadeT = 0;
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

  private respawn(): void {
    const c = this.level.checkpoints[this.cp];
    const cy = TERRAIN_TUNE.enabled ? Math.max(c.y, this.terrain.groundY(c.x)) : c.y;
    Object.assign(this.player, createPlayer(c.x, cy));
    this.lit = 0;
    for (const s of this.sentries) Object.assign(s, createSentry(s.def));
    if (this.dog.free) Object.assign(this.dog, { x: c.x - 1, y: cy, vx: 0 });
    this.events.push("respawn");
  }

  /** Untuk debug/tes: lompat ke checkpoint tertentu. */
  warpTo(cpIndex: number): void {
    this.cp = cpIndex;
    this.respawn();
  }
}

export function buildStaticSolids(level: LevelData): Box[] {
  const out: Box[] = [];
  for (const pl of level.platforms) {
    if (pl.kind === "catwalk") continue; // jalur penjaga, tidak bisa dipijak Anya
    out.push({
      id: pl.id, x0: pl.x, y0: pl.y, x1: pl.x + pl.w, y1: pl.y + pl.h,
      hangLeft: pl.hangableLeftEdge, isGround: pl.kind === "ground",
    });
  }
  for (const pr of level.props) {
    if (pr.crawlUnderClearance !== undefined) {
      out.push({ id: pr.id, x0: pr.x, y0: pr.y + pr.crawlUnderClearance, x1: pr.x + pr.w, y1: pr.y + pr.h });
    }
  }
  return out;
}

export function groundTopAt(solids: Box[], x: number, maxY: number, terrain?: TerrainSampler): number {
  let top = -99;
  for (const s of solids) {
    const sy1 = s.isGround && terrain ? terrain.groundY(x) : s.y1;
    if (x >= s.x0 && x <= s.x1 && sy1 <= maxY && sy1 > top) top = sy1;
  }
  return top;
}
