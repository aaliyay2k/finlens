import { analyzeCompany, getEngine } from "./engine.js";

function esc(s) {
  return String(s).replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]));
}

function shortName(r) {
  return r.company.name.replace(/ Ltd| Limited| Products/gi, "").trim();
}

function viewOf(r) {
  const { last } = getEngine();
  const rt = last(r.ratios);
  const c = r.company;
  const eq = last(c.balance.equity);
  const ocf = last(c.cashflow.operating);
  const pat = last(c.income.netProfit);
  const high = r.flags.filter((f) => f.severity === "high");
  const issues = [];
  if (eq < 0) issues.push(`Shareholders' equity is negative (${getEngine().fmt.amt(eq)}).`);
  if (rt.currentRatio < 1) issues.push(`Current ratio ${getEngine().fmt.x(rt.currentRatio)} — short-term dues exceed short-term assets.`);
  else if (rt.currentRatio < 1.3) issues.push(`Current ratio ${getEngine().fmt.x(rt.currentRatio)} is a thin cushion.`);
  if (pat < 0) issues.push(`Latest year is a loss of ${getEngine().fmt.amt(pat)}.`);
  if (ocf < 0) issues.push(`Operations used cash (${getEngine().fmt.amt(ocf)}).`);
  if (eq > 0 && rt.de > Math.max(2, r.industry.de * 1.4)) {
    issues.push(`Debt/equity ${getEngine().fmt.x(rt.de)} is heavy versus industry ${getEngine().fmt.x(r.industry.de)}.`);
  }
  high.forEach((f) => issues.push(f.title));
  const pressure = issues.length;
  let call = "mixed";
  if (pressure >= 3 || r.score.tone === "Stretched" || eq < 0) call = "cautious";
  else if (pressure <= 1 && (r.score.tone === "Strong" || r.score.total >= 70)) call = "constructive";
  return { call, issues, rt, eq, ocf, pat };
}

function investText(r) {
  const v = viewOf(r);
  const { last, fmt } = getEngine();
  const c = r.company;
  const decision =
    v.call === "cautious"
      ? "Lean no — not until the books look less stretched"
      : v.call === "constructive"
        ? "Statements do not block a buy — valuation still decides"
        : "No clean yes — wait for clearer proof in the accounts";
  return {
    kind: "invest",
    call: v.call,
    decision,
    headline: r.briefing.headline,
    body: r.briefing.body,
    snapshot: {
      revenue: [c.income.revenue[0], last(c.income.revenue)],
      netProfit: [c.income.netProfit[0], last(c.income.netProfit)],
      currentRatio: last(r.ratios).currentRatio,
      de: last(r.ratios).de,
      ocf: last(c.cashflow.operating),
      score: r.score.total,
      tone: r.score.tone
    },
    issues: v.issues.slice(0, 5),
    disclaimer: "Not investment advice. No share price or valuation is in this file.",
    answer: `${decision}. ${shortName(r)} health ${r.score.total}/100 (${r.score.tone}). ${r.briefing.body} Latest: sales ${fmt.amt(c.income.revenue[0])} → ${fmt.amt(last(c.income.revenue))}, PAT ${fmt.amt(c.income.netProfit[0])} → ${fmt.amt(last(c.income.netProfit))}, OCF ${fmt.amt(last(c.cashflow.operating))}. ${v.issues.slice(0, 2).join(" ")} Not advice — statements only.`
  };
}

function compareText(r) {
  const { last, fmt } = getEngine();
  const c = r.company;
  const i0 = Math.max(0, c.periods.length - 2);
  const i1 = c.periods.length - 1;
  const lines = [
    ["Revenue", c.income.revenue[i0], c.income.revenue[i1]],
    ["Net profit", c.income.netProfit[i0], c.income.netProfit[i1]],
    ["Operating cash flow", c.cashflow.operating[i0], c.cashflow.operating[i1]],
    ["Total debt", c.balance.totalDebt[i0], c.balance.totalDebt[i1]],
    ["Equity", c.balance.equity[i0], c.balance.equity[i1]]
  ].map(([label, a, b]) => `${label}: ${fmt.amt(a)} → ${fmt.amt(b)}`);
  return {
    kind: "compare",
    from: c.periods[i0],
    to: c.periods[i1],
    lines,
    answer: `${c.periods[i0]} vs ${c.periods[i1]}: ${lines.join("; ")}.`
  };
}

function outlookText(r) {
  const v = viewOf(r);
  const { last, fmt, cagr, yearsSpan } = getEngine();
  const y = yearsSpan(r.company.periods);
  const rev = cagr(r.company.income.revenue[0], last(r.company.income.revenue), y);
  const pat = cagr(r.company.income.netProfit[0], last(r.company.income.netProfit), y);
  const base =
    v.call === "constructive"
      ? "Base case: continuity if cash keeps confirming"
      : v.call === "cautious"
        ? "Base case: repair first, growth later"
        : "Base case: wait for the next clean year";
  return {
    kind: "outlook",
    call: v.call,
    base,
    revenueCagr: rev,
    profitCagr: pat,
    issues: v.issues.slice(0, 4),
    answer: `${base}. Revenue CAGR ${fmt.pct(rev, 1)}, profit CAGR ${fmt.pct(pat, 1)}. ${v.issues.slice(0, 2).join(" ")} This is a trajectory from the statements, not a price target.`
  };
}

function horizonText(r) {
  const out = outlookText(r);
  const pick =
    out.call === "cautious"
      ? "Neither looks clean — avoid forcing a trade"
      : out.call === "constructive"
        ? "If you buy, bias long-term — not a flip"
        : "Not a short-term story — and long-term needs proof";
  return {
    kind: "horizon",
    call: out.call,
    pick,
    answer: `${pick}. Short-term moves need price and news (not in this file). Long-term only as strong as cash, equity and margins repeating. Call from accounts: ${out.call}.`
  };
}

function summaryText(r) {
  return {
    kind: "summary",
    score: r.score.total,
    tone: r.score.tone,
    headline: r.briefing.headline,
    body: r.briefing.body,
    answer: `${shortName(r)}: ${r.briefing.headline} ${r.briefing.body} Score ${r.score.total}/100 (${r.score.tone}).`
  };
}

function flagsText(r) {
  const high = r.flags.filter((f) => f.severity === "high");
  return {
    kind: "flags",
    flags: r.flags.map((f) => ({ severity: f.severity, title: f.title, note: f.investor })),
    answer: high.length
      ? `${high.length} high-severity signal(s): ${high.map((f) => f.title).join("; ")}.`
      : "Nothing high-severity fired on the standard screen."
  };
}

function termText(r, key) {
  const { GLOSSARY, fmt } = getEngine();
  const entry = GLOSSARY[key];
  if (!entry) return null;
  let companyValue = "";
  try {
    companyValue = entry.value ? entry.value(r) : "";
  } catch {
    companyValue = "";
  }
  return {
    kind: "term",
    term: entry.term,
    plain: entry.plain,
    formula: entry.formula,
    companyValue,
    answer: `${entry.term}: ${entry.plain} Formula: ${fmt.localize ? fmt.localize(entry.formula) : entry.formula}. ${companyValue}`
  };
}

export function answerQuestion(company, question, mode = "investor") {
  const q = String(question || "").toLowerCase().trim();
  if (!q) throw new Error("Question is required.");
  const report = analyzeCompany(company, mode);
  const { findTerm } = getEngine();

  if (/\b(long[- ]?term|short[- ]?term|long run|short run)\b/.test(q) || /\b(long|short)\b.*\b(term|hold|invest|buy)\b/.test(q)) {
    return { reportId: null, ...horizonText(report) };
  }
  if (/\b(future|outlook|forecast|predict|prediction|prospects|ahead)\b/.test(q)) {
    return { reportId: null, ...outlookText(report) };
  }
  if (/\b(compar(e|ison)|versus|vs|last year|yoy|this year|previous year)\b/.test(q) && !/\bpeer|industry\b/.test(q)) {
    return { reportId: null, ...compareText(report) };
  }
  if (/\b(should (i|you|we) (buy|invest)|would you invest|worth invest|buy this|invest in this|buy or sell)\b/.test(q) || /\binvest in this\b/.test(q)) {
    return { reportId: null, ...investText(report) };
  }
  if (/\b(worry|risk|red flag|alert|concern|problem)\b/.test(q)) {
    return { reportId: null, ...flagsText(report) };
  }
  if (/\b(summary|how healthy|overview|verdict|tell me about)\b/.test(q)) {
    return { reportId: null, ...summaryText(report) };
  }

  const key = findTerm(q.replace(/^(explain|what is|what's|define)\s+/i, ""));
  if (key) {
    const term = termText(report, key);
    if (term) return { reportId: null, ...term };
  }

  const invest = investText(report);
  return {
    reportId: null,
    kind: "open",
    call: invest.call,
    issues: invest.issues,
    answer: `I don't have a canned reply for that wording, so here is what matters in these accounts: ${invest.issues.slice(0, 3).join(" ") || "nothing in the usual danger list jumped out."} Ask about invest, compare years, future outlook, long vs short term, or any line like equity or cash.`
  };
}

export function companyContext(company, mode = "investor") {
  const report = analyzeCompany(company, mode);
  const { last } = getEngine();
  return {
    name: report.company.name,
    periods: report.company.periods,
    score: report.score,
    briefing: report.briefing,
    flags: report.flags.map((f) => ({ severity: f.severity, title: f.title })),
    latest: {
      revenue: last(report.company.income.revenue),
      netProfit: last(report.company.income.netProfit),
      ocf: last(report.company.cashflow.operating),
      equity: last(report.company.balance.equity),
      debt: last(report.company.balance.totalDebt),
      currentRatio: last(report.ratios).currentRatio,
      de: last(report.ratios).de
    }
  };
}
