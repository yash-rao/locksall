// Start localhost:3000 with a disposable database. This creates two test users.
// LOCKSALL_TEST_LOCAL=1 node --test tests/incident-api.test.mjs
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";

const origin = "http://localhost:3000";
const incident = "/api/prototype/incident";
const manage = "/api/account/cards/manage";

async function request(path, { cookie = "", body, method = body ? "POST" : "GET", status = 200 } = {}) {
  const form = body instanceof URLSearchParams;
  const response = await fetch(origin + path, {
    method,
    redirect: "error",
    headers: { cookie, origin, ...(!form && body ? { "content-type": "application/json" } : {}) },
    body: form ? body : JSON.stringify(body),
  });
  if (status !== null) assert.equal(response.status, status, `${method} ${path} returned ${response.status}`);
  const cookies = response.headers.getSetCookie().map(header => header.split(";")[0]);
  return { data: await response.json(), cookie: cookies.join("; "), status: response.status };
}

async function signUp() {
  const account = { email: `drill-${randomUUID()}@example.test`, password: randomUUID() };
  await request("/api/signup", { body: account, status: 201 });
  const csrf = await request("/api/auth/csrf");
  const { cookie } = await request("/api/auth/callback/credentials", {
    cookie: csrf.cookie,
    body: new URLSearchParams({ ...account, csrfToken: csrf.data.csrfToken, json: "true" }),
  });
  assert.ok(cookie.includes("session-token="), "Test sign-in failed");
  const call = async (path, opts) => (await request(path, { cookie, ...opts })).data;
  return {
    call,
    state: async () => (await call("/api/prototype/state")).state,
    submit: async body => (await request(incident, { cookie, body, status: null })).status,
    command: async (body, status) => (await call(incident, { body, status })).state,
  };
}

function change({ id, revision }, action, args = {}) {
  return { id, revision, action, ...args };
}

// The simulated bank may time out. Only the failed subset should be retried.
async function settle(client, state) {
  const failed = card => card.status.endsWith("_failed");
  for (let i = 0; state.incident.cards.some(failed); i++) {
    assert.ok(i < 8, "Simulated bank did not respond after eight retries");
    const before = state.incident;
    state = await client.command(change(before, "retry"));
    for (const card of before.cards) {
      const updated = state.incident.cards.find(c => c.id === card.id);
      if (failed(card)) assert.equal(updated.attempts, card.attempts + 1);
      else assert.deepEqual(updated, card);
    }
  }
  return state;
}

test("wallet drills against disposable local PostgreSQL", {
  skip: process.env.LOCKSALL_TEST_LOCAL !== "1" && "Requires a disposable local instance",
}, async t => {
  const [owner, other] = await Promise.all([signUp(), signUp()]);
  const [initial, outsider] = await Promise.all([owner.state(), other.state()]);
  const [preserved, target, untouched] = initial.cards;
  const start = {
    action: "start", requestId: randomUUID(), scenario: "wallet",
    cardIds: [preserved.id, target.id],
  };
  await owner.call(manage, { method: "PATCH", body: { id: preserved.id, status: "BLOCKED" } });

  await t.test("rejects unsigned, invalid, already locked and cross-account selections", async () => {
    await request(incident, { body: start, status: 401 });
    await owner.command({ ...start, cardIds: [target.id, target.id] }, 400);
    await owner.command({ ...start, cardIds: [preserved.id] }, 400);
    await owner.command({ ...start, cardIds: [target.id, outsider.cards[0].id] }, 409);
    assert.equal((await owner.state()).incident, null);
  });

  await t.test("parallel copies of the same command create one drill", async () => {
    const [a, b] = await Promise.all([owner.command(start), owner.command(start)]);
    assert.deepEqual(a, b);
    assert.equal(a.incident.revision, 1);
    assert.equal(a.audit.filter(e => e.type === "DRILL_STARTED").length, 1);
    assert.equal(a.incident.cards.find(c => c.id === preserved.id).status, "preserved");
    await owner.command({ ...start, requestId: randomUUID() }, 409);
    await other.command(change(a.incident, "close"), 409);
    await owner.command(change(a.incident, "recover"), 400);
  });

  await t.test("an active drill prevents conflicting card changes and stale revisions", async () => {
    const { drillCardIds } = await owner.call("/api/account/cards");
    assert.deepEqual(drillCardIds.toSorted(), start.cardIds.toSorted());
    await owner.call(manage, { method: "DELETE", body: { id: target.id }, status: 409 });
    await owner.call("/api/prototype/unblock-all", { method: "POST", status: 409 });
    const { incident: current } = await settle(owner, await owner.state());
    const check = change(current, "check", { index: 0, checked: true });
    const statuses = await Promise.all([owner.submit(check), owner.submit(check)]);
    assert.deepEqual(statuses.toSorted(), [200, 409]);
    const saved = (await owner.state()).incident;
    assert.equal(saved.revision, current.revision + 1);
    assert.equal(saved.checklist[0], true);
  });

  await t.test("resume and recovery preserve earlier locks and unrelated cards", async () => {
    let { incident: current } = await owner.state();
    for (let index = 1; index < current.checklist.length; index++) {
      current = (await owner.command(change(current, "check", { index, checked: true }))).incident;
    }
    const result = await settle(owner, await owner.command(change(current, "recover")));
    assert.equal(result.incident.phase, "closed");
    assert.equal(result.incident.closedAs, "restored");
    assert.deepEqual(result.history, [result.incident]);
    assert.equal(result.cards.find(c => c.id === preserved.id).status, "BLOCKED");
    assert.equal(result.cards.find(c => c.id === target.id).status, "ACTIVE");
    assert.deepEqual(result.cards.find(c => c.id === untouched.id), untouched);
    assert.deepEqual(await owner.command(start), result, "Delayed duplicate started another drill");
    assert.deepEqual(await other.state(), outsider);
  });

  await t.test("ending early keeps statuses and records both reports", async () => {
    const next = await owner.command({ ...start, scenario: "travel", requestId: randomUUID() });
    const locked = await settle(owner, next);
    const result = await owner.command(change(locked.incident, "close"));
    assert.deepEqual(result.cards, locked.cards);
    assert.equal(result.incident.closedAs, "kept");
    assert.deepEqual(result.history.map(d => d.scenario), ["travel", "wallet"]);
    assert.deepEqual((await owner.call("/api/account/cards")).drillCardIds, []);
  });

  await t.test("quick lock and unlock send requests only for cards that need a change", async () => {
    const lock = await owner.call("/api/prototype/block-all", { method: "POST" });
    assert.deepEqual(lock.results.map(r => r.cardId), [untouched.id]);
    const before = await owner.state();
    const unlock = await owner.call("/api/prototype/unblock-all", { method: "POST" });
    assert.deepEqual(unlock.results.map(r => r.cardId),
      before.cards.filter(c => c.status === "BLOCKED").map(c => c.id));
    const after = await owner.state();
    for (const result of unlock.results) {
      const card = after.cards.find(c => c.id === result.cardId);
      assert.equal(card.status, result.ok ? "ACTIVE" : "BLOCKED");
    }
    assert.equal(after.history.length, 2);
  });
});
