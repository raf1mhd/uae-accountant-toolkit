# UAE Accountant Toolkit

Free, open-source, browser-only tools for accountants working in the UAE.
No sign-up, no server, no uploads — **your bank and payroll data never leaves your computer.**

Built by [Muhammed Rafi](https://github.com/raf1mhd), a Senior Accountant in Dubai,
from the small repetitive jobs that eat time every month-end.

## Tools

### 🏦 Bank statement CSV cleaner
Paste or upload a bank statement CSV and get back a clean import file:

- Auto-detects date, description, debit, credit, amount, balance and reference columns
  (common UAE bank header names: *Narration, Particulars, Withdrawal, Deposit…*)
- Normalises dates (`DD/MM/YYYY`, `DD-MM-YYYY`, `DD MMM YYYY`) to `YYYY-MM-DD`
- Converts separate debit/credit columns into one signed amount
- Handles `(1,234.00)`, `1,234.00 DR/CR` and `AED` prefixes
- Flags exact duplicate rows before you import them twice
- Shows money in / money out / net / closing balance to agree against the statement
- Downloads `date,label,amount,balance,reference` — map the columns in Odoo's
  import wizard or any other accounting system

### 🧾 UAE VAT calculator
Add 5% VAT to a net amount, or extract the VAT already inside a gross amount.
Rate is editable for zero-rated checks and other GCC rates.

### 👥 WPS payroll checker
Pre-submission sanity check for Wage Protection System payroll files:

- Validates UAE IBANs (`AE` + 21 digits, mod-97 checksum)
- Flags missing/duplicate IBANs and zero or negative salaries
- Totals the payroll to agree against your salary register before generating the SIF

## Run it

Open `index.html` in any browser, or serve the folder:

```bash
npx serve .
```

Sample files are in [`examples/`](examples/) — try them with the
"Load sample data" buttons. All sample data is fictional.

## Tests

```bash
node --test tests/toolkit.test.js
```

## Privacy

There is no backend and no analytics. Files you open are read with the
browser's File API and processed in memory only.

## Disclaimer

These tools do arithmetic and format checks only. They are not tax, payroll
or legal advice. Always agree totals to source documents and confirm current
FTA / MOHRE / bank requirements before filing or submitting anything.

## Contributing

Bank formats vary. If your bank's CSV doesn't parse, open an issue with a
**redacted** sample (fake names and amounts, real headers) and it can be added.
See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE) — free to use, copy and improve.
