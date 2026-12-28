import type { Done, Field, Shown } from "./live.ts";
import type { ViewWords } from "./pages.ts";

/** Runs in the owner's browser, mostly on a phone, as one self-contained function. It shows the pictures of Chrome, and sends back what the owner does. It keeps nothing. */
export function viewer(words: ViewWords) {
  const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
  const stage = $("stage"), screen = $<HTMLCanvasElement>("screen"), typed = $<HTMLInputElement>("typed"), line = $("line"), say = $("say"), ask = $<HTMLDialogElement>("ask"), here = location.pathname;
  let fields: Field[] = [], over = false, drawn = 0, asked = 0;

  // What the owner does goes out in its order, one parcel after the other.
  const queue: Done[] = [];
  let sending = false;
  const clamp = (n: number) => Math.max(-5000, Math.min(5000, n));
  const send = async (done: Done) => {
    const before = queue.at(-1);
    if (done.k === "wheel" && before?.k === "wheel") { before.dx = clamp(before.dx + done.dx); before.dy = clamp(before.dy + done.dy); } else queue.push(done);
    if (sending) return;
    sending = true;
    while (queue.length && !over) {
      const body = JSON.stringify(queue.splice(0, 50));
      // What was typed must not get lost without a word, nor arrive twice.
      if (!(await fetch(`${here}/do`, { method: "POST", headers: { "content-type": "application/json" }, body }).then((r) => r.ok, () => false))) { queue.length = 0; if (!over) say.textContent = words.lost; }
      else if (say.textContent === words.lost && source.readyState === EventSource.OPEN) say.textContent = "";
    }
    sending = false;
  };

  // The page gets the size of what is free on this screen, also when the keyboard takes a part of it.
  let timer = 0;
  const size = () => {
    const view = visualViewport!;
    if (Math.abs(view.scale - 1) < 0.02) { document.body.style.height = `${view.height}px`; scrollTo(0, 0); }
    clearTimeout(timer);
    timer = window.setTimeout(() => { if (Math.abs(view.scale - 1) < 0.02) void send({ k: "size", w: Math.max(240, Math.min(1600, stage.clientWidth)), h: Math.max(160, Math.min(1600, stage.clientHeight)) }); }, 200);
  };
  visualViewport!.addEventListener("resize", size);

  const draw = async (data: string) => {
    const mine = ++asked, picture = new Image();
    picture.src = `data:image/jpeg;base64,${data}`;
    try { await picture.decode(); } catch { return; }
    if (over || mine < drawn) return; // A newer one was faster.
    drawn = mine;
    if (screen.width !== picture.naturalWidth || screen.height !== picture.naturalHeight) [screen.width, screen.height] = [picture.naturalWidth, picture.naturalHeight];
    screen.getContext("2d")!.drawImage(picture, 0, 0);
    if (say.textContent === words.wait) say.textContent = "";
  };

  const end = ([title, text]: string[]) => {
    over = true;
    source.close();
    ask.close();
    typed.blur();
    typed.value = "";
    screen.width = 0;
    for (const e of document.querySelectorAll<HTMLElement>("header,#stage,footer")) e.hidden = true;
    const last = $("end");
    last.hidden = false;
    last.querySelector("h1")!.textContent = title!;
    last.querySelector("p")!.textContent = text!;
  };

  /** A list of the page, or a question of the browser itself. */
  const open = (question: string, { options, chosen = -1, value }: { options?: { text: string; off: boolean }[]; chosen?: number; value?: string }, done: (yes: boolean, index: number, text: string) => void) => {
    let index = -1;
    typed.blur();
    $("question").textContent = question;
    const answer = $<HTMLInputElement>("answer");
    answer.hidden = value === undefined;
    answer.value = value ?? "";
    $("yes").hidden = Boolean(options);
    $("options").replaceChildren(...(options ?? []).map((o, i) => {
      const button = document.createElement("button");
      button.textContent = o.text || "–";
      button.disabled = o.off;
      button.value = "yes";
      button.setAttribute("aria-pressed", String(i === chosen));
      button.onclick = () => { index = i; };
      return button;
    }));
    ask.onclose = () => { ask.onclose = null; done(ask.returnValue === "yes", index, answer.value); answer.value = ""; };
    ask.returnValue = "no";
    if (!ask.open) ask.showModal();
    ask.querySelector("[aria-pressed=true]")?.scrollIntoView({ block: "center" });
  };

  const source = new EventSource(`${here}/live`);
  source.onopen = () => { say.textContent = words.wait; size(); };
  source.onerror = () => {
    if (over) return;
    say.textContent = words.lost;
    // It tries again by itself, unless the server said no.
    if (source.readyState === EventSource.CLOSED) end(words.gone);
  };
  source.onmessage = ({ data }) => {
    const shown = JSON.parse(data as string) as Shown | { k: "end"; why: "gone" | "late" };
    if (shown.k === "frame") void draw(shown.data);
    else if (shown.k === "fields") { fields = shown.fields; if (say.textContent !== words.lost) say.textContent = ""; }
    else if (shown.k === "page") {
      const host = $("host");
      host.textContent = `${shown.host || "…"}${shown.host && !shown.safe ? ` (${words.unsafe})` : ""}`;
      host.classList.toggle("bad", Boolean(shown.host) && !shown.safe);
      $("tab").hidden = $("shut").hidden = shown.pages < 2;
    } else if (shown.k === "rest") { say.textContent = words.rest; typed.blur(); }
    else if (shown.k === "choose") open(words.choose, shown, (yes, index) => { if (yes && index >= 0) void send({ k: "pick", index }); });
    else if (shown.k === "ask") {
      const only = shown.type === "alert";
      open(shown.message, shown.type === "prompt" ? { value: shown.value } : {}, (yes, _, text) => void send({ k: "answer", yes: yes || only, text }));
      $("cancel").hidden = only;
      return;
    } else if (shown.k === "asked") { ask.onclose = null; ask.close(); }
    else if (shown.k === "end") end(words[shown.why]);
    $("cancel").hidden = false;
  };

  // The keyboard of a phone only opens for a field of this page, and only during the tap. So there is one that nobody sees. It starts with some zeros, to notice the backspace key.
  const START = "00000000";
  let before = START;
  const empty = () => { typed.value = before = START; typed.setSelectionRange(START.length, START.length); };
  const type = (field: Field | undefined) => {
    const kind = field?.kind ?? "text";
    typed.type = kind === "password" ? "password" : "text"; // So the phone learns no password.
    typed.inputMode = kind === "number" ? "numeric" : kind === "email" ? "email" : "text";
    typed.autocomplete = kind === "password" ? "off" : "one-time-code";
    if (field) line.style.transform = `translate(${Math.max(0, field.x)}px, ${Math.max(0, Math.min(stage.clientHeight - 30, field.y))}px)`;
    typed.focus({ preventScroll: true });
    empty();
  };
  typed.addEventListener("input", (event) => {
    const [old, now] = [[...before], [...typed.value]];
    let same = 0;
    while (same < old.length && old[same] === now[same]) same++;
    if (old.length > same || now.length > same) void send({ k: "type", back: old.length - same, text: now.slice(same).join("").slice(0, 2000) });
    before = typed.value;
    if (!(event as InputEvent).isComposing && (now.length < 4 || now.length > 200)) empty();
  });
  typed.addEventListener("compositionend", () => { if (typed.value.length > 200) empty(); });
  const press = (key: (Done & { k: "key" })["key"], shift = false) => void send({ k: "key", key, shift });
  typed.addEventListener("keydown", (event) => {
    if (!/^(Tab|Escape|Delete|Home|End|Arrow(Left|Right|Up|Down))$/.test(event.key) || event.isComposing) return;
    event.preventDefault();
    press(event.key as "Tab", event.shiftKey);
  });
  $<HTMLFormElement>("line").addEventListener("submit", (event) => { event.preventDefault(); press("Enter"); empty(); });

  // One finger scrolls or taps. Two make this page itself larger.
  let from: { x: number; y: number } | undefined, moved = false, mouse = false;
  const fingers = new Set<number>();
  const at = (event: { clientX: number; clientY: number }) => { const box = stage.getBoundingClientRect(); return { x: Math.max(0, Math.min(1600, event.clientX - box.x)), y: Math.max(0, Math.min(1600, event.clientY - box.y)) }; };
  stage.addEventListener("pointerdown", (event) => { if (event.isPrimary) fingers.clear(); fingers.add(event.pointerId); mouse = event.pointerType === "mouse"; from = at(event); moved = fingers.size > 1; });
  stage.addEventListener("pointermove", (event) => {
    if (!from || fingers.size !== 1 || mouse) return;
    const now = at(event), [dx, dy] = [from.x - now.x, from.y - now.y];
    if (!moved && Math.hypot(dx, dy) < 9) return;
    moved = true;
    from = now;
    void send({ k: "wheel", ...now, dx, dy });
  });
  for (const name of ["pointerup", "pointercancel"] as const) addEventListener(name, (event) => { fingers.delete(event.pointerId); if (!fingers.size) from = undefined; });
  stage.addEventListener("wheel", (event) => { event.preventDefault(); void send({ k: "wheel", ...at(event), dx: event.deltaX, dy: event.deltaY }); }, { passive: false });
  stage.addEventListener("click", (event) => {
    if (moved || event.target === typed) return;
    const point = at(event), field = fields.find((f) => point.x >= f.x && point.x <= f.x + f.w && point.y >= f.y && point.y <= f.y + f.h);
    if (field && field.kind !== "select") type(field); else if (mouse) type(undefined); else typed.blur();
    void send({ k: "tap", ...point });
  });

  $("keys").onclick = () => type(undefined);
  $("next").onclick = () => { type(undefined); press("Tab"); };
  $("enter").onclick = () => press("Enter");
  $("paste").onclick = async () => { const text = await navigator.clipboard.readText().catch(() => ""); if (text) void send({ k: "type", back: 0, text: text.slice(0, 2000) }); };
  $("back").onclick = () => void send({ k: "back" });
  $("again").onclick = () => void send({ k: "reload" });
  $("tab").onclick = () => void send({ k: "tab" });
  $("shut").onclick = () => void send({ k: "shut" });
  $("done").onclick = () => { void fetch(`${here}/end`, { method: "POST" }); end(words.over); };
}
