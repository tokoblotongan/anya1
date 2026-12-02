// Fisika kinematik Anya (murni, tanpa Three.js) — AABB vs kotak solid.
// Hitbox = PLAYER_TUNE.width × tinggi pose dari LevelData.player.
import { PLAYER_TUNE as T, CRATE_TUNE } from "../levels/levelConfig";
import type { PlayerDimensions } from "../levels/LevelSchema";

export type Box = { id: string; x0: number; y0: number; x1: number; y1: number; hangLeft?: boolean };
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
  facing: 1 | -1;
  pushing: boolean;
  climb: null | { t: number; fx: number; fy: number; tx: number; ty: number };
  coyote: number;
  jumpBuffer: number;
  frozen: number; // detik animasi interaksi (tak bisa bergerak)
};

export function createPlayer(x: number, y: number): PlayerState {
  return {
    x, y, vx: 0, vy: 0, pose: "stand", grounded: true, facing: 1, pushing: false,
    climb: null, coyote: 0, jumpBuffer: 0, frozen: 0,
  };
}

export class PlayerController {
  constructor(private dims: PlayerDimensions) {}

  height(pose: Pose): number {
    return pose === "stand" ? this.dims.standH : pose === "crouch" ? this.dims.crouchH : this.dims.crawlH;
  }

  box(p: PlayerState, x = p.x, y = p.y, pose = p.pose): Box {
    const hw = T.width / 2;
    return { id: "player", x0: x - hw, y0: y, x1: x + hw, y1: y + this.height(pose) };
  }

  step(p: PlayerState, inp: PlayerInput, dt: number, solids: Box[], pushables: Pushable[], bounds: { minX: number; maxX: number }): void {
    if (p.climb) return this.stepClimb(p, dt);
    if (p.frozen > 0) {
      p.frozen -= dt;
      inp = { move: 0, run: false, crouch: false, jumpPressed: false, actionPressed: false };
    }
    const all: Box[] = solids.concat(pushables);

    // --- pose: jongkok diam, merangkak saat bergerak; tetap rendah bila ada plafon
    let want: Pose = inp.crouch ? (Math.abs(inp.move) > 0.1 ? "crawl" : "crouch") : "stand";
    if (want === "crouch" && p.pose === "crawl" && !this.fits(p, "crouch", all)) want = "crawl";
    if (want !== "crawl" && !this.fits(p, want, all)) {
      want = this.fits(p, "crouch", all) ? "crouch" : "crawl";
    }
    p.pose = want;

    // --- horizontal
    if (Math.abs(inp.move) > 0.1) p.facing = inp.move > 0 ? 1 : -1;
    let speed = p.pose === "crawl" ? T.crawlSpeed : p.pose === "crouch" ? T.crouchSpeed : inp.run ? T.runSpeed : T.walkSpeed;
    if (p.pushing) speed = Math.min(speed, T.pushSpeed * CRATE_TUNE.massFactor);
    const target = inp.move * speed;
    const acc = p.grounded ? T.groundAccel : T.airAccel;
    p.vx += Math.max(-acc * dt, Math.min(acc * dt, target - p.vx));

    // --- lompat (dengan coyote time + jump buffer)
    p.coyote = p.grounded ? T.coyoteSec : p.coyote - dt;
    p.jumpBuffer = inp.jumpPressed ? T.jumpBufferSec : p.jumpBuffer - dt;
    if (p.jumpBuffer > 0 && p.coyote > 0 && this.fits(p, "stand", all)) {
      p.pose = "stand";
      p.vy = T.jumpVelocity;
      p.grounded = false;
      p.coyote = 0;
      p.jumpBuffer = 0;
    }
    p.vy = Math.max(-T.maxFallSpeed, p.vy - T.gravity * dt);

    // --- gerak X (dengan dorong peti)
    p.pushing = false;
    const dx = p.vx * dt;
    if (dx !== 0) {
      let nx = p.x + dx;
      const crate = p.grounded && p.pose === "stand" ? this.hitPushable(p, nx, pushables) : null;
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

    // --- gerak Y
    const ny = p.y + p.vy * dt;
    const b = this.box(p, p.x, ny);
    p.grounded = false;
    for (const s of all) {
      if (!overlap(b, s)) continue;
      if (p.vy <= 0 && p.y >= s.y1 - 0.05) {
        p.y = s.y1;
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

  /** Apakah pose muat di posisi sekarang (cek plafon). */
  fits(p: PlayerState, pose: Pose, solids: Box[]): boolean {
    const b = this.box(p, p.x, p.y + 0.01, pose);
    return !solids.some((s) => overlap(b, s));
  }

  private firstHitX(p: PlayerState, nx: number, solids: Box[]): Box | null {
    const b = this.box(p, nx, p.y + 0.01);
    let best: Box | null = null;
    for (const s of solids) {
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
