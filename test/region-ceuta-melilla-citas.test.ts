import assert from "node:assert/strict";
import { test } from "node:test";
import { RegionWorld } from "./region.ts";

const path = "IngesaCitaWeb/citaprevia";

test("Ceuta and Melilla, booking", async (t) => {
  const at: Record<string, string> = { [`${path}/inicio`]: "start.html", [`${path}/page2`]: "menu.html", ...Object.fromEntries(["who", "when", "done", "visits"].map((n) => [`${path}/${n}`, `${n}.html`])) };
  const w = await RegionWorld.open("ceuta-melilla-citas", { home: `${path}/page2`, at, pages: { "hit-book": "", "hit-cancel": "", "hit-modify": "" } });
  const hits = (page: string) => w.hits.filter((h) => h.endsWith(page)).length;
  try {
    await w.login();

    await t.test("books a visit step by step, and only the patient's yes sends it", async () => {
      let p = await w.page("page");
      assert.equal((await w.press(p, "Modificar citas", { yes: true })).code, 46);
      assert.equal(hits("hit-modify"), 0);
      p = await w.page("open", "book");
      assert.match(p.out, /Medicina de familia \| \[\d+: DRA\. EJEMPLO FICTICIA\]/);
      p = await w.press(p, "DRA. EJEMPLO");
      assert.match(p.out, /Lu \| Ma \| Mi \| Ju\n7 \| 8 \| \[\d+: 9\] \| \[\d+: 10\]/);
      p = await w.press(p, "10");
      assert.match(p.out, /no quedan horas libres/);
      p = await w.press(p, "9");
      p = await w.press(p, "09:00 - 11:00", { yes: true });
      assert.doesNotMatch(p.out, /: Confirmar\]/);
      p = await w.press(p, "09:40", { yes: true });
      assert.match(p.out, /IMPORTANT: «Confirmar» does at once what this page asks/);
      assert.equal((await w.press(p, "Confirmar")).code, 47);
      assert.equal(hits("hit-book"), 0);
      p = await w.press(p, "Confirmar", { yes: true });
      assert.match(p.out, /Cita confirmada[^]*Hora: 09:40[^]*IMPORTANT: This message goes away after 20 seconds/);
      assert.equal(hits("hit-book"), 1);
    });

    await t.test("finds the visit from the last page, and cancels it after the question", async () => {
      let p = await w.page("open", "appointments");
      assert.match(p.out, /09\/03\/2033 \| 09:40 \| DRA\. EJEMPLO FICTICIA \| \[\d+: Anular\]/);
      // From the list the way leads back to the choice, and never to the button beside a visit.
      p = await w.page("open", "cancel");
      assert.doesNotMatch(p.out, /¿Desea anular/);
      assert.equal((await w.press(p, "Anular")).code, 47);
      p = await w.press(p, "Anular", { yes: true });
      assert.match(p.out, /== In front of the page ==\n[^]*¿Desea anular la cita\?/);
      assert.equal((await w.press(p, "Aceptar")).code, 47);
      assert.equal(hits("hit-cancel"), 0);
      p = await w.press(p, "Aceptar", { yes: true });
      assert.match(p.out, /sin citas/);
      assert.equal(hits("hit-cancel"), 1);
    });

    await t.test("reads nothing where the card code is asked for, on the first page or on a later one", async () => {
      await w.press(await w.page("page"), "Anterior");
      at[`${path}/who`] = "start.html";
      const later = await w.page("open", "book");
      for (const { code, out, err } of [later, await w.page("page")]) {
        assert.equal(code, 44);
        assert.doesNotMatch(out + err, /SECR|Política/);
      }
    });
  } finally { await w.close(); }
});
