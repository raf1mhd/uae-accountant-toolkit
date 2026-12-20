const test = require("node:test");
const assert = require("node:assert");
const t = require("../app.js");

test("parseAmount handles UAE bank formats", () => {
  assert.strictEqual(t.parseAmount("1,234.50"), 1234.50);
  assert.strictEqual(t.parseAmount("(1,234.50)"), -1234.50);
  assert.strictEqual(t.parseAmount("500.00 DR"), -500);
  assert.strictEqual(t.parseAmount("500.00 CR"), 500);
  assert.strictEqual(t.parseAmount("AED 2,000"), 2000);
  assert.strictEqual(t.parseAmount(""), null);
  assert.strictEqual(t.parseAmount("-"), null);
});

test("parseDate is day-first and validates real dates", () => {
  assert.strictEqual(t.parseDate("02/12/2026"), "2026-12-02");
  assert.strictEqual(t.parseDate("2026-12-02"), "2026-12-02");
  assert.strictEqual(t.parseDate("2 Dec 2026"), "2026-12-02");
  assert.strictEqual(t.parseDate("31/02/2026"), null);
});

test("cleanBankStatement signs debit/credit and flags duplicates", () => {
  const r = t.cleanBankStatement(t.BANK_SAMPLE);
  assert.strictEqual(r.rows.length, 5); // opening-balance line skipped
  assert.strictEqual(r.skipped, 1);
  assert.strictEqual(r.totalIn, 5250);
  assert.strictEqual(r.totalOut, 4500 + 25 + 2310.50 * 2);
  assert.strictEqual(r.duplicates, 1);
  assert.strictEqual(r.closingBalance, 8414.50);
  assert.strictEqual(r.rows[0].date, "2026-12-02");
  assert.strictEqual(r.rows[1].amount, -4500);
});

test("cleanBankStatement accepts a single signed Amount column", () => {
  const r = t.cleanBankStatement(
    "Transaction Date,Narration,Amount,Balance\n05-12-2026,Card payment,-120.00,880.00");
  assert.strictEqual(r.rows[0].amount, -120);
  assert.strictEqual(r.rows[0].label, "Card payment");
});

test("bankRowsToCSV produces the import header", () => {
  const csv = t.bankRowsToCSV(t.cleanBankStatement(t.BANK_SAMPLE));
  assert.ok(csv.startsWith("date,label,amount,balance,reference\n"));
  assert.ok(csv.includes("2026-12-02,Customer payment INV-1042,5250.00,15250.00,FT26001"));
});

test("calculateVAT works in both directions at 5%", () => {
  assert.deepStrictEqual(t.calculateVAT(1000, 5, "net"), { net: 1000, vat: 50, gross: 1050 });
  assert.deepStrictEqual(t.calculateVAT(1050, 5, "gross"), { net: 1000, vat: 50, gross: 1050 });
  assert.strictEqual(t.calculateVAT(-5, 5, "net"), null);
});

test("isValidUAEIBAN checks format and mod-97 checksum", () => {
  assert.strictEqual(t.isValidUAEIBAN("AE070331234567890123456"), true);
  assert.strictEqual(t.isValidUAEIBAN("AE07 0331 2345 6789 0123 456"), true);
  assert.strictEqual(t.isValidUAEIBAN("AE070331234567890123457"), false);
  assert.strictEqual(t.isValidUAEIBAN("AE12345"), false);
  assert.strictEqual(t.isValidUAEIBAN("GB29NWBK60161331926819"), false);
});

test("checkPayroll flags duplicates, bad IBANs and zero salary", () => {
  const r = t.checkPayroll(t.WPS_SAMPLE);
  assert.strictEqual(r.employees, 4);
  assert.strictEqual(r.total, 6500 + 4800 + 5200);
  assert.strictEqual(r.problems, 2);
  assert.ok(r.rows[2].issues.some(i => i.includes("duplicate")));
  assert.ok(r.rows[3].issues.some(i => i.includes("invalid")));
});
