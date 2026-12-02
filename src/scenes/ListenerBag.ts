// Kumpulan event listener milik scene supaya bisa dicabut sekaligus saat dispose().
export class ListenerBag {
  private offs: (() => void)[] = [];

  on(target: EventTarget, type: string, fn: EventListenerOrEventListenerObject, opt?: AddEventListenerOptions | boolean): void {
    target.addEventListener(type, fn, opt);
    this.offs.push(() => target.removeEventListener(type, fn, opt));
  }

  removeAll(): void {
    for (const off of this.offs) off();
    this.offs.length = 0;
  }
}
