import type { Chrome } from "./chrome.ts";

/** Takes the Chrome window out of sight, and brings it back. */
export class Window {
  #chrome: Chrome;
  /** Where it was before the tool moved it out of the way. Undefined: it is where the person has it. */
  #shownAt: { left: number; top: number } | undefined;
  #moving = Promise.resolve();

  get hidden(): boolean { return this.#shownAt !== undefined; }

  constructor(chrome: Chrome) { this.#chrome = chrome; }

  /**
   * Hides Chrome. First the window goes to the corner of the screen, so that hardly anything flashes up when a page opens a tab: that brings Chrome back for a moment.
   * macOS does not let a window leave the screen altogether. Without all this the tool works too, so nothing here is an error. "home": any tab of that window that stays open.
   */
  async hide(home: string | undefined): Promise<void> {
    await this.#chrome.live?.end();
    if (process.platform !== "darwin") return; // Nobody sits in front of a server.
    return this.#move(async () => {
      const { windowId, bounds } = await this.#chrome.send("Browser.getWindowForTarget", { targetId: home });
      const set = (to: object) => this.#chrome.send("Browser.setWindowBounds", { windowId, bounds: to });
      if (bounds.windowState !== "normal") {
        await set({ windowState: "normal" });
        await new Promise((r) => { setTimeout(r, 1_500); }); // Leaving the full screen takes a moment, and until then it cannot be moved.
      }
      this.#shownAt ??= { left: bounds.left, top: bounds.top };
      await set({ left: 9_000, top: 9_000 });
      await this.#chrome.hide();
    });
  }

  /** One move after the other, or the corner could be taken for the place where the person had it. If it fails, the window stays where it is. */
  #move(job: () => Promise<unknown>): Promise<void> { return (this.#moving = this.#moving.then(job).then(() => {}, () => {})); }

  async show(home: string | undefined, tab: string | undefined): Promise<void> {
    await this.#chrome.live?.show(tab ?? home);
    await this.#move(async () => {
      if (!this.#shownAt) return;
      const { windowId, bounds } = await this.#chrome.send("Browser.getWindowForTarget", { targetId: home });
      const set = (to: object) => this.#chrome.send("Browser.setWindowBounds", { windowId, bounds: to });
      if (bounds.windowState !== "normal") await set({ windowState: "normal" }); // Minimised by the person: until then it cannot be moved.
      await set(this.#shownAt);
      this.#shownAt = undefined;
    });
    this.#chrome.stopHiding();
    if (tab) await this.#chrome.send("Target.activateTarget", { targetId: tab }).catch(() => {});
  }
}
