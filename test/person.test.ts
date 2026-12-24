import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { SECRET } from "./portal.ts";
import { until, World } from "./harness.ts";

const during = (name: string, change: object, code: number, more?: (w: World) => Promise<void>, args = ["meds"]) =>
  test(name, async () => {
    const w = await World.create();
    try {
      await w.login();
      Object.assign(w.portal.scenario, change);
      const r = await w.run(...args);
      assert.equal(r.code, code, r.err + r.out);
      assert.equal(r.out, "");
      for (const secret of Object.values(SECRET)) assert.ok(!r.err.includes(secret));
      await more?.(w);
    } finally { await w.close(); }
  });

describe("the wrong person and a lost session", { concurrency: 3 }, () => {
  during("another person's record before a read", { ward: true }, 6, async (w) => {
    assert.deepEqual(w.portal.clicks, []); // Nothing was opened.
    w.portal.scenario.ward = false;
    assert.equal((await w.run("meds")).code, 0);
  });
  during("another person's record with the same name", { ward: true, sameName: true }, 6);
  during("LMS says the session expired, without leaving the page", { expiredBanner: true }, 4, async (w) => assert.equal((await w.run("status")).out, "No session is open.\n"));
  during("the session expires during inspect", { expireAt: 1 }, 4, async () => {}, ["inspect", "meds"]);
  during("the person changes during a read", { swapAt: 2 }, 6);
  during("the session expires during a read", { expireAt: 2 }, 4, async (w) => {
    assert.equal((await w.run("status")).out, "No session is open.\n");
    assert.equal(w.chromes().length, 0);
  });
  during("the session expired before a read", { loggedIn: false }, 4);
  during("a waiting room appears during a read", { queueAt: 1 }, 7, async (w) => {
    assert.match((await w.run("status")).out, /A session is open/);
    assert.equal((await w.run("appointments")).code, 7);
  });
  during("LMS refuses the page", { screen: "refused" }, 7);

  test("logout presses LMS's own button and says so when it cannot confirm it", async () => {
    for (const how of [{}, { lang: "es" as const }, { logoutHome: true }, { logoutBroken: true }, { logoutFails: true }, { logoutLocal: true }, { late: true }]) {
      const w = await World.create("late" in how ? {} : how);
      try {
        await w.login();
        if ("late" in how) {
          // Another window with a button "Acceptar". Only the one that asks about logging out may be answered.
          w.portal.scenario.dialog = true;
          assert.equal((await w.run("meds")).code, 7);
        }
        const r = await w.run("logout");
        assert.equal(r.code, 0);
        assert.equal(/could not be confirmed/.test(r.out), "logoutBroken" in how || "logoutFails" in how || "logoutLocal" in how);
        assert.deepEqual(w.portal.clicks, ["logout", "logout yes"]);
        await until(() => !w.chromes().length);
      } finally { await w.close(); }
    }
  });
});
