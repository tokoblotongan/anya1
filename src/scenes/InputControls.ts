// Input keyboard + tombol sentuh (ponsel). Menghasilkan PlayerInput per frame.
import type { PlayerInput } from "./PlayerController";

type Btn = "left" | "right" | "jump" | "crouch" | "action" | "run";

export class InputControls {
  private keys = new Set<string>();
  private touch = new Set<Btn>();
  private jumpLatch = false;
  private actionLatch = false;
  private runToggle = false;
  anyKey = false;

  constructor(private host: HTMLElement) {
    addEventListener("keydown", (e) => {
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " "].includes(e.key)) e.preventDefault();
      if (!e.repeat) {
        if (["ArrowUp", "w", "W", " "].includes(e.key)) this.jumpLatch = true;
        if (["e", "E", "f", "F", "Enter"].includes(e.key)) this.actionLatch = true;
      }
      this.keys.add(e.key.length === 1 ? e.key.toLowerCase() : e.key);
      this.anyKey = true;
    });
    addEventListener("keyup", (e) => this.keys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key));
    addEventListener("blur", () => { this.keys.clear(); this.touch.clear(); });
    if (matchMedia("(pointer: coarse)").matches || "ontouchstart" in window) this.buildTouchUI();
  }

  read(): PlayerInput {
    const k = this.keys;
    const t = this.touch;
    const left = k.has("ArrowLeft") || k.has("a") || t.has("left");
    const right = k.has("ArrowRight") || k.has("d") || t.has("right");
    const inp: PlayerInput = {
      move: (right ? 1 : 0) - (left ? 1 : 0),
      run: k.has("Shift") || this.runToggle,
      crouch: k.has("ArrowDown") || k.has("s") || k.has("Control") || k.has("c") || t.has("crouch"),
      jumpPressed: this.jumpLatch,
      actionPressed: this.actionLatch,
    };
    this.jumpLatch = false;
    this.actionLatch = false;
    return inp;
  }

  private buildTouchUI(): void {
    const ui = document.createElement("div");
    ui.className = "touch-ui";
    const mk = (b: Btn, label: string, cls: string) => {
      const el = document.createElement("button");
      el.className = `tbtn ${cls}`;
      el.innerHTML = label;
      el.setAttribute("aria-label", b);
      const down = (e: PointerEvent) => {
        e.preventDefault();
        this.anyKey = true;
        el.classList.add("on");
        if (b === "run") { this.runToggle = !this.runToggle; el.classList.toggle("latched", this.runToggle); return; }
        this.touch.add(b);
        if (b === "jump") this.jumpLatch = true;
        if (b === "action") this.actionLatch = true;
      };
      const up = (e: PointerEvent) => { e.preventDefault(); el.classList.remove("on"); this.touch.delete(b); };
      el.addEventListener("pointerdown", down);
      el.addEventListener("pointerup", up);
      el.addEventListener("pointercancel", up);
      el.addEventListener("pointerleave", up);
      el.addEventListener("contextmenu", (e) => e.preventDefault());
      ui.appendChild(el);
    };
    const svg = (d: string) => `<svg viewBox="0 0 24 24" width="26" height="26"><path d="${d}" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    mk("left", svg("M15 5l-7 7 7 7"), "l");
    mk("right", svg("M9 5l7 7-7 7"), "r");
    mk("run", svg("M5 6l6 6-6 6M12 6l6 6-6 6"), "run");
    mk("crouch", svg("M6 9l6 6 6-6"), "crouch");
    mk("action", svg("M8 13V6a1.5 1.5 0 013 0v5M11 11V4.5a1.5 1.5 0 013 0V11M14 11V6a1.5 1.5 0 013 0v7c0 4-2.5 7-6 7s-5-2-6.5-5L3 11.5a1.5 1.5 0 012.5-1.5L8 13"), "act");
    mk("jump", svg("M6 15l6-6 6 6"), "jump");
    this.host.appendChild(ui);
  }
}
