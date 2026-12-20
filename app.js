"use strict";
/* UAE Accountant Toolkit — pure logic first (unit-tested), DOM wiring at the bottom.
   Everything runs locally in the browser; no data is sent anywhere. */

/* ---------- CSV parsing (quoted fields, commas, CRLF) ---------- */
function parseCSV(text) {
  const rows = [];
  let row = [], field = "", inQuotes = false;
  const s = String(text || "").replace(/^\uFEFF/, "");
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (inQuotes) {
      if (c === '"') {
        if (s[i + 1] === '"') { field += '"'; i++; }
        else inQuotes = false;
      } else field += c;
    } else if (c === '"') inQuotes = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && s[i + 1] === "\n") i++;
      row.push(field); field = "";
      if (row.some(v => v.trim() !== "")) rows.push(row);
      row = [];
    } else field += c;
  }
  row.push(field);
  if (row.some(v => v.trim() !== "")) rows.push(row);
  return rows;
}

function toCSV(rows) {
  return rows.map(r => r.map(v => {
    const s = String(v ?? "");
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }).join(",")).join("\n") + "\n";
}

/* ---------- Numbers & dates ---------- */
function parseAmount(raw) {
  if (raw === null || raw === undefined) return null;
  let s = String(raw).trim().replace(/AED|د\.إ/gi, "").replace(/,/g, "").trim();
  if (!s || s === "-" || s === "—") return null;
  let negative = false;
  if (/^\(.*\)$/.test(s)) { negative = true; s = s.slice(1, -1); }
  if (/DR$/i.test(s)) { negative = true; s = s.replace(/DR$/i, ""); }
  if (/CR$/i.test(s)) { s = s.replace(/CR$/i, ""); }
  s = s.trim();
  if (!/^[+-]?\d*\.?\d+$/.test(s)) return null;
  const n = parseFloat(s);
  return negative ? -Math.abs(n) : n;
}

/* Accepts YYYY-MM-DD, DD/MM/YYYY, DD-MM-YYYY, DD.MM.YYYY, DD MMM YYYY.
   Day-first is assumed for slash dates (UAE convention). */
function parseDate(raw) {
  const s = String(raw || "").trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return iso(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})/);
  if (m) { let y = +m[3]; if (y < 100) y += 2000; return iso(y, +m[2], +m[1]); }
  m = s.match(/^(\d{1,2})[\s-]([A-Za-z]{3,9})[\s-](\d{4})/);
  if (m) {
    const months = { jan:1,feb:2,mar:3,apr:4,may:5,jun:6,jul:7,aug:8,sep:9,oct:10,nov:11,dec:12 };
    const mon = months[m[2].slice(0, 3).toLowerCase()];
    if (mon) return iso(+m[3], mon, +m[1]);
  }
  return null;
}
function iso(y, mo, d) {
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  return y + "-" + String(mo).padStart(2, "0") + "-" + String(d).padStart(2, "0");
}

const round2 = n => Math.round((n + Number.EPSILON) * 100) / 100;
const fmt = n => n === null || n === undefined ? "" :
  n.toLocaleString("en-AE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function findColumn(headers, patterns) {
  const norm = headers.map(h => String(h).toLowerCase().replace(/[^a-z]/g, ""));
  for (const p of patterns) {
    const i = norm.findIndex(h => h.includes(p));
    if (i !== -1) return i;
  }
  return -1;
}

/* ---------- Tool 1: bank statement cleaner ---------- */
function cleanBankStatement(text) {
  const rows = parseCSV(text);
  if (rows.length < 2) return { error: "Paste a CSV with a header row and at least one transaction." };
  const headers = rows[0];
  const col = {
    date: findColumn(headers, ["valuedate", "transactiondate", "date"]),
    label: findColumn(headers, ["description", "narration", "details", "particulars", "label", "remarks"]),
    debit: findColumn(headers, ["debit", "withdrawal", "paidout", "moneyout"]),
    credit: findColumn(headers, ["credit", "deposit", "paidin", "moneyin"]),
    amount: findColumn(headers, ["amount", "transactionamount"]),
    balance: findColumn(headers, ["balance"]),
    reference: findColumn(headers, ["reference", "refno", "chequeno", "chqno", "transactionid"])
  };
  if (col.date === -1) return { error: "Could not find a date column. Expected a header like Date or Transaction Date." };
  if (col.debit === -1 && col.credit === -1 && col.amount === -1)
    return { error: "Could not find Debit/Credit or Amount columns." };

  const out = [], seen = new Map();
  let totalIn = 0, totalOut = 0, skipped = 0, duplicates = 0, closing = null;

  for (const r of rows.slice(1)) {
    const date = parseDate(r[col.date]);
    let amount = null;
    if (col.debit !== -1 || col.credit !== -1) {
      const d = col.debit !== -1 ? parseAmount(r[col.debit]) : null;
      const c = col.credit !== -1 ? parseAmount(r[col.credit]) : null;
      if (d !== null && d !== 0) amount = -Math.abs(d);
      else if (c !== null && c !== 0) amount = Math.abs(c);
    }
    if (amount === null && col.amount !== -1) amount = parseAmount(r[col.amount]);
    if (!date || amount === null) { skipped++; continue; }
    const label = col.label !== -1 ? String(r[col.label] || "").trim() : "";
    const balance = col.balance !== -1 ? parseAmount(r[col.balance]) : null;
    const reference = col.reference !== -1 ? String(r[col.reference] || "").trim() : "";
    const key = [date, label.toLowerCase(), amount.toFixed(2), reference].join("|");
    const duplicate = seen.has(key);
    if (duplicate) duplicates++; else seen.set(key, true);
    if (amount > 0) totalIn += amount; else totalOut += -amount;
    if (balance !== null) closing = balance;
    out.push({ date, label, amount: round2(amount), balance, reference, duplicate });
  }
  if (!out.length) return { error: "No readable transactions found. Check the date and amount formats." };
  return {
    rows: out, skipped, duplicates,
    totalIn: round2(totalIn), totalOut: round2(totalOut),
    net: round2(totalIn - totalOut), closingBalance: closing
  };
}

function bankRowsToCSV(result) {
  const rows = [["date", "label", "amount", "balance", "reference"]];
  for (const r of result.rows)
    rows.push([r.date, r.label, r.amount.toFixed(2),
      r.balance === null ? "" : r.balance.toFixed(2), r.reference]);
  return toCSV(rows);
}

/* ---------- Tool 2: VAT ---------- */
function calculateVAT(amount, ratePercent, mode) {
  const a = Number(amount), rate = Number(ratePercent) / 100;
  if (!isFinite(a) || a < 0 || !isFinite(rate) || rate < 0) return null;
  let net, vat, gross;
  if (mode === "gross") { gross = a; net = a / (1 + rate); vat = gross - net; }
  else { net = a; vat = a * rate; gross = net + vat; }
  return { net: round2(net), vat: round2(vat), gross: round2(gross) };
}

/* ---------- Tool 3: WPS payroll checker ---------- */
function isValidUAEIBAN(raw) {
  const iban = String(raw || "").replace(/[\s-]/g, "").toUpperCase();
  if (!/^AE\d{21}$/.test(iban)) return false;
  const rearranged = iban.slice(4) + iban.slice(0, 4);
  let remainder = 0;
  for (const ch of rearranged) {
    const digits = /[A-Z]/.test(ch) ? String(ch.charCodeAt(0) - 55) : ch;
    for (const d of digits) remainder = (remainder * 10 + Number(d)) % 97;
  }
  return remainder === 1;
}

function checkPayroll(text) {
  const rows = parseCSV(text);
  if (rows.length < 2) return { error: "Paste a CSV with a header row and at least one employee." };
  const headers = rows[0];
  const col = {
    name: findColumn(headers, ["employeename", "employee", "name"]),
    iban: findColumn(headers, ["iban", "accountnumber", "bankaccount"]),
    salary: findColumn(headers, ["netsalary", "salary", "amount", "pay"])
  };
  if (col.iban === -1 || col.salary === -1)
    return { error: "Could not find IBAN and Salary columns." };

  const out = [], seenIban = new Map();
  let total = 0, problems = 0;
  for (const r of rows.slice(1)) {
    const name = col.name !== -1 ? String(r[col.name] || "").trim() : "";
    const iban = String(r[col.iban] || "").replace(/[\s-]/g, "").toUpperCase();
    const salary = parseAmount(r[col.salary]);
    const issues = [];
    if (!name) issues.push("missing name");
    if (!iban) issues.push("missing IBAN");
    else if (!isValidUAEIBAN(iban)) issues.push("invalid UAE IBAN");
    else if (seenIban.has(iban)) issues.push("duplicate IBAN (also " + seenIban.get(iban) + ")");
    else seenIban.set(iban, name || "another row");
    if (salary === null) issues.push("missing salary");
    else if (salary <= 0) issues.push("salary is zero/negative");
    if (salary !== null && salary > 0) total += salary;
    if (issues.length) problems++;
    out.push({ name, iban, salary, issues });
  }
  return { rows: out, total: round2(total), problems, employees: out.length };
}

/* ---------- Samples (fictional data) ---------- */
const BANK_SAMPLE = [
  "Date,Description,Debit,Credit,Balance,Reference",
  "01/12/2026,Opening balance brought forward,,,10000.00,",
  "02/12/2026,Customer payment INV-1042,,5250.00,15250.00,FT26001",
  "03/12/2026,Office rent - December,4500.00,,10750.00,CHQ-118",
  "04/12/2026,Bank charges,25.00,,10725.00,",
  "05/12/2026,Supplier payment - ABC Trading,2310.50,,8414.50,FT26002",
  "05/12/2026,Supplier payment - ABC Trading,2310.50,,8414.50,FT26002"
].join("\n");

const WPS_SAMPLE = [
  "Employee,IBAN,Salary",
  "Ahmed Khan,AE070331234567890123456,6500",
  "Maria Santos,AE480999876543210987654,4800",
  "John Mathew,AE070331234567890123456,5200",
  "Fatima Noor,AE12345,0"
].join("\n");

if (typeof module !== "undefined" && module.exports) {
  module.exports = { parseCSV, toCSV, parseAmount, parseDate, cleanBankStatement,
    bankRowsToCSV, calculateVAT, isValidUAEIBAN, checkPayroll, BANK_SAMPLE, WPS_SAMPLE };
}

/* ---------- DOM wiring (browser only) ---------- */
if (typeof document !== "undefined") {
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? "").replace(/[&<>"']/g,
    c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  document.querySelectorAll(".tabs button").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tabs button").forEach(b => b.setAttribute("aria-selected", "false"));
      btn.setAttribute("aria-selected", "true");
      ["bank", "vat", "wps"].forEach(t => { $("panel-" + t).hidden = t !== btn.dataset.tab; });
    });
  });

  function wireFile(inputId, textareaId) {
    $(inputId).addEventListener("change", e => {
      const f = e.target.files[0];
      if (f) f.text().then(t => { $(textareaId).value = t; });
    });
  }
  wireFile("bank-file", "bank-input");
  wireFile("wps-file", "wps-input");

  let lastBank = null;
  $("bank-sample").addEventListener("click", () => { $("bank-input").value = BANK_SAMPLE; $("bank-run").click(); });
  $("bank-run").addEventListener("click", () => {
    const r = cleanBankStatement($("bank-input").value);
    if (r.error) { $("bank-summary").innerHTML = '<p class="bad">' + esc(r.error) + "</p>"; $("bank-table").innerHTML = ""; return; }
    lastBank = r;
    $("bank-download").disabled = false;
    $("bank-summary").innerHTML = '<div class="cards">' +
      card(fmt(r.totalIn), "Money in (AED)") + card(fmt(r.totalOut), "Money out (AED)") +
      card(fmt(r.net), "Net movement (AED)") +
      card(r.closingBalance === null ? "—" : fmt(r.closingBalance), "Closing balance (AED)") +
      card(r.rows.length, "Transactions") +
      card(r.duplicates, "Possible duplicates") + "</div>" +
      (r.skipped ? '<p class="note">' + r.skipped + " row(s) skipped (no readable date/amount, e.g. opening-balance lines).</p>" : "") +
      (r.duplicates ? '<p class="bad">Highlighted rows look like exact duplicates — check before importing.</p>' : "");
    $("bank-table").innerHTML =
      "<tr><th>Date</th><th>Label</th><th class='num'>Amount</th><th class='num'>Balance</th><th>Reference</th></tr>" +
      r.rows.map(x => "<tr" + (x.duplicate ? " class='dup'" : "") + "><td>" + x.date + "</td><td>" +
        esc(x.label) + "</td><td class='num'>" + fmt(x.amount) + "</td><td class='num'>" +
        fmt(x.balance) + "</td><td>" + esc(x.reference) + "</td></tr>").join("");
  });
  $("bank-download").addEventListener("click", () => {
    if (!lastBank) return;
    const blob = new Blob([bankRowsToCSV(lastBank)], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "bank-statement-clean.csv";
    a.click();
    URL.revokeObjectURL(a.href);
  });

  function card(value, label) {
    return '<div class="card"><b>' + esc(value) + "</b><span>" + esc(label) + "</span></div>";
  }

  function runVAT() {
    const r = calculateVAT($("vat-amount").value, $("vat-rate").value, $("vat-mode").value);
    $("vat-result").innerHTML = r
      ? '<div class="cards">' + card("AED " + fmt(r.net), "Net amount") +
        card("AED " + fmt(r.vat), "VAT") + card("AED " + fmt(r.gross), "Gross amount") + "</div>"
      : '<p class="bad">Enter a valid amount and rate.</p>';
  }
  ["vat-amount", "vat-rate", "vat-mode"].forEach(id => $(id).addEventListener("input", runVAT));
  runVAT();

  $("wps-sample").addEventListener("click", () => { $("wps-input").value = WPS_SAMPLE; $("wps-run").click(); });
  $("wps-run").addEventListener("click", () => {
    const r = checkPayroll($("wps-input").value);
    if (r.error) { $("wps-summary").innerHTML = '<p class="bad">' + esc(r.error) + "</p>"; $("wps-table").innerHTML = ""; return; }
    $("wps-summary").innerHTML = '<div class="cards">' +
      card(r.employees, "Employees") + card("AED " + fmt(r.total), "Total payroll") +
      card(r.problems, "Rows with problems") + "</div>" +
      (r.problems === 0
        ? '<p class="good">No problems found. Agree the total to your salary register, then generate the SIF.</p>'
        : '<p class="bad">Fix the highlighted rows before generating the SIF file.</p>');
    $("wps-table").innerHTML =
      "<tr><th>Employee</th><th>IBAN</th><th class='num'>Salary (AED)</th><th>Check</th></tr>" +
      r.rows.map(x => "<tr" + (x.issues.length ? " class='dup'" : "") + "><td>" + esc(x.name) +
        "</td><td>" + esc(x.iban) + "</td><td class='num'>" + fmt(x.salary) + "</td><td>" +
        (x.issues.length ? '<span class="bad">' + esc(x.issues.join("; ")) + "</span>"
                         : '<span class="good">OK</span>') + "</td></tr>").join("");
  });
}
