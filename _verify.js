const fs = require("fs");

const read = (p) => fs.readFileSync(p, "utf8");
const bundle = read("js/data.js") + "\n" + read("js/engine.js") + "\n" + read("js/learn.js") + "\n" +
  "return { DEMOS, analyze, GLOSSARY, guidedReading, findTerm, termFor, fmt };";
const api = new Function(bundle)();

let fails = 0;
const check = (label, fn) => {
  try {
    const out = fn();
    if (out == null || out === "" || String(out).includes("undefined") || String(out).includes("NaN")) {
      console.log("BAD   " + label + " -> " + String(out).slice(0, 140));
      fails++;
    }
  } catch (err) {
    console.log("THROW " + label + " -> " + err.message);
    fails++;
  }
};

for (const key of Object.keys(api.DEMOS)) {
  const report = api.analyze(api.DEMOS[key], "investor");
  console.log("\n=== " + report.company.name + " ===");

  for (const [termKey, entry] of Object.entries(api.GLOSSARY)) {
    check(`${key}/glossary/${termKey}`, () => entry.value(report));
  }

  const guide = api.guidedReading(report);
  for (const which of ["income", "balance", "cash"]) {
    check(`${key}/guide/${which}/intro`, () => guide[which].intro);
    guide[which].steps.forEach((s, i) => {
      check(`${key}/guide/${which}/step${i}`, () => s.body);
      if (!api.GLOSSARY[s.term]) { console.log("BAD   missing term link " + s.term); fails++; }
    });
  }

  console.log("equity ->", api.GLOSSARY.equity.value(report));
  console.log("ocf    ->", api.GLOSSARY.ocf.value(report));
}

const lookups = {
  "stakeholders equity": "equity",
  "stakeholder's equity": "equity",
  "shareholders equity": "equity",
  "net worth": "equity",
  "Equity": "equity",
  "operating cash flow": "ocf",
  "what is inventory": "inventory",
  "debt to equity": "debt-equity",
  "d/e": "debt-equity",
  "acid test": "quick-ratio",
  "roe": "roe",
  "receivables": "receivables",
  "debtors": "receivables",
  "cagr": "cagr",
  "free cash flow": "fcf",
  "current ratio": "current-ratio",
  "gross profit": "gross-profit",
  "capex": "capex",
  "working capital": "working-capital"
};
console.log("\n=== term lookup ===");
for (const [query, expect] of Object.entries(lookups)) {
  const got = api.findTerm(query);
  if (got !== expect) { console.log(`BAD   findTerm("${query}") -> ${got} (want ${expect})`); fails++; }
}

console.log("\n=== statement label coverage ===");
const report = api.analyze(api.DEMOS.aurelia, "analyst");
for (const which of Object.keys(report.statements)) {
  for (const row of report.statements[which].rows) {
    if (!api.termFor(row.label)) { console.log("BAD   no term for statement line: " + row.label); fails++; }
  }
}
for (const card of report.health) {
  if (!api.termFor(card.title)) { console.log("BAD   no term for health card: " + card.title); fails++; }
}
for (const row of report.peers) {
  if (!api.termFor(row.metric)) { console.log("BAD   no term for peer metric: " + row.metric); fails++; }
}

console.log(fails ? `\n${fails} problem(s)` : "\nAll checks passed");
