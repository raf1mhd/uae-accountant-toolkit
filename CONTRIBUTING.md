# Contributing

Thanks for helping UAE accountants save time at month-end.

## Adding a bank format
1. Redact a sample of your bank's CSV: keep the real headers and date/amount
   formats, replace names, account numbers and amounts with fictional values.
2. Open an issue with the sample, or add it to `examples/` in a pull request.
3. If a header name isn't recognised, add it to the pattern lists in `app.js`
   (`cleanBankStatement` / `checkPayroll`) and add a test.

## Rules
- Never commit real bank, payroll or customer data — fictional samples only.
- Keep everything client-side: no network calls, no analytics, no tracking.
- Run `node --test tests/toolkit.test.js` before opening a pull request.
