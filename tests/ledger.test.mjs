import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";

const source = readFileSync(new URL("../app/app.js", import.meta.url), "utf8");

function openLedger(saved = null) {
  const nodes = new Map();
  const writes = [];
  const listeners = new Map();
  const element = (id) => {
    if (!nodes.has(id)) {
      nodes.set(id, {
        value: id === "month" ? "2026-11" : "",
        textContent: "Overview", hidden: true, innerHTML: "",
        addEventListener(name, callback) { listeners.set(`${id}:${name}`, callback); },
        setAttribute() {}, removeAttribute() {}, replaceChildren() {},
        reset() {}, close() {}, showModal() {},
        querySelector() { return { textContent: "" }; },
        elements: {
          type: { value: "expense", addEventListener() {} },
          label: { addEventListener() {} },
        },
      });
    }
    return nodes.get(id);
  };
  const context = vm.createContext({
    document: {
      getElementById: element,
      querySelectorAll: () => [],
      querySelector: () => ({ textContent: "Overview" }),
    },
    location: { hash: "" }, window: { addEventListener() {} },
    localStorage: {
      getItem: () => saved,
      setItem: (key, value) => writes.push({ key, value }),
    },
    structuredClone, Intl, crypto: { randomUUID: () => "new-id" },
    confirm: () => true, Option: function Option() {},
  });
  vm.runInContext(source, context, { filename: "app/app.js" });
  return {
    nodes, writes, listeners,
    run: (expression) => vm.runInContext(expression, context),
    backup() { return JSON.parse(vm.runInContext("JSON.stringify(data)", context)); },
    accepts(value) {
      context.candidate = value;
      return vm.runInContext("validBackup(candidate)", context);
    },
  };
}

test("sample household loads with its original balance and a valid backup", () => {
  const ledger = openLedger();
  assert.match(ledger.nodes.get("display").innerHTML, /\$4,044\.50/);
  assert.equal(ledger.accepts(ledger.backup()), true);
  assert.equal(ledger.writes.length, 0);
});

for (const saved of ["null", "{}", "{", '{"entries":[],"bills":[],"limits":null}']) {
  test(`invalid stored data ${saved} keeps the app usable and preserves the stored copy`, () => {
    const ledger = openLedger(saved);
    assert.match(ledger.nodes.get("display").innerHTML, /\$4,044\.50/);
    assert.equal(ledger.nodes.get("notice").hidden, false);
    assert.match(ledger.nodes.get("notice").textContent, /stored.*kept/i);
    ledger.run('save("Transaction saved.")');
    assert.equal(ledger.writes.length, 0, "temporary edits must not overwrite unreadable stored data");
  });
}

test("valid stored data is restored rather than replaced with sample values", () => {
  const sample = openLedger().backup();
  sample.entries[0].amount += 100;
  const ledger = openLedger(JSON.stringify(sample));
  assert.match(ledger.nodes.get("display").innerHTML, /\$4,045\.50/);
  assert.deepEqual(ledger.backup(), sample);
});

test("backup rejects nonexistent calendar dates", () => {
  const ledger = openLedger();
  for (const date of ["2026-02-31", "2026-02-29", "2026-04-31", "1900-02-29", "0000-01-01"]) {
    const backup = ledger.backup();
    backup.entries[0].date = date;
    assert.equal(ledger.accepts(backup), false, date);
  }
});

test("backup accepts actual leap days and ordinary month ends", () => {
  const ledger = openLedger();
  for (const date of ["2024-02-29", "2000-02-29", "2026-02-28", "2026-04-30"]) {
    const backup = ledger.backup();
    backup.entries[0].date = date;
    assert.equal(ledger.accepts(backup), true, date);
  }
});

test("an unpaid bill cannot reuse an existing transaction ID", () => {
  const ledger = openLedger();
  const backup = ledger.backup();
  backup.bills.push({
    id: "pay-a", label: "Broadband", date: "2026-11-20", amount: 2000,
    paid: false, payer: "Alex", category: "Utilities", settled: false,
  });
  assert.equal(ledger.accepts(backup), false);
});

test("a legitimate shared bill remains valid after payment and JSON roundtrip", () => {
  const ledger = openLedger();
  ledger.run('data.bills.push({ id: "broadband", label: "Broadband", date: "2026-11-20", amount: 7319, paid: false, payer: "Alex", category: "Utilities", settled: false })');
  assert.equal(ledger.accepts(ledger.backup()), true);
  ledger.listeners.get("display:click")({
    target: { closest: () => ({ dataset: { pay: "broadband" } }) },
  });
  const paid = ledger.backup();
  assert.equal(paid.entries.filter((row) => row.id === "broadband").length, 1);
  assert.equal(paid.bills.find((row) => row.id === "broadband").paid, true);
  assert.equal(ledger.accepts(JSON.parse(JSON.stringify(paid))), true);
});

test("explicit sample restore can replace an unreadable stored ledger", () => {
  const ledger = openLedger("{}");
  ledger.listeners.get("display:click")({
    target: { closest: () => ({ dataset: { reset: "" } }) },
  });
  assert.equal(ledger.writes.length, 1);
  assert.equal(ledger.accepts(JSON.parse(ledger.writes[0].value)), true);
});

test("confirmed import can replace an unreadable stored ledger", async () => {
  const backup = openLedger().backup();
  const ledger = openLedger("{}");
  const input = { id: "import", value: "backup.json", files: [{ size: 1024, text: async () => JSON.stringify(backup) }] };
  await ledger.listeners.get("display:change")({ target: input });
  assert.equal(ledger.writes.length, 1);
  assert.deepEqual(JSON.parse(ledger.writes[0].value), backup);
  assert.equal(input.value, "");
});
