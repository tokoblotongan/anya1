// Input isyarat pendamping Level 2 (Siul = KeyV, Tahan = KeyB, Peluk = KeyH) + 3 tombol ikon sentuh tanpa teks.
import { LV2_KEYS } from "../levels/level2Tune";
import { ListenerBag } from "./ListenerBag";

export type CompanionSignals = { whistlePressed: boolean; holdPressed: boolean; hugPressed: boolean };

export class Level2Input {
  private whistleLatch = false;
  private holdLatch = false;
  private hugLatch = false;
  private bag = new ListenerBag();
  private addedBtns: HTMLElement[] = [];

  constructor(host: HTMLElement) {
    this.bag.on(window, "keydown", (ev) => {
      const e = ev as KeyboardEvent;
      if (e.repeat) return;
      if (e.code === LV2_KEYS.whistleCode) this.whistleLatch = true;
      else if (e.code === LV2_KEYS.holdCode) this.holdLatch = true;
      else if (e.code === LV2_KEYS.hugCode) this.hugLatch = true;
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
    mk("peluk", svg("M12 20s-7-4.5-7-10a4 4 0 017-2.6A4 4 0 0119 10c0 5.5-7 10-7 10z"), 138, 184, () => (this.hugLatch = true));
  }

  readSignals(): CompanionSignals {
    const out = { whistlePressed: this.whistleLatch, holdPressed: this.holdLatch, hugPressed: this.hugLatch };
    this.whistleLatch = false;
    this.holdLatch = false;
    this.hugLatch = false;
    return out;
  }

  dispose(): void {
    this.bag.removeAll();
    for (const el of this.addedBtns) el.remove();
    this.addedBtns.length = 0;
  }
}
