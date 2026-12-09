// Input isyarat pendamping Level 2 (Siul = KeyV, Tahan = KeyB) + 2 tombol ikon sentuh tanpa teks, lewat ListenerBag.
import { LV2_KEYS } from "../levels/level2Tune";
import { ListenerBag } from "./ListenerBag";

export type CompanionSignals = { whistlePressed: boolean; holdPressed: boolean };

export class Level2Input {
  private whistleLatch = false;
  private holdLatch = false;
  private bag = new ListenerBag();
  private addedBtns: HTMLElement[] = [];

  constructor(host: HTMLElement) {
    this.bag.on(window, "keydown", (ev) => {
      const e = ev as KeyboardEvent;
      if (e.repeat) return;
      if (e.code === LV2_KEYS.whistleCode) this.whistleLatch = true;
      else if (e.code === LV2_KEYS.holdCode) this.holdLatch = true;
    });
    const ui = host.querySelector(".touch-ui");
    if (ui) this.attachTouchButtons(ui);
  }

  private attachTouchButtons(ui: Element): void {
    const svg = (d: string) =>
      `<svg viewBox="0 0 24 24" width="24" height="24"><path d="${d}" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    const mk = (aria: string, icon: string, rightPx: number, bottomPx: number, onTrigger: () => void) => {
      const el = document.createElement("button");
      el.className = "tbtn";
      el.style.cssText = `right:calc(max(16px, env(safe-area-inset-right)) + ${rightPx}px);bottom:calc(${bottomPx}px + env(safe-area-inset-bottom));width:52px;height:52px;`;
      el.setAttribute("aria-label", aria);
      el.innerHTML = icon;
      this.bag.on(el, "pointerdown", (ev) => { ev.preventDefault(); el.classList.add("on"); onTrigger(); });
      const up = (ev: Event) => { ev.preventDefault(); el.classList.remove("on"); };
      this.bag.on(el, "pointerup", up);
      this.bag.on(el, "pointercancel", up);
      this.bag.on(el, "pointerleave", up);
      this.bag.on(el, "contextmenu", (ev) => ev.preventDefault());
      ui.appendChild(el);
      this.addedBtns.push(el);
    };
    mk("siul", svg("M3 11h5l4-4v10l-4-4H3zM16 9a4 4 0 010 6M19 7a7 7 0 010 10"), 14, 184, () => (this.whistleLatch = true));
    mk("tahan", svg("M6 5v14M10 4v12M14 4v12M18 7v9a4 4 0 01-4 4H9a3 3 0 01-3-3"), 76, 184, () => (this.holdLatch = true));
  }

  readSignals(): CompanionSignals {
    const out = { whistlePressed: this.whistleLatch, holdPressed: this.holdLatch };
    this.whistleLatch = false;
    this.holdLatch = false;
    return out;
  }

  dispose(): void {
    this.bag.removeAll();
    for (const el of this.addedBtns) el.remove();
    this.addedBtns.length = 0;
  }
}
