// Panel dev kecil di pojok kanan atas: pilih Level 1 / Level 2 dan tombol checkpoint otomatis di Level 2.
import type { LevelCheckpoint } from "../levels/LevelSchema";
import { DEV_PANEL, DEV_PANEL_TUNE as T } from "../levels/level2Tune";
import { ListenerBag } from "./ListenerBag";

export type DevPanelOptions = {
  isLevel2: boolean;
  checkpoints?: readonly LevelCheckpoint[];
  onWarp?: (cpIndex: number) => void;
};

export class DevPanel {
  private box: HTMLDivElement | null = null;
  private bag = new ListenerBag();
  private allowed = false;

  constructor(opts: DevPanelOptions) {
    const params = new URLSearchParams(location.search);
    this.allowed = DEV_PANEL && params.get("dev") !== "0";
    if (!this.allowed) return;

    const box = document.createElement("div");
    box.style.cssText = [
      "position:fixed",
      `top:${T.topPx}px`,
      `right:${T.rightPx}px`,
      `z-index:${T.zIndex}`,
      "display:flex",
      "flex-wrap:wrap",
      "justify-content:flex-end",
      `gap:${T.gapPx}px`,
      "pointer-events:auto",
    ].join(";");

    const btnCss = [
      "cursor:pointer",
      `padding:${T.padY}px ${T.padX}px`,
      `border-radius:${T.radiusPx}px`,
      `font:600 ${T.fontPx}px/1.2 system-ui,sans-serif`,
      "background:rgba(4,9,16,.82)",
      "color:#CBEAF8",
      "border:1px solid rgba(127,180,224,.45)",
      "backdrop-filter:blur(6px)",
    ].join(";");

    const addBtn = (label: string, active: boolean, onClick: () => void) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.tabIndex = -1;
      btn.textContent = label;
      btn.style.cssText = btnCss;
      if (active) btn.style.borderColor = "#CBEAF8";
      this.bag.on(btn, "pointerdown", (e) => e.stopPropagation());
      this.bag.on(btn, "click", (e) => {
        e.stopPropagation();
        btn.blur();
        onClick();
      });
      box.appendChild(btn);
    };

    const goLevel = (lvl: "1" | "2") => {
      const u = new URL(location.href);
      u.searchParams.set("level", lvl);
      u.searchParams.delete("lab");
      location.href = u.toString();
    };

    addBtn("[Level 1]", !opts.isLevel2, () => goLevel("1"));
    addBtn("[Level 2]", opts.isLevel2, () => goLevel("2"));

    if (opts.isLevel2 && opts.checkpoints) {
      opts.checkpoints.forEach((_, idx) => {
        addBtn(`[CP ${idx}]`, false, () => opts.onWarp?.(idx));
      });
    }

    document.body.appendChild(box);
    this.box = box;
  }

  setVisible(visible: boolean): void {
    if (this.box) this.box.style.display = visible && this.allowed ? "flex" : "none";
  }

  dispose(): void {
    this.bag.removeAll();
    this.box?.remove();
    this.box = null;
  }
}
