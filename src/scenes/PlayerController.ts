// Fisika kinematik Anya (murni, tanpa Three.js) — AABB vs kotak solid + tinggi tanah groundY(x).
// Hitbox = PLAYER_TUNE.width × tinggi pose dari LevelData.player.
import { PLAYER_TUNE as T, CRATE_TUNE, TERRAIN_TUNE } from "../levels/levelConfig";
import type { PlayerDimensions } from "../levels/LevelSchema";
import type { TerrainSampler } from "../levels/Terrain";

export type Box = { id: string; x0: number; y0: number; x1: number; y1: number; hangLeft?: boolean; isGround?: boolean };
export type Pushable = Box & { w: number; h: number };
export type Pose = "stand" | "crouch" | "crawl";

export type PlayerInput = {
  move: number; // -1..1
  run: boolean;
  crouch: boolean;
  jumpPressed: boolean;
  actionPressed: boolean;
};

export type PlayerState = {
  x: number; // tengah bawah (kaki)
  y: number;
  vx: number;
  vy: number;
  pose: Pose;
  grounded: boolean;
  sliding: boolean;
  facing: 1 | -1;
  pushing: boolean;
  climb: null | { t: number; fx: number; fy: number; tx: number; ty: number };
  coyote: number;
  jumpBuffer: number;
  frozen: number; // detik animasi interaksi (tak bisa bergerak)
};

export function createPlayer(x: number, y: number): PlayerState {
  return {
    x, y, vx: 0, vy: 0, pose: "stand", grounded: true, sliding: false, facing: 1, pushing: false,
    climb: null, coyote: 0, jumpBuffer: 0, frozen: 0,
  };
}

export class PlayerController {
  constructor(private dims: PlayerDimensions, private terrain?: TerrainSampler) {}

  height(pose: Pose): number {
    return pose === "stand" ? this.dims.standH : pose === "crouch" ? this.dims.crouchH : this.dims.crawlH;
  }

  box(p: PlayerState, x = p.x, y = p.y, pose = p.pose): Box {
    const hw = T.width / 2;
    return { id: "player", x0: x - hw, y0: y, x1: x + hw, y1: y + this.height(pose) };
  }

  private groundAt(x: number): number {
    return TERRAIN_TUNE.enabled && this.terrain ? this.terrain.groundY(x) : 0;
  }

  private overGround(x: number, solids: Box[]): boolean {
    const hw = T.width / 2;
    return solids.some((s) => s.isGround && x + hw > s.x0 && x - hw < s.x1);
  }

  step(p: PlayerState, inp: PlayerInput, dt: number, solids: Box[], pushables: Pushable[], bounds: { minX: number; maxX: number }): void {
    if (p.climb) return this.stepClimb(p, dt);
    if (p.frozen > 0) {
      p.frozen -= dt;
      inp = { move: 0, run: false, crouch: false, jumpPressed: false, actionPressed: false };
    }
    const all: Box[] = solids.concat(pushables);
    const useTerrain = TERRAIN_TUNE.enabled && !!this.terrain;

    // --- cek meluncur (slide): hanya terpicu di turunan (searah gerak turun atau diam di lereng turun)
    const slope = useTerrain && p.grounded && this.overGround(p.x, solids) ? this.terrain!.slopeDegAt(p.x) : { deg: 0, downhillDir: 0 as const };
    const moveDir = Math.abs(inp.move) > 0.1 ? Math.sign(inp.move) : 0;
    const movingDownhill = slope.downhillDir !== 0 && (moveDir === 0 || moveDir === slope.downhillDir);
    if (!p.grounded) p.sliding = false;
    else if (!p.sliding && slope.deg > TERRAIN_TUNE.slideStartDeg && movingDownhill) p.sliding = true;
    else if (p.sliding && ((slope.deg < TERRAIN_TUNE.slideEndDeg && Math.abs(p.vx) < T.walkSpeed * 0.7) || (slope.downhillDir !== 0 && moveDir === -slope.downhillDir && Math.abs(p.vx) < T.walkSpeed))) {
      p.sliding = false;
    }

    // --- pose: jongkok/merangkak hanya dari input pemain atau plafon; saat sliding hitbox = crouch
    let want: Pose = p.sliding ? "crouch" : inp.crouch ? (Math.abs(inp.move) > 0.1 ? "crawl" : "crouch") : "stand";
    if (want === "crouch" && p.pose === "crawl" && !this.fits(p, "crouch", all)) want = "crawl";
    if (want !== "crawl" && !this.fits(p, want, all)) {
      want = this.fits(p, "crouch", all) ? "crouch" : "crawl";
    }
    p.pose = want;

    // --- horizontal
    if (p.sliding) {
      const m = this.terrain!.slopeAt(p.x);
      const sinA = Math.abs(m) / Math.hypot(1, m);
      const dir = slope.downhillDir || (Math.sign(p.vx) as -1 | 0 | 1);
      if (Math.abs(p.vx) > 0.2) p.facing = p.vx > 0 ? 1 : -1;
      else if (dir !== 0) p.facing = dir;
      p.vx += dir * T.gravity * sinA * TERRAIN_TUNE.slideAccelK * dt;
      p.vx += inp.move * T.groundAccel * TERRAIN_TUNE.steerK * dt;
      const flatBoost = this.terrain!.isFlat(p.x) ? 4.5 : 1.0;
      const fric = Math.max(0, 1 - TERRAIN_TUNE.slideFriction * flatBoost * dt);
      p.vx *= fric;
      p.vx = Math.max(-TERRAIN_TUNE.maxSlideSpeed, Math.min(TERRAIN_TUNE.maxSlideSpeed, p.vx));
    } else {
      if (Math.abs(inp.move) > 0.1) p.facing = inp.move > 0 ? 1 : -1;
      let speed = p.pose === "crawl" ? T.crawlSpeed : p.pose === "crouch" ? T.crouchSpeed : inp.run ? T.runSpeed : T.walkSpeed;
      if (useTerrain && p.grounded && slope.downhillDir !== 0 && moveDir === -slope.downhillDir) {
        if (slope.deg > TERRAIN_TUNE.climbMaxDeg) speed = 0;
        else speed *= Math.max(0.45, 1 - (slope.deg / 25) * TERRAIN_TUNE.climbSpeedK);
      }
      if (p.pushing) speed = Math.min(speed, T.pushSpeed * CRATE_TUNE.massFactor);
      const target = inp.move * speed;
      const acc = p.grounded ? T.groundAccel : T.airAccel;
      p.vx += Math.max(-acc * dt, Math.min(acc * dt, target - p.vx));
    }

    // --- lompat (dengan coyote time + jump buffer)
    p.coyote = p.grounded ? T.coyoteSec : p.coyote - dt;
    p.jumpBuffer = inp.jumpPressed ? T.jumpBufferSec : p.jumpBuffer - dt;
    if (p.jumpBuffer > 0 && p.coyote > 0 && this.fits(p, "stand", all)) {
      p.pose = "stand";
      p.vy = T.jumpVelocity;
      p.grounded = false;
      p.sliding = false;
      p.coyote = 0;
      p.jumpBuffer = 0;
    }
    p.vy = Math.max(-T.maxFallSpeed, p.vy - T.gravity * dt);

    // --- gerak X (dengan dorong peti)
    p.pushing = false;
    const prevX = p.x;
    const prevGy = this.groundAt(prevX);
    const dx = p.vx * dt;
    if (dx !== 0) {
      let nx = p.x + dx;
      const crate = p.grounded && p.pose === "stand" && !p.sliding ? this.hitPushable(p, nx, pushables) : null;
      if (crate) {
        this.pushCrate(crate, dx, solids.concat(pushables.filter((c) => c !== crate)));
        p.pushing = true;
      }
      const hit = this.firstHitX(p, nx, all);
      if (hit) {
        nx = dx > 0 ? hit.x0 - T.width / 2 - 1e-4 : hit.x1 + T.width / 2 + 1e-4;
        if (!p.grounded && hit.hangLeft && dx > 0 && inp.move > 0) this.tryLedge(p, hit);
        p.vx = 0;
      }
      if (!p.climb) p.x = Math.max(bounds.minX, Math.min(bounds.maxX, nx));
    }
    if (p.climb) return;

    // --- gerak Y (mempertimbangkan tinggi tanah groundY(x))
    const gy = this.groundAt(p.x);
    const onGround = this.overGround(p.x, solids);
    if (useTerrain && p.grounded && onGround && p.vy <= 0 && Math.abs(p.y - prevGy) < 0.06) {
      const dyG = gy - prevGy;
      if (dyG >= -TERRAIN_TUNE.snapDownM && dyG <= 0.35) {
        p.y = gy;
        p.vy = 0;
        p.grounded = true;
        return;
      }
    }

    const ny = p.y + p.vy * dt;
    const b = this.box(p, p.x, ny);
    p.grounded = false;
    for (const s of all) {
      const top = s.isGround && useTerrain ? gy : s.y1;
      const checkBox = s.isGround && useTerrain ? { ...s, y1: top } : s;
      if (!overlap(b, checkBox)) continue;
      if (p.vy <= 0 && p.y >= top - 0.05) {
        p.y = top;
        p.vy = 0;
        p.grounded = true;
        return;
      }
      if (p.vy > 0) {
        p.y = s.y0 - this.height(p.pose) - 1e-4;
        p.vy = 0;
        return;
      }
    }
    p.y = ny;
  }

  /** Apakah pose muat di posisi sekarang (cek plafon/dinding, bukan kotak dasar tanah). */
  fits(p: PlayerState, pose: Pose, solids: Box[]): boolean {
    const b = this.box(p, p.x, p.y + 0.01, pose);
    return !solids.some((s) => !s.isGround && overlap(b, s));
  }

  private firstHitX(p: PlayerState, nx: number, solids: Box[]): Box | null {
    // Jangan menaikkan kotak cek ke atas saat merangkak/jongkok agar celah rendah seperti pagar tetap bisa dilewati
    const stepUp = TERRAIN_TUNE.enabled && p.pose === "stand" && !p.sliding ? 0.08 : 0.01;
    const b = this.box(p, nx, p.y + stepUp);
    let best: Box | null = null;
    for (const s of solids) {
      if (s.isGround) continue;
      if (!overlap(b, s)) continue;
      if (!best || (nx > p.x ? s.x0 < best.x0 : s.x1 > best.x1)) best = s;
    }
    return best;
  }

  private hitPushable(p: PlayerState, nx: number, crates: Pushable[]): Pushable | null {
    const b = this.box(p, nx, p.y + 0.01);
    return crates.find((c) => overlap(b, c) && Math.abs(c.y0 - p.y) < 0.1) ?? null;
  }

  private pushCrate(c: Pushable, dx: number, blockers: Box[]): void {
    let nx0 = c.x0 + dx;
    const moved: Box = { id: c.id, x0: nx0, y0: c.y0 + 0.01, x1: nx0 + c.w, y1: c.y1 };
    for (const s of blockers) {
      if (!overlap(moved, s)) continue;
      nx0 = dx > 0 ? Math.min(nx0, s.x0 - c.w) : Math.max(nx0, s.x1);
    }
    c.x0 = nx0;
    c.x1 = nx0 + c.w;
  }

  private tryLedge(p: PlayerState, wall: Box): void {
    const reachTop = p.y + this.dims.standH + T.ledgeReachAboveHead;
    if (wall.y1 > reachTop || wall.y1 <= p.y + 0.2) return;
    p.climb = { t: 0, fx: p.x, fy: p.y, tx: wall.x0 + T.width, ty: wall.y1 };
    p.vx = 0;
    p.vy = 0;
  }

  private stepClimb(p: PlayerState, dt: number): void {
    const c = p.climb!;
    c.t = Math.min(1, c.t + dt / T.climbSec);
    const up = Math.min(1, c.t / 0.7); // naik dulu, lalu geser ke atas tepi
    const over = Math.max(0, (c.t - 0.6) / 0.4);
    p.y = c.fy + (c.ty - c.fy) * easeOut(up);
    p.x = c.fx + (c.tx - c.fx) * easeOut(over);
    p.pose = "stand";
    if (c.t >= 1) {
      p.climb = null;
      p.grounded = true;
      p.y = c.ty;
    }
  }
}

export function overlap(a: Box, b: Box): boolean {
  return a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
}

const easeOut = (t: number) => 1 - (1 - t) * (1 - t);
