/**
 * Fixture smoke tests for BSE/NSE Reg-33 and SEC 10-K table parsing.
 * Run: node _verify_parser.js
 */
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const code = fs.readFileSync(path.join(__dirname, "js", "pdf.js"), "utf8");
const ctx = {
  console,
  window: {},
  document: { createElement: () => ({}) },
  fetch: async () => ({ ok: false }),
  setTimeout,
  clearTimeout,
  Promise,
  Uint8Array,
  Math,
  Number,
  String,
  Array,
  Object,
  Map,
  Set,
  RegExp,
  JSON,
  Error,
  parseInt,
  isFinite,
  Infinity
};
vm.createContext(ctx);
vm.runInContext(code + "\nglobalThis.__p = { parsePdfRows, classifyPeriodColumn, selectComparableColumns, detectUnits, displayPeriod, parseNumber, scoreLabelForField, resolveField, fuzzyRatio };", ctx);
const api = ctx.__p;

function row(text, cells) {
  const built = [];
  let x = 20;
  const parts = cells || [{ text, w: 200 }];
  for (const part of parts) {
    const width = part.w || 80;
    built.push({ x, width, center: x + width / 2, text: String(part.text) });
    x += width + 12;
  }
  return { text: built.map((c) => c.text).join(" "), cells: built };
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

// --- Reg 33 mixed columns: prefer year-ended pair ---
{
  const hits = [
    { text: "Three months ended 30/06/2025", center: 100, x: 60, width: 80 },
    { text: "Preceding three months ended 31/03/2025", center: 200, x: 160, width: 80 },
    { text: "Corresponding three months ended 30/06/2024", center: 300, x: 260, width: 80 },
    { text: "Year to date 30/06/2025", center: 400, x: 360, width: 80 },
    { text: "Year ended 31/03/2025", center: 500, x: 460, width: 80 },
    { text: "Year ended 31/03/2024", center: 600, x: 560, width: 80 }
  ];
  const picked = api.selectComparableColumns(hits);
  assert(picked.length === 2, `Reg33 expected 2 annual cols, got ${picked.length}`);
  assert(picked.every((c) => api.classifyPeriodColumn(c.text).kind === "annual"), "Reg33 should pick annual columns");
}

// --- Full Reg 33-style P&L extract ---
{
  // Visual LTR: Q current, Q corresponding, Year FY25, Year FY24
  const hdr = [
    { text: "Particulars", w: 240 },
    { text: "Three months ended 30/06/2025", w: 90 },
    { text: "Corresponding three months ended 30/06/2024", w: 90 },
    { text: "Year ended 31/03/2025", w: 90 },
    { text: "Year ended 31/03/2024", w: 90 }
  ];
  const mk = (label, vals) => {
    const cells = [{ text: label, w: 240 }];
    vals.forEach((v) => cells.push({ text: String(v), w: 90 }));
    return row(label, cells);
  };
  const rows = [
    row("Eternal Limited"),
    row("Statement of consolidated unaudited financial results for the quarter ended 30 June 2025"),
    row("Regulation 33 of SEBI LODR"),
    row("(Rs. in crores)"),
    row("Particulars", hdr),
    mk("Revenue from operations", [7167, 4206, 20243, 12114]),
    mk("Finance costs", [40, 28, 154, 72]),
    mk("Profit / (Loss) before tax", [60, 300, 697, 291]),
    mk("Net Profit / (Loss) for the period after tax", [25, 253, 527, 351])
  ];
  const company = api.parsePdfRows(rows, "eternal-q1.pdf");
  assert(company.periods.length >= 2, "Reg33 periods");
  assert(company.income.revenue.length === company.periods.length, "Reg33 revenue length");
  assert(company.currency === "INR", `Reg33 currency ${company.currency}`);
  assert(company.unit === "crore", `Reg33 unit ${company.unit}`);
  // Year-ended pair should win over quarter columns.
  assert(company.income.revenue.includes(20243) || company.income.revenue[company.income.revenue.length - 1] === 20243 || company.income.revenue[0] === 12114 || company.income.revenue.includes(12114), `Reg33 expected annual revenue, got ${company.income.revenue}`);
  console.log("Reg33 OK", company.periods, "rev", company.income.revenue, "pat", company.income.netProfit, company.source);
}

// --- SEC 10-K style ---
{
  const rows = [
    row("UNITED STATES SECURITIES AND EXCHANGE COMMISSION"),
    row("FORM 10-K"),
    row("Example Technologies, Inc."),
    row("Consolidated Statements of Operations"),
    row("(In millions, except per share data)"),
    row("Years Ended December 31,", [
      { text: "Years Ended December 31,", w: 220 },
      { text: "2024", w: 70 },
      { text: "2023", w: 70 },
      { text: "2022", w: 70 }
    ]),
    row("Net sales", [
      { text: "Net sales", w: 220 },
      { text: "12000", w: 70 },
      { text: "10000", w: 70 },
      { text: "8500", w: 70 }
    ]),
    row("Cost of sales", [
      { text: "Cost of sales", w: 220 },
      { text: "7200", w: 70 },
      { text: "6100", w: 70 },
      { text: "5200", w: 70 }
    ]),
    row("Income from operations", [
      { text: "Income from operations", w: 220 },
      { text: "2100", w: 70 },
      { text: "1800", w: 70 },
      { text: "1400", w: 70 }
    ]),
    row("Interest expense", [
      { text: "Interest expense", w: 220 },
      { text: "120", w: 70 },
      { text: "110", w: 70 },
      { text: "100", w: 70 }
    ]),
    row("Net income", [
      { text: "Net income", w: 220 },
      { text: "1600", w: 70 },
      { text: "1400", w: 70 },
      { text: "1100", w: 70 }
    ]),
    row("Consolidated Balance Sheets"),
    row("December 31,", [
      { text: "December 31,", w: 220 },
      { text: "2024", w: 70 },
      { text: "2023", w: 70 },
      { text: "2022", w: 70 }
    ]),
    row("Cash and cash equivalents", [
      { text: "Cash and cash equivalents", w: 220 },
      { text: "900", w: 70 },
      { text: "700", w: 70 },
      { text: "500", w: 70 }
    ]),
    row("Accounts receivable", [
      { text: "Accounts receivable", w: 220 },
      { text: "1100", w: 70 },
      { text: "950", w: 70 },
      { text: "800", w: 70 }
    ]),
    row("Total current assets", [
      { text: "Total current assets", w: 220 },
      { text: "4000", w: 70 },
      { text: "3500", w: 70 },
      { text: "3000", w: 70 }
    ]),
    row("Total assets", [
      { text: "Total assets", w: 220 },
      { text: "18000", w: 70 },
      { text: "16000", w: 70 },
      { text: "14000", w: 70 }
    ]),
    row("Total current liabilities", [
      { text: "Total current liabilities", w: 220 },
      { text: "3200", w: 70 },
      { text: "2900", w: 70 },
      { text: "2500", w: 70 }
    ]),
    row("Long-term debt", [
      { text: "Long-term debt", w: 220 },
      { text: "5000", w: 70 },
      { text: "4800", w: 70 },
      { text: "4500", w: 70 }
    ]),
    row("Total stockholders' equity", [
      { text: "Total stockholders' equity", w: 220 },
      { text: "9000", w: 70 },
      { text: "8000", w: 70 },
      { text: "7000", w: 70 }
    ])
  ];
  const company = api.parsePdfRows(rows, "example-10k.pdf");
  assert(company.currency === "USD", `10K currency ${company.currency}`);
  assert(company.unit === "million", `10K unit ${company.unit}`);
  assert(company.periods.length === 3, `10K periods ${company.periods}`);
  assert(Math.abs(company.income.revenue[2] - 12000) < 0.01, `10K rev ${company.income.revenue}`);
  assert(Math.abs(company.income.netProfit[2] - 1600) < 0.01, `10K pat ${company.income.netProfit}`);
  assert(Math.abs(company.balance.totalAssets[2] - 18000) < 0.01, `10K assets ${company.balance.totalAssets}`);
  assert(/SEC 10-K/i.test(company.source), `10K source ${company.source}`);
  console.log("SEC 10-K OK", company.periods, company.name, company.source);
}

// --- Fuzzy taxonomy: near-miss labels ---
{
  const score = api.scoreLabelForField("total turnover from operations", { key: "revenue", patterns: [/revenue from operations/], allowZero: true });
  assert(score >= 0.85, `fuzzy revenue score ${score}`);
  const hit = api.resolveField("net earnings attributable to owners");
  // may map to netProfit via fuzzy on "net earnings"
  assert(api.fuzzyRatio("net income", "net incom") >= 0.85, "levenshtein sanity");
  assert(api.parseNumber("(1,234.50)") === -1234.5, "paren negative");
  assert(api.parseNumber("1,234.50-") === -1234.5, "trailing negative");
  console.log("Fuzzy/normalize OK", score);
}

console.log("All parser fixtures passed.");
