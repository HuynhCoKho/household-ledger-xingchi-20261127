
const locate = (id) => document.getElementById(id);
const display = locate("display");
const month = locate("month");
const editor = locate("editor");
const form = locate("entry");
const currency = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const money = (cents) => currency.format(cents / 100);
const key = "household-ledger-v1";
const categories = ["Housing", "Groceries", "Utilities", "Transport", "Health", "Leisure"];
const fixtures = {
  entries: [
    { id: "pay-a", label: "Morgan's salary", date: "2026-11-02", type: "income", category: "Income", amount: 342000 },
    { id: "pay-b", label: "Alex's salary", date: "2026-11-03", type: "income", category: "Income", amount: 267500 },
    { id: "rent", label: "November rent", date: "2026-11-04", type: "expense", category: "Housing", amount: 155000 },
    { id: "groceries", label: "Market and pantry", date: "2026-11-08", type: "expense", category: "Groceries", amount: 18250 },
    { id: "transit", label: "Monthly transit passes", date: "2026-11-12", type: "expense", category: "Transport", amount: 14400 },
    { id: "museum", label: "Museum afternoon", date: "2026-11-15", type: "expense", category: "Leisure", amount: 4800 },
    { id: "electric", label: "Electricity", date: "2026-11-18", type: "expense", category: "Utilities", amount: 12600 },
  ],
  limits: { "2026-11": { Housing: 155000, Groceries: 64000, Utilities: 30000, Transport: 25000, Health: 20000, Leisure: 18000 } },
  bills: [{ id: "electric", label: "Electricity", date: "2026-11-18", amount: 12600, paid: true, payer: "Morgan", category: "Utilities", settled: false }],
};
let data = structuredClone(fixtures);
let editing;
let storageFailed = false;
let recoveryRequired = false;
function announce(message) {
  const notice = locate("notice");
  notice.hidden = false;
  notice.textContent = message;
}
try {
  const saved = localStorage.getItem(key);
  if (saved !== null) {
    try {
      const restored = JSON.parse(saved);
      if (!validBackup(restored)) throw new Error("Invalid stored ledger");
      data = restored;
    } catch {
      recoveryRequired = true;
      announce("The stored ledger could not be loaded. Sample data is shown temporarily; your stored data has been kept. Import a backup or restore sample data to replace it.");
    }
  }
} catch {
  storageFailed = true;
  announce("Browser storage is unavailable. You can export your work from the Data tab.");
}
function save(message) {
  if (recoveryRequired) {
    announce(message + " Changes are temporary; your stored data has been kept. Import a backup or restore sample data to enable saving.");
    render();
    return;
  }
  try {
    localStorage.setItem(key, JSON.stringify(data));
    storageFailed = false;
  } catch {
    storageFailed = true;
  }
  announce(storageFailed ? message + " Storage is unavailable. Export a backup before closing." : message);
  render();
}
function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character]);
}
const id = () => crypto.randomUUID();
const total = (items) => items.reduce((sum, item) => sum + item.amount, 0);
const inPeriod = (item) => item.date.startsWith(month.value);
const entries = () => data.entries.filter(inPeriod).sort((a, b) => b.date.localeCompare(a.date));
const limits = () => data.limits[month.value] ?? {};
const disabled = (value) => value ? " disabled" : "";
function summary(items) {
  const income = total(items.filter((item) => item.type === "income"));
  const expense = total(items.filter((item) => item.type === "expense"));
  const stat = (label, amount) => `<div class="stat"><span>${label}</span><strong>${money(amount)}</strong></div>`;
  return `<div class="stats">${stat("Income less expenses", income - expense)}${stat("Income", income)}${stat("Expenses", expense)}</div>`;
}
function transactionRows(items, controls = false) {
  if (!items.length) return "<p>No matching transactions in this period.</p>";
  return `<ul class="list">${items.map((item) => {
    const linked = data.bills.some((bill) => bill.id === item.id);
    return `<li><div><strong>${escapeHtml(item.label)}</strong><small>${item.date} · ${escapeHtml(item.category)}</small></div>
      <div class="actions"><strong>${item.type === "expense" ? "−" : "+"}${money(item.amount)}</strong>
      ${controls && !linked ? `<button class="quiet" data-edit="${item.id}">Edit</button>
        <button class="quiet danger" data-delete="${item.id}">Delete</button>` : ""}
      ${controls && linked ? '<a href="#bills">Shared bill</a>' : ""}</div></li>`;
  }).join("")}</ul>`;
}
function overview() {
  const items = entries();
  const spending = items.filter((item) => item.type === "expense");
  const tracked = categories.filter((name) => limits()[name] || spending.some((item) => item.category === name));
  return summary(items) + `<div class="split">
    <article class="card"><div class="section-head"><h2>Recent transactions</h2><button data-add>Add transaction</button></div>${transactionRows(items.slice(0, 5))}<a href="#transactions">All transactions</a></article>
    <article class="card"><h2>Spending by category</h2>${tracked.length ? tracked.map((name) => {
      const used = total(spending.filter((item) => item.category === name));
      const cap = limits()[name] ?? 0;
      return `<p><strong>${name}</strong> · ${money(used)}${cap ? " / " + money(cap) : ""}
        <progress aria-label="${name} budget used" value="${used}" max="${cap || used || 1}"></progress></p>`;
    }).join("") : "<p>Add a transaction or set a budget for this month.</p>"}
    <a href="#budget">Edit monthly limits</a></article></div>`;
}
function transactions() {
  return `<article class="card"><div class="section-head"><h2>Transactions in this period</h2><button data-add>Add transaction</button></div>
    <div class="filters"><label>Find a description<input id="search" type="search"></label><label>Type<select id="filter">
    <option value="">All types</option><option value="income">Income</option><option value="expense">Expenses</option>
    </select></label></div><div id="transaction-list">${transactionRows(entries(), true)}</div></article>`;
}
function budget() {
  const caps = limits();
  const spending = entries().filter((item) => item.type === "expense");
  const remaining = categories.reduce((sum, name) => sum + (caps[name] ?? 0), 0) - total(spending);
  return `<article class="card"><h2>Monthly category limits</h2><p>Remaining across categories <strong>${money(remaining)}</strong></p>
    <form id="budget-form">${categories.map((name) => {
      const spent = total(spending.filter((item) => item.category === name));
      const left = (caps[name] ?? 0) - spent;
      return `<div class="field-row"><div><strong>${name}</strong><div>${money(spent)} spent</div></div>
      <label>Limit <input aria-label="${name} limit" name="${name}" type="number" step=".01" min="0" max="100000000" value="${((caps[name] ?? 0) / 100).toFixed(2)}" required></label>
      <span class="${left < 0 ? "danger" : ""}">${money(Math.abs(left))} ${left < 0 ? "over" : "left"}</span></div>`;
    }).join("")}<button>Save limits</button></form></article>`;
}
function bills() {
  const items = data.bills.filter(inPeriod);
  return `<div class="split"><article class="card"><h2>Shared bills</h2>${items.length ? `<ul class="list">${items.map((bill) => {
    const partner = bill.payer === "Morgan" ? "Alex" : "Morgan";
    return `<li><div><strong>${escapeHtml(bill.label)}</strong><small>${bill.date} · ${money(bill.amount)} · ${bill.paid ? "Paid by " + bill.payer : "Unpaid"}</small>
    <small>${bill.settled ? "Settled" : partner + " share: " + money(Math.floor(bill.amount / 2))}</small></div>
    <div class="actions">${!bill.paid ? `<button data-pay="${bill.id}">Mark paid</button>` : ""}
    ${bill.paid && !bill.settled ? `<button class="quiet" data-settle="${bill.id}">Settle share</button>` : ""}</div></li>`;
  }).join("")}</ul>` : "<p>No shared bills in this period.</p>"}</article>
  <article class="card"><h2>Add a shared bill</h2><p>Split equally between Morgan and Alex. Any odd cent stays with the payer.</p>
  <form id="bill-form"><label>Description<input name="label" maxlength="100" required></label>
  <div class="form-grid"><label>Bill date<input name="date" type="date" value="${month.value}-01" required></label>
  <label>Amount in USD<input type="number" name="amount" min=".01" max="100000000" step=".01" required></label>
  <label>Payer<select name="payer"><option>Morgan</option><option>Alex</option></select></label>
  <label>Category<select name="category">${categories.map((name) => `<option>${name}</option>`).join("")}</select></label></div>
  <div class="form-actions"><button>Add bill</button></div></form></article></div>`;
}
function dataView() {
  return `<article class="card"><h2>Back up this household</h2><p>Export a JSON backup to move the ledger to another browser or keep a copy.</p>
    <div class="actions"><button data-export>Export JSON</button><button class="quiet danger" data-reset>Restore sample data</button></div>
    <p><label>Import a JSON backup<input type="file" id="import" accept=".json,application/json"></label></p>
  </article>`;
}
const views = { overview, transactions, budget, bills, data: dataView };
function render() {
  const requested = location.hash.slice(1);
  const current = Object.hasOwn(views, requested) ? requested : "overview";
  document.querySelectorAll("nav a").forEach((link) => {
    if (link.hash === "#" + current) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
  locate("heading").textContent = document.querySelector("nav a[aria-current]").textContent;
  display.innerHTML = views[current]();
}
function populateCategories() {
  const options = form.elements.type.value === "income" ? ["Income"] : categories;
  form.elements.category.replaceChildren(...options.map((name) => new Option(name, name)));
}
function openEditor(item) {
  editing = item;
  form.reset();
  form.querySelector("h2").textContent = item ? "Edit transaction" : "New transaction";
  form.elements.date.value = item?.date ?? month.value + "-01";
  form.elements.type.value = item?.type ?? "expense";
  populateCategories();
  if (item) {
    form.elements.label.value = item.label;
    form.elements.amount.value = (item.amount / 100).toFixed(2);
    form.elements.category.value = item.category;
  }
  editor.showModal();
}
form.elements.type.addEventListener("change", populateCategories);
locate("cancel").addEventListener("click", () => editor.close());
form.addEventListener("submit", (event) => {
  event.preventDefault();
  const fields = new FormData(form);
  const label = String(fields.get("label")).trim();
  if (!label) {
    form.elements.label.setCustomValidity("Enter a description.");
    form.elements.label.reportValidity();
    return;
  }
  const item = { id: editing?.id ?? id(), label, date: fields.get("date"), type: fields.get("type"),
    category: fields.get("category"), amount: Math.round(Number(fields.get("amount")) * 100) };
  data.entries = data.entries.filter((entry) => entry.id !== item.id).concat(item);
  editor.close();
  save("Transaction saved.");
});
form.elements.label.addEventListener("input", () => form.elements.label.setCustomValidity(""));
month.addEventListener("change", () => {
  if (!month.value) month.value = "2026-11";
  render();
});
window.addEventListener("hashchange", render);
display.addEventListener("click", (event) => {
  const button = event.target.closest("button");
  if (!button) return;
  const action = button.dataset;
  if ("add" in action) openEditor();
  if (action.edit) openEditor(data.entries.find((item) => item.id === action.edit));
  if (action.delete && confirm("Delete this transaction?")) {
    data.entries = data.entries.filter((item) => item.id !== action.delete);
    save("Transaction deleted.");
  }
  if (action.pay || action.settle) {
    const bill = data.bills.find((item) => item.id === (action.pay || action.settle));
    if (action.pay && !bill.paid) {
      bill.paid = true;
      data.entries.push({ id: bill.id, label: bill.label, date: bill.date, type: "expense",
        category: bill.category, amount: bill.amount });
    }
    if (action.settle && bill.paid) bill.settled = true;
    save(action.pay ? "Bill marked paid and added to expenses." : "Share settled.");
  }
  if ("export" in action) {
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "household-ledger.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    announce("Backup exported.");
  }
  if ("reset" in action && confirm("Replace this ledger with its sample data?")) {
    data = structuredClone(fixtures);
    recoveryRequired = false;
    save("Sample data restored.");
  }
});
display.addEventListener("submit", (event) => {
  event.preventDefault();
  const fields = new FormData(event.target);
  if (event.target.id === "budget-form") {
    data.limits[month.value] = Object.fromEntries(categories.map((name) => [name, Math.round(Number(fields.get(name)) * 100)]));
    save("Monthly limits saved.");
  }
  if (event.target.id === "bill-form") {
    const label = String(fields.get("label")).trim();
    if (!label) {
      announce("Enter a description for this bill.");
      return;
    }
    data.bills.push({ id: id(), label, date: fields.get("date"), amount: Math.round(Number(fields.get("amount")) * 100),
      payer: fields.get("payer"), category: fields.get("category"), paid: false, settled: false });
    save("Shared bill saved.");
  }
});
function filterTransactions() {
  const list = locate("transaction-list");
  if (!list) return;
  const query = locate("search").value.trim().toLowerCase();
  const type = locate("filter").value;
  list.innerHTML = transactionRows(entries().filter((item) =>
    (!type || item.type === type) && item.label.toLowerCase().includes(query)), true);
}
function validBackup(value) {
  const amount = (n, minimum) => Number.isSafeInteger(n) && n >= minimum && n <= 10_000_000_000;
  const date = (s) => {
    if (typeof s !== "string" || !/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(s)) return false;
    const [year, month, day] = s.split("-").map(Number);
    const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
    const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    return year > 0 && day <= days[month - 1];
  };
  const row = (x) => x && typeof x.id === "string" && /^[a-z0-9-]{1,70}$/i.test(x.id)
    && typeof x.label === "string" && x.label.trim().length && x.label.length <= 100 && date(x.date) && amount(x.amount, 1);
  if (!value || !Array.isArray(value.entries) || !Array.isArray(value.bills) || !value.limits
    || typeof value.limits !== "object" || Array.isArray(value.limits)) return false;
  return value.entries.every((x) => row(x) && (x.type === "income" && x.category === "Income"
    || x.type === "expense" && categories.includes(x.category)))
    && value.bills.every((x) => {
      if (!row(x) || !["Alex", "Morgan"].includes(x.payer) || !categories.includes(x.category)
        || typeof x.paid !== "boolean" || typeof x.settled !== "boolean" || (x.settled && !x.paid)) return false;
      const entry = value.entries.find((item) => item.id === x.id);
      return x.paid ? Boolean(entry && entry.type === "expense" && entry.amount === x.amount
        && entry.date === x.date && entry.category === x.category) : !entry;
    })
    && [value.entries, value.bills].every((rows) => new Set(rows.map((x) => x.id)).size === rows.length)
    && Object.entries(value.limits).every(([period, caps]) => /^\d{4}-(0[1-9]|1[0-2])$/.test(period)
      && caps && !Array.isArray(caps) && typeof caps === "object"
      && Object.entries(caps).every(([name, cents]) => categories.includes(name) && amount(cents, 0)));
}
display.addEventListener("input", filterTransactions);
display.addEventListener("change", async (event) => {
  if (event.target.id !== "import") return;
  const input = event.target;
  const file = input.files[0];
  if (!file) return;
  try {
    if (file.size > 2_000_000) throw new Error("File too large");
    const parsed = JSON.parse(await file.text());
    if (!validBackup(parsed)) throw new Error("Invalid backup");
    if (confirm("Replace the current ledger with this backup?")) {
      data = parsed;
      recoveryRequired = false;
      save("Backup imported.");
    }
  } catch {
    announce("Could not import this backup. The current ledger was kept.");
  } finally {
    input.value = "";
  }
});
render();

