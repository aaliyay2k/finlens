const UNITS = {
  crore: { suffix: " Cr", scale: 1e7, word: "crore" },
  lakh: { suffix: " L", scale: 1e5, word: "lakh" },
  billion: { suffix: " bn", scale: 1e9, word: "billion" },
  million: { suffix: " mn", scale: 1e6, word: "million" },
  thousand: { suffix: "k", scale: 1e3, word: "thousand" },
  absolute: { suffix: "", scale: 1, word: "units" }
};

const CURRENCIES = {
  INR: { symbol: "₹", locale: "en-IN", home: "crore" },
  USD: { symbol: "$", locale: "en-US", home: "million" },
  EUR: { symbol: "€", locale: "en-GB", home: "million" },
  GBP: { symbol: "£", locale: "en-GB", home: "million" },
  JPY: { symbol: "¥", locale: "en-US", home: "million" },
  AUD: { symbol: "A$", locale: "en-AU", home: "million" },
  CAD: { symbol: "C$", locale: "en-CA", home: "million" },
  SGD: { symbol: "S$", locale: "en-SG", home: "million" },
  AED: { symbol: "AED ", locale: "en-US", home: "million" },
  CHF: { symbol: "CHF ", locale: "en-US", home: "million" }
};

const fmt = {
  money: { currency: "INR", unit: "crore", symbol: "₹", suffix: " Cr", locale: "en-IN" },

  // Figures are stored in whatever unit the source reported. Display reads from here.
  setUnits(currency, unit) {
    const cur = CURRENCIES[String(currency || "INR").toUpperCase()] || CURRENCIES.INR;
    const u = UNITS[String(unit || "").toLowerCase()] || UNITS[cur.home];
    fmt.money = {
      currency: String(currency || "INR").toUpperCase(),
      unit: u.word,
      symbol: cur.symbol,
      suffix: u.suffix,
      locale: cur.locale
    };
  },
  sym() { return fmt.money.symbol; },
  // Teaching analogies are written with rupees; swap the glyph for other currencies.
  localize(text) {
    const s = String(text);
    return fmt.money.symbol === "₹" ? s : s.replace(/₹/g, fmt.money.symbol);
  },
  unitNote() {
    const tail = fmt.money.suffix.trim();
    return tail ? `figures in ${fmt.money.symbol} ${tail}` : `figures in ${fmt.money.currency}`;
  },
  pct(n, digits = 0) {
    if (n == null || !isFinite(n)) return "—";
    const v = n * 100;
    const sign = v > 0.05 ? "+" : "";
    return sign + v.toFixed(digits) + "%";
  },
  share(n, digits = 1) {
    if (n == null || !isFinite(n)) return "—";
    return (n * 100).toFixed(digits) + "%";
  },
  pctPts(n) {
    if (n == null || !isFinite(n)) return "—";
    const v = n * 100;
    const sign = v > 0.05 ? "+" : "";
    return sign + v.toFixed(1) + " pp";
  },
  amt(n) {
    if (n == null || !isFinite(n)) return "—";
    const m = fmt.money;
    const sign = n < 0 ? "−" : "";
    return sign + m.symbol + Math.abs(n).toLocaleString(m.locale, { maximumFractionDigits: 1 }) + m.suffix;
  },
  x(n) {
    if (n == null || !isFinite(n)) return "—";
    return n.toFixed(2) + "x";
  },
  span(periods) {
    const from = periods[0];
    const to = periods[periods.length - 1];
    if (from === to) return from;
    return /[-–/]/.test(from) ? `${from} to ${to}` : `${from}–${to}`;
  },
  num(n, d = 1) {
    if (n == null || !isFinite(n)) return "—";
    return n.toLocaleString(fmt.money.locale, { maximumFractionDigits: d, minimumFractionDigits: 0 });
  },
  rupees(n) {
    if (n == null || !isFinite(n)) return "—";
    return fmt.sym() + n.toFixed(2);
  }
};

function last(arr) { return arr[arr.length - 1]; }
function prev(arr) { return arr[arr.length - 2]; }
function cagr(start, end, years) {
  if (!start || start <= 0 || !end || years <= 0) return null;
  return Math.pow(end / start, 1 / years) - 1;
}
function yoy(arr) {
  const a = last(arr), b = prev(arr);
  if (b == null || b === 0) return null;
  return (a - b) / Math.abs(b);
}
function deltaAbs(arr) { return last(arr) - prev(arr); }
function yearsSpan(periods) { return Math.max(periods.length - 1, 1); }
function sparkPoints(values) {
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  return values.map((v, i) => {
    const x = values.length === 1 ? 50 : (i / (values.length - 1)) * 100;
    const y = 28 - ((v - min) / span) * 22;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(" ");
}

function ratiosFor(company) {
  const { income: i, balance: b, cashflow: c } = company;
  return i.revenue.map((_, t) => {
    const rev = i.revenue[t];
    return {
      grossMargin: rev ? (rev - i.cogs[t]) / rev : null,
      opMargin: rev ? i.operatingProfit[t] / rev : null,
      netMargin: rev ? i.netProfit[t] / rev : null,
      currentRatio: b.currentLiabilities[t] ? b.currentAssets[t] / b.currentLiabilities[t] : null,
      quickRatio: b.currentLiabilities[t] ? (b.currentAssets[t] - b.inventory[t]) / b.currentLiabilities[t] : null,
      de: b.equity[t] ? b.totalDebt[t] / b.equity[t] : null,
      interestCover: i.interest[t] ? i.operatingProfit[t] / i.interest[t] : null,
      roe: b.equity[t] ? i.netProfit[t] / b.equity[t] : null,
      roa: b.totalAssets[t] ? i.netProfit[t] / b.totalAssets[t] : null,
      wc: b.currentAssets[t] - b.currentLiabilities[t],
      fcf: c.operating[t] - (c.capex[t] || 0),
      ocfMargin: rev ? c.operating[t] / rev : null,
      recToSales: rev ? b.receivables[t] / rev : null,
      invToCogs: i.cogs[t] ? b.inventory[t] / i.cogs[t] : null
    };
  });
}

function detectFlags(company, r) {
  const { income: i, balance: b, cashflow: c, periods } = company;
  const n = periods.length;
  const flags = [];
  const revUp = last(i.revenue) > i.revenue[0];
  const ocfDown2 = n >= 3 && c.operating[n - 1] < c.operating[n - 2] && c.operating[n - 2] < c.operating[n - 3];
  if (revUp && ocfDown2) {
    flags.push({
      id: "rev-ocf",
      severity: "high",
      title: "Revenue is rising, but operating cash flow has declined for two consecutive years",
      investor: `Sales look healthy on the surface. Cash actually produced by the business, though, has been shrinking for two years in a row — from ${fmt.amt(c.operating[n - 3])} to ${fmt.amt(last(c.operating))}. Reported profit can look fine while the cash is getting harder to collect.`,
      analyst: `Top-line CAGR is positive while OCF has fallen in both ${periods[n - 2]} and ${periods[n - 1]}. PAT of ${fmt.amt(last(i.netProfit))} versus OCF of ${fmt.amt(last(c.operating))} implies weakening cash conversion. Investigate working-capital absorption, revenue quality, and any one-off accruals.`,
      evidence: `Revenue ${fmt.amt(i.revenue[0])} → ${fmt.amt(last(i.revenue))} · OCF ${fmt.amt(c.operating[n - 3])} → ${fmt.amt(c.operating[n - 2])} → ${fmt.amt(last(c.operating))}`
    });
  }

  const recCagr = cagr(b.receivables[0], last(b.receivables), yearsSpan(periods));
  const revCagr = cagr(i.revenue[0], last(i.revenue), yearsSpan(periods));
  if (recCagr != null && revCagr != null && recCagr - revCagr > 0.08) {
    flags.push({
      id: "receivables",
      severity: "high",
      title: "Receivables are growing faster than revenue",
      investor: `Customers appear to be taking longer to pay. Money owed to the company grew about ${fmt.pct(recCagr)} a year, while sales grew about ${fmt.pct(revCagr)} a year. That can mean looser credit, slower collections, or sales that are harder to turn into cash.`,
      analyst: `Receivables CAGR ${fmt.pct(recCagr, 1)} vs revenue CAGR ${fmt.pct(revCagr, 1)}. Receivables/sales moved from ${fmt.pct(r[0].recToSales)} to ${fmt.pct(last(r).recToSales)}. Check ageing, channel stuffing, and related-party balances.`,
      evidence: `Receivables ${fmt.amt(b.receivables[0])} → ${fmt.amt(last(b.receivables))} · Sales ${fmt.amt(i.revenue[0])} → ${fmt.amt(last(i.revenue))}`
    });
  }

  const debtUp = (last(b.totalDebt) - b.totalDebt[0]) / Math.max(b.totalDebt[0], 1);
  const patCagrFlag = cagr(i.netProfit[0], last(i.netProfit), yearsSpan(periods));
  const revCagrFlag = cagr(i.revenue[0], last(i.revenue), yearsSpan(periods));
  const profitWeak = last(i.netProfit) < i.netProfit[0] || (patCagrFlag || 0) < 0.07 || (revCagrFlag != null && (patCagrFlag || 0) < revCagrFlag * 0.55);
  if (debtUp > 0.35 && profitWeak && last(b.totalDebt) > b.totalDebt[0]) {
    flags.push({
      id: "debt-profit",
      severity: "high",
      title: "Debt increased significantly while profitability stayed weak",
      investor: `The company borrowed a lot more — debt went from ${fmt.amt(b.totalDebt[0])} to ${fmt.amt(last(b.totalDebt))} — but profit barely improved (${fmt.amt(i.netProfit[0])} to ${fmt.amt(last(i.netProfit))}). Extra borrowing without extra earning power is a warning to look at.`,
      analyst: `Gross debt +${fmt.pct(debtUp)} over the window while PAT CAGR is ${fmt.pct(cagr(i.netProfit[0], last(i.netProfit), yearsSpan(periods)), 1)}. Interest rose to ${fmt.amt(last(i.interest))}; coverage is now ${fmt.x(last(r).interestCover)}. Review use of proceeds vs incremental ROIC.`,
      evidence: `Debt ${fmt.amt(b.totalDebt[0])} → ${fmt.amt(last(b.totalDebt))} · PAT ${fmt.amt(i.netProfit[0])} → ${fmt.amt(last(i.netProfit))} · Interest cover ${fmt.x(r[0].interestCover)} → ${fmt.x(last(r).interestCover)}`
    });
  }

  const invCagr = cagr(b.inventory[0], last(b.inventory), yearsSpan(periods));
  if (invCagr != null && revCagr != null && invCagr - revCagr > 0.10) {
    flags.push({
      id: "inventory",
      severity: "high",
      title: "Inventory growth is substantially higher than sales growth",
      investor: `Stock in the warehouse grew much faster than what customers are buying. Inventory rose about ${fmt.pct(invCagr)} a year versus sales growth of ${fmt.pct(revCagr)}. That can tie up cash, and in a downturn leftover stock may have to be sold cheaply.`,
      analyst: `Inventory CAGR ${fmt.pct(invCagr, 1)} vs revenue CAGR ${fmt.pct(revCagr, 1)}. Inventory/COGS ${fmt.pct(r[0].invToCogs)} → ${fmt.pct(last(r).invToCogs)}. Probe mix, slow-moving SKUs, and input-price stocking.`,
      evidence: `Inventory ${fmt.amt(b.inventory[0])} → ${fmt.amt(last(b.inventory))} · Revenue ${fmt.amt(i.revenue[0])} → ${fmt.amt(last(i.revenue))}`
    });
  }

  if (last(r).currentRatio < 1.3 && last(r).currentRatio < r[0].currentRatio - 0.2) {
    flags.push({
      id: "liquidity",
      severity: "watch",
      title: "Liquidity has weakened versus short-term obligations",
      investor: `The company now has ${fmt.rupees(last(r).currentRatio)} of current assets for every ${fmt.sym()}1 of short-term obligations, compared with ${fmt.rupees(r[0].currentRatio)} previously. That does not mean it cannot pay its bills, but the safety margin is thinner.`,
      analyst: `Current ratio ${fmt.x(r[0].currentRatio)} → ${fmt.x(last(r).currentRatio)}; quick ratio ${fmt.x(last(r).quickRatio)}. Working capital ${fmt.amt(r[0].wc)} → ${fmt.amt(last(r).wc)}.`,
      evidence: `Current assets ${fmt.amt(last(b.currentAssets))} vs current liabilities ${fmt.amt(last(b.currentLiabilities))}`
    });
  }

  if (n >= 3 && b.cash[n - 1] < b.cash[n - 2] && b.cash[n - 2] < b.cash[n - 3]) {
    flags.push({
      id: "cash-drain",
      severity: "watch",
      title: "Cash on the balance sheet has declined for three consecutive years",
      investor: `The cash pile has been shrinking for three years, from ${fmt.amt(b.cash[n - 3])} to ${fmt.amt(last(b.cash))}. A growing company can spend cash on purpose — but you want to know whether that spend is building the business or plugging holes.`,
      analyst: `Cash ${fmt.amt(b.cash[n - 3])} → ${fmt.amt(last(b.cash))}. Pair with FCF of ${fmt.amt(last(r).fcf)} and financing cash flow of ${fmt.amt(last(c.financing))}.`,
      evidence: `Cash balances: ${b.cash.map((v, idx) => periods[idx] + " " + fmt.amt(v)).join(" · ")}`
    });
  }

  if (last(i.netProfit) > last(c.operating) && last(c.operating) / Math.max(last(i.netProfit), 1) < 0.75) {
    flags.push({
      id: "accrual",
      severity: "watch",
      title: "Reported profit is running ahead of cash from operations",
      investor: `The profit-and-loss account says the company earned ${fmt.amt(last(i.netProfit))}, but the cash-flow statement shows only ${fmt.amt(last(c.operating))} coming in from the actual business. Earnings quality is weaker when profit outruns cash.`,
      analyst: `OCF/PAT = ${last(i.netProfit) ? (last(c.operating) / last(i.netProfit)).toFixed(2) : "—"}. Accrual gap ${fmt.amt(last(i.netProfit) - last(c.operating))}.`,
      evidence: `PAT ${fmt.amt(last(i.netProfit))} · OCF ${fmt.amt(last(c.operating))}`
    });
  }

  if (!flags.length) {
    flags.push({
      id: "clean",
      severity: "ok",
      title: "No high-severity pattern fired on the standard screen",
      investor: `Nothing in the usual danger list jumped out — sales, profit, cash, and debt are moving in a more consistent direction. That is not a guarantee. It just means the automated scan did not find the classic mismatches.`,
      analyst: `Screened: OCF vs revenue, receivables vs sales, inventory vs sales, debt vs PAT, current ratio, cash trajectory, and OCF/PAT. None breached the default thresholds.`,
      evidence: "Default investigation rules: 2-year OCF decline with rising sales; receivables/inventory CAGR gap > 8–10 pp; debt surge with weak PAT; current ratio < 1.3 and falling."
    });
  }
  return flags;
}

function scoreCompany(company, r, industry) {
  const revCagr = cagr(company.income.revenue[0], last(company.income.revenue), yearsSpan(company.periods));
  const patCagr = cagr(company.income.netProfit[0], last(company.income.netProfit), yearsSpan(company.periods));
  const latest = last(r);
  const parts = [];

  const growthQ = Math.max(0, Math.min(100,
    50 + (revCagr || 0) * 180 + ((patCagr || 0) - (revCagr || 0)) * 220
  ));
  parts.push({ key: "Growth quality", score: growthQ });

  const profit = Math.max(0, Math.min(100, 50 + ((latest.netMargin || 0) - industry.netMargin) * 400));
  parts.push({ key: "Profitability", score: profit });

  const liq = Math.max(0, Math.min(100, 40 + ((latest.currentRatio || 0) - 1) * 55));
  parts.push({ key: "Liquidity", score: liq });

  const lev = Math.max(0, Math.min(100,
    80
    - Math.max(0, (latest.de || 0) - industry.de) * 55
    - Math.max(0, (latest.de || 0) - (r[0].de || 0)) * 35
  ));
  parts.push({ key: "Leverage", score: lev });

  const cash = Math.max(0, Math.min(100, 50 + ((latest.ocfMargin || 0) - industry.ocfMargin) * 350));
  parts.push({ key: "Cash conversion", score: cash });

  const ret = Math.max(0, Math.min(100, 45 + ((latest.roe || 0) - industry.roe) * 280));
  parts.push({ key: "Returns", score: ret });

  const total = Math.round(parts.reduce((s, p) => s + p.score, 0) / parts.length);
  const tone = total >= 75 ? "Strong" : total >= 58 ? "Fair" : "Stretched";
  return { total, tone, parts: parts.map((p) => ({ ...p, score: Math.round(p.score) })) };
}

function healthCards(company, r, mode) {
  const { income: i, balance: b, cashflow: c, periods } = company;
  const y = yearsSpan(periods);
  const revCagr = cagr(i.revenue[0], last(i.revenue), y);
  const patCagr = cagr(i.netProfit[0], last(i.netProfit), y);
  const latest = last(r);
  const prior = r[0];

  const cards = [
    {
      title: "Revenue growth",
      value: fmt.pct(revCagr),
      delta: yoy(i.revenue),
      deltaKind: "pct",
      series: i.revenue,
      investor: `Sales rose from ${fmt.amt(i.revenue[0])} to ${fmt.amt(last(i.revenue))} over ${y} years — about ${fmt.pct(revCagr)} a year.`,
      analyst: `Revenue CAGR ${fmt.span(periods)}: ${fmt.pct(revCagr, 1)}. Latest YoY ${fmt.pct(yoy(i.revenue), 1)}.`
    },
    {
      title: "Profit growth",
      value: fmt.pct(patCagr),
      delta: yoy(i.netProfit),
      deltaKind: "pct",
      series: i.netProfit,
      investor: `Net profit moved from ${fmt.amt(i.netProfit[0])} to ${fmt.amt(last(i.netProfit))}. That is slower than sales, so the extra revenue is not falling to the bottom line at the same pace.`,
      analyst: `PAT CAGR ${fmt.pct(patCagr, 1)} vs revenue CAGR ${fmt.pct(revCagr, 1)}. Spread ${fmt.pctPts((patCagr || 0) - (revCagr || 0))}.`
    },
    {
      title: "Margins",
      value: fmt.share(latest.netMargin),
      delta: latest.netMargin - prior.netMargin,
      deltaKind: "pp",
      series: r.map((x) => x.netMargin * 100),
      isSpread: true,
      investor: `Out of every ${fmt.sym()}100 of sales, about ${fmt.rupees(latest.netMargin == null ? null : latest.netMargin * 100)} is left as profit, versus ${fmt.rupees(prior.netMargin == null ? null : prior.netMargin * 100)} at the start of the period.`,
      analyst: `Gross ${fmt.pct(latest.grossMargin, 1)} · EBIT ${fmt.pct(latest.opMargin, 1)} · PAT ${fmt.pct(latest.netMargin, 1)}. EBIT margin ${fmt.pct(prior.opMargin, 1)} → ${fmt.pct(latest.opMargin, 1)}.`
    },
    {
      title: "Liquidity",
      value: fmt.x(latest.currentRatio),
      delta: latest.currentRatio - prior.currentRatio,
      deltaKind: "x",
      series: r.map((x) => x.currentRatio),
      isSpread: true,
      investor: `The company now has ${fmt.rupees(latest.currentRatio)} of current assets for every ${fmt.sym()}1 of short-term obligations, compared with ${fmt.rupees(prior.currentRatio)} previously.`,
      analyst: `Current ${fmt.x(latest.currentRatio)} / quick ${fmt.x(latest.quickRatio)}. Δ current ratio ${latest.currentRatio != null && prior.currentRatio != null ? (latest.currentRatio - prior.currentRatio).toFixed(2) + "x" : "—"}.`
    },
    {
      title: "Debt",
      value: fmt.x(latest.de),
      delta: latest.de - prior.de,
      invertDelta: true,
      deltaKind: "x",
      series: b.totalDebt,
      investor: `Borrowed money is ${fmt.x(latest.de)} the size of shareholders’ equity (it was ${fmt.x(prior.de)}). Interest cost is ${fmt.amt(last(i.interest))} a year.`,
      analyst: `D/E ${fmt.x(prior.de)} → ${fmt.x(latest.de)}. Gross debt ${fmt.amt(b.totalDebt[0])} → ${fmt.amt(last(b.totalDebt))}. Interest cover ${fmt.x(latest.interestCover)}.`
    },
    {
      title: "Cash flow",
      value: fmt.amt(last(c.operating)),
      delta: yoy(c.operating),
      deltaKind: "pct",
      series: c.operating,
      investor: `The business generated ${fmt.amt(last(c.operating))} of operating cash this year, versus ${fmt.amt(c.operating[0])} at the start of the window.`,
      analyst: `OCF ${fmt.amt(last(c.operating))} · FCF ${fmt.amt(latest.fcf)} · OCF margin ${fmt.pct(latest.ocfMargin, 1)}.`
    },
    {
      title: "ROE / ROA",
      value: fmt.share(latest.roe),
      delta: latest.roe - prior.roe,
      deltaKind: "pp",
      series: r.map((x) => x.roe * 100),
      isSpread: true,
      investor: `Shareholders’ capital earned about ${fmt.pct(latest.roe)} this year (ROE). Using all assets, the company earned ${fmt.pct(latest.roa)} (ROA).`,
      analyst: `ROE ${fmt.pct(latest.roe, 1)} · ROA ${fmt.pct(latest.roa, 1)}. DuPont-ish: margin ${fmt.pct(latest.netMargin, 1)} × asset turn ${last(b.totalAssets) ? (last(i.revenue) / last(b.totalAssets)).toFixed(2) : "—"} × leverage ${last(b.equity) ? (last(b.totalAssets) / last(b.equity)).toFixed(2) : "—"}.`
    },
    {
      title: "Working capital",
      value: fmt.amt(latest.wc),
      delta: (latest.wc - prior.wc) / Math.max(Math.abs(prior.wc), 1),
      deltaKind: "pct",
      series: r.map((x) => x.wc),
      investor: `After paying near-term bills with near-term assets, ${fmt.amt(latest.wc)} is left as working capital, versus ${fmt.amt(prior.wc)} earlier.`,
      analyst: `WC ${fmt.amt(prior.wc)} → ${fmt.amt(latest.wc)}. Receivables ${fmt.amt(last(b.receivables))} · inventory ${fmt.amt(last(b.inventory))} · current liabilities ${fmt.amt(last(b.currentLiabilities))}.`
    }
  ];

  return cards.map((card) => ({
    ...card,
    note: mode === "analyst" ? card.analyst : card.investor
  }));
}

function trendNarratives(company, r, mode) {
  const { income: i, cashflow: c, periods } = company;
  const y = yearsSpan(periods);
  const revCagr = cagr(i.revenue[0], last(i.revenue), y);
  const patCagr = cagr(i.netProfit[0], last(i.netProfit), y);
  const items = [
    {
      title: "Sales versus profit",
      investor: `Revenue increased ${fmt.pct(revCagr)} a year over ${y} years, while net profit increased only ${fmt.pct(patCagr)}. That gap is the story: the company got bigger faster than it got more profitable.`,
      analyst: `Revenue CAGR ${fmt.pct(revCagr, 1)} vs PAT CAGR ${fmt.pct(patCagr, 1)}. EBIT margin ${fmt.pct(r[0].opMargin, 1)} → ${fmt.pct(last(r).opMargin, 1)}, so operating leverage has been ${last(r).opMargin < r[0].opMargin ? "negative" : "positive"}.`
    },
    {
      title: "Earnings versus cash",
      investor: last(c.operating) < c.operating[0]
        ? `Profit is still positive, but cash from the business has moved the other way — ${fmt.amt(c.operating[0])} down to ${fmt.amt(last(c.operating))}. Treat the profit number as a claim; treat cash as the receipt.`
        : `Cash from operations tracked profits more closely, finishing at ${fmt.amt(last(c.operating))} against net profit of ${fmt.amt(last(i.netProfit))}. That is a healthier pairing.`,
      analyst: `OCF path: ${c.operating.map((v, idx) => periods[idx] + " " + fmt.amt(v)).join(", ")}. OCF/PAT ${last(i.netProfit) ? (last(c.operating) / last(i.netProfit)).toFixed(2) : "—"}.`
    },
    {
      title: "Balance-sheet strain",
      investor: last(r).de > r[0].de
        ? `Leverage rose as the company funded growth. Debt is now ${fmt.x(last(r).de)} equity, and the interest bill is heavier. Growth that needs a larger loan book deserves a harder look at returns on that extra capital.`
        : `The balance sheet got lighter: debt/equity moved from ${fmt.x(r[0].de)} to ${fmt.x(last(r).de)}. That usually means more room to absorb a bad year.`,
      analyst: `D/E ${fmt.x(r[0].de)} → ${fmt.x(last(r).de)}; interest cover ${fmt.x(r[0].interestCover)} → ${fmt.x(last(r).interestCover)}; FCF ${fmt.amt(last(r).fcf)}.`
    }
  ];
  return items.map((x) => ({ title: x.title, body: mode === "analyst" ? x.analyst : x.investor }));
}

function peerRows(company, r, industry) {
  const y = yearsSpan(company.periods);
  const revCagr = cagr(company.income.revenue[0], last(company.income.revenue), y);
  const latest = last(r);
  const rows = [
    { metric: "Revenue growth", co: revCagr, ind: industry.revenueGrowth, format: "pct", higherBetter: true },
    { metric: "Net margin", co: latest.netMargin, ind: industry.netMargin, format: "pct", higherBetter: true },
    { metric: "Operating margin", co: latest.opMargin, ind: industry.opMargin, format: "pct", higherBetter: true },
    { metric: "Debt / equity", co: latest.de, ind: industry.de, format: "x", higherBetter: false },
    { metric: "ROE", co: latest.roe, ind: industry.roe, format: "pct", higherBetter: true },
    { metric: "ROA", co: latest.roa, ind: industry.roa, format: "pct", higherBetter: true },
    { metric: "Current ratio", co: latest.currentRatio, ind: industry.currentRatio, format: "x", higherBetter: true },
    { metric: "OCF margin", co: latest.ocfMargin, ind: industry.ocfMargin, format: "pct", higherBetter: true }
  ];
  return rows.map((row) => {
    const gap = row.co - row.ind;
    const better = row.higherBetter ? gap > 0.002 : gap < -0.002;
    const worse = row.higherBetter ? gap < -0.002 : gap > 0.002;
    return { ...row, gap, better, worse };
  });
}

function peerNotes(company, rows, industry, mode) {
  const pick = (metric) => rows.find((r) => r.metric === metric);
  const notes = [];
  const rev = pick("Revenue growth");
  const margin = pick("Net margin");
  const de = pick("Debt / equity");
  const roe = pick("ROE");

  if (rev.better && margin.worse) {
    notes.push({
      title: "Growing faster, earning less on each rupee",
      investor: `${company.name.split(" ")[0]} is expanding sales quicker than the typical ${industry.label} name, but it keeps less profit from each rupee of sales (${fmt.pct(margin.co)} vs ${fmt.pct(margin.ind)} for the industry). Volume is not the same as quality.`,
      analyst: `Revenue CAGR beats the industry by ${fmt.pctPts(rev.gap)} while net margin trails by ${fmt.pctPts(Math.abs(margin.gap))}. Mix, cost inflation, or competitive pricing may be the wedge.`
    });
  } else if (rev.worse) {
    notes.push({
      title: "Growth sits behind the peer set",
      investor: `Sales are compounding more slowly than the industry average (${fmt.pct(rev.co)} vs ${fmt.pct(rev.ind)}). That can be fine if profits and cash are healthier — check whether this is discipline or lost share.`,
      analyst: `Top-line CAGR ${fmt.pct(rev.co, 1)} vs industry ${fmt.pct(rev.ind, 1)}.`
    });
  } else {
    notes.push({
      title: "Growth versus the field",
      investor: `Revenue growth is in line with, or ahead of, other companies in ${industry.label}. The more useful question is whether that growth is funded by cash or by credit.`,
      analyst: `Revenue CAGR ${fmt.pct(rev.co, 1)} vs industry ${fmt.pct(rev.ind, 1)}.`
    });
  }

  if (de.worse) {
    notes.push({
      title: "A heavier debt load than peers",
      investor: `This company owes more, relative to its own capital, than the industry typical (${fmt.x(de.co)} vs ${fmt.x(de.ind)}). Extra debt can fund growth — it also makes a dull year more painful.`,
      analyst: `D/E ${fmt.x(de.co)} against industry ${fmt.x(de.ind)}. Pair with ROE ${fmt.pct(roe.co)} vs ${fmt.pct(roe.ind)} to see whether leverage is earning its keep.`
    });
  } else {
    notes.push({
      title: "Returns and leverage versus peers",
      investor: `ROE is ${fmt.pct(roe.co)} against an industry ${fmt.pct(roe.ind)}. Debt is ${de.better ? "lighter" : "similar"} compared with peers, so the return figure is less likely to be a leverage trick.`,
      analyst: `ROE ${fmt.pct(roe.co, 1)} vs ${fmt.pct(roe.ind, 1)}; D/E ${fmt.x(de.co)} vs ${fmt.x(de.ind)}.`
    });
  }
  return notes.map((n) => ({ title: n.title, body: mode === "analyst" ? n.analyst : n.investor }));
}

function briefing(company, score, r, flags, mode) {
  const y = yearsSpan(company.periods);
  const revCagr = cagr(company.income.revenue[0], last(company.income.revenue), y);
  const patCagr = cagr(company.income.netProfit[0], last(company.income.netProfit), y);
  const high = flags.filter((f) => f.severity === "high").length;
  const headlineInvestor = score.tone === "Strong"
    ? "A sturdier business: growth, cash, and the balance sheet are mostly pointing the same way."
    : score.tone === "Fair"
      ? "The company is getting larger. The quality of that growth is the open question."
      : "The statements show strain: growth is not clearly paying its way in cash or profit.";
  const label = company.ticker && company.ticker !== "N/A" ? company.ticker : company.name;
  const headlineAnalyst = `${label} health ${score.total}/100 (${score.tone}). Revenue CAGR ${fmt.pct(revCagr, 1)}, PAT CAGR ${fmt.pct(patCagr, 1)}, ${high} high-severity screen${high === 1 ? "" : "s"}.`;

  const bodyInvestor = `Over the last ${y} years, sales grew about ${fmt.pct(revCagr)} a year, to ${fmt.amt(last(company.income.revenue))}. Net profit grew closer to ${fmt.pct(patCagr)} a year. Liquidity is now ${fmt.x(last(r).currentRatio)} current assets per rupee of short-term dues, versus ${fmt.x(r[0].currentRatio)} at the start. ${high ? high + " alert" + (high === 1 ? "" : "s") + " deserve a closer look before you treat the growth as unqualified good news." : "Nothing in the usual mismatch checks stood out as a high alert."}`;
  const bodyAnalyst = `Latest PAT margin ${fmt.share(last(r).netMargin, 1)}, OCF margin ${fmt.share(last(r).ocfMargin, 1)}, D/E ${fmt.x(last(r).de)}, ROE ${fmt.share(last(r).roe, 1)}. Working capital ${fmt.amt(last(r).wc)}. Score drivers: ${score.parts.map((p) => p.key + " " + p.score).join(" · ")}.`;

  return {
    headline: mode === "analyst" ? headlineAnalyst : headlineInvestor,
    body: mode === "analyst" ? bodyAnalyst : bodyInvestor
  };
}

function statementTables(company, r) {
  const { periods, income: i, balance: b, cashflow: c } = company;
  const yoyCell = (arr, t) => {
    if (t === 0 || !arr[t - 1]) return "—";
    return fmt.pct((arr[t] - arr[t - 1]) / Math.abs(arr[t - 1]), 1);
  };
  const pack = (rows) => ({ periods, rows });
  return {
    income: pack([
      { label: "Revenue", values: i.revenue, common: i.revenue.map((v, t) => v / i.revenue[t]) },
      { label: "COGS", values: i.cogs, common: i.cogs.map((v, t) => v / i.revenue[t]) },
      { label: "Gross profit", values: i.revenue.map((v, t) => v - i.cogs[t]), common: i.revenue.map((v, t) => (v - i.cogs[t]) / v) },
      { label: "Operating profit", values: i.operatingProfit, common: i.operatingProfit.map((v, t) => v / i.revenue[t]) },
      { label: "Interest", values: i.interest, common: i.interest.map((v, t) => v / i.revenue[t]) },
      { label: "Net profit", values: i.netProfit, common: i.netProfit.map((v, t) => v / i.revenue[t]) }
    ].map((row) => ({ ...row, yoy: row.values.map((_, t) => yoyCell(row.values, t)) }))),
    balance: pack([
      { label: "Cash", values: b.cash },
      { label: "Receivables", values: b.receivables },
      { label: "Inventory", values: b.inventory },
      { label: "Current assets", values: b.currentAssets },
      { label: "Total assets", values: b.totalAssets },
      { label: "Current liabilities", values: b.currentLiabilities },
      { label: "Total debt", values: b.totalDebt },
      { label: "Equity", values: b.equity }
    ].map((row) => ({
      ...row,
      common: row.values.map((v, t) => v / b.totalAssets[t]),
      yoy: row.values.map((_, t) => yoyCell(row.values, t))
    }))),
    cash: pack([
      { label: "Operating cash flow", values: c.operating },
      { label: "Investing cash flow", values: c.investing },
      { label: "Financing cash flow", values: c.financing },
      { label: "Capital expenditure", values: c.capex },
      { label: "Free cash flow", values: r.map((x) => x.fcf) }
    ].map((row) => ({
      ...row,
      common: row.values.map((v, t) => i.revenue[t] ? v / i.revenue[t] : null),
      yoy: row.values.map((_, t) => yoyCell(row.values, t))
    }))),
    ratios: pack([
      { label: "Gross margin", values: r.map((x) => x.grossMargin), pct: true },
      { label: "EBIT margin", values: r.map((x) => x.opMargin), pct: true },
      { label: "Net margin", values: r.map((x) => x.netMargin), pct: true },
      { label: "Current ratio", values: r.map((x) => x.currentRatio), x: true },
      { label: "Quick ratio", values: r.map((x) => x.quickRatio), x: true },
      { label: "Debt / equity", values: r.map((x) => x.de), x: true },
      { label: "Interest cover", values: r.map((x) => x.interestCover), x: true },
      { label: "ROE", values: r.map((x) => x.roe), pct: true },
      { label: "ROA", values: r.map((x) => x.roa), pct: true }
    ].map((row) => ({ ...row, yoy: row.values.map(() => "—"), common: row.values.map(() => null) })))
  };
}

function analyze(company, mode) {
  fmt.setUnits(company.currency, company.unit);
  const industry = INDUSTRIES[company.industry] || INDUSTRIES.General;
  const r = ratiosFor(company);
  const flags = detectFlags(company, r);
  const score = scoreCompany(company, r, industry);
  const peers = peerRows(company, r, industry);
  return {
    company,
    industry,
    ratios: r,
    flags,
    score,
    health: healthCards(company, r, mode),
    trends: trendNarratives(company, r, mode),
    peers,
    peerNotes: peerNotes(company, peers, industry, mode),
    briefing: briefing(company, score, r, flags, mode),
    statements: statementTables(company, r)
  };
}

function parseCsv(text) {
  const lines = text.trim().split(/\r?\n/).filter(Boolean);
  if (lines.length < 2) throw new Error("CSV needs a header plus at least one data row.");
  const split = (line) => {
    const out = [];
    let cur = "", q = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') q = !q;
      else if (ch === "," && !q) { out.push(cur.trim()); cur = ""; }
      else cur += ch;
    }
    out.push(cur.trim());
    return out;
  };
  const headers = split(lines[0]).map((h) => h.replace(/^\uFEFF/, "").toLowerCase());
  const idx = (name) => headers.indexOf(name);
  const required = ["period", "revenue"];
  for (const r of required) {
    if (idx(r) < 0) throw new Error("CSV must include at least Period and Revenue columns. Use the template.");
  }
  const num = (row, name, fallback = 0) => {
    const i = idx(name);
    if (i < 0 || row[i] === "" || row[i] == null) return fallback;
    const raw = String(row[i]).trim();
    const negative = /^\(.*\)$/.test(raw);
    const v = Number(raw.replace(/[()]/g, "").replace(/[₹$€£¥,\s]/g, ""));
    if (!isFinite(v)) return fallback;
    return negative ? -v : v;
  };
  const str = (row, name, fallback) => {
    const i = idx(name);
    return i >= 0 && row[i] ? row[i] : fallback;
  };
  const rows = lines.slice(1).map(split);
  const first = rows[0];
  const company = {
    name: str(first, "company", "Uploaded company"),
    ticker: str(first, "ticker", "N/A"),
    industry: str(first, "industry", "General"),
    currency: str(first, "currency", "INR").toUpperCase(),
    unit: str(first, "unit", "crore").toLowerCase(),
    periods: [],
    source: "Uploaded CSV",
    income: { revenue: [], cogs: [], operatingProfit: [], netProfit: [], interest: [] },
    balance: { cash: [], receivables: [], inventory: [], currentAssets: [], totalAssets: [], currentLiabilities: [], totalDebt: [], equity: [] },
    cashflow: { operating: [], investing: [], financing: [], capex: [] }
  };
  rows.forEach((row) => {
    company.periods.push(str(row, "period", "Period"));
    const rev = num(row, "revenue");
    const cogs = num(row, "cogs", rev * 0.65);
    const op = num(row, "operatingprofit", num(row, "operating_profit", rev * 0.12));
    const pat = num(row, "netprofit", num(row, "net_profit", rev * 0.08));
    company.income.revenue.push(rev);
    company.income.cogs.push(cogs);
    company.income.operatingProfit.push(op);
    company.income.netProfit.push(pat);
    company.income.interest.push(num(row, "interest", op * 0.15));
    company.balance.cash.push(num(row, "cash", rev * 0.08));
    company.balance.receivables.push(num(row, "receivables", rev * 0.15));
    company.balance.inventory.push(num(row, "inventory", cogs * 0.2));
    const ca = num(row, "currentassets", num(row, "current_assets", 0));
    company.balance.currentAssets.push(ca || (company.balance.cash.at(-1) + company.balance.receivables.at(-1) + company.balance.inventory.at(-1)));
    company.balance.totalAssets.push(num(row, "totalassets", num(row, "total_assets", company.balance.currentAssets.at(-1) * 2)));
    company.balance.currentLiabilities.push(num(row, "currentliabilities", num(row, "current_liabilities", company.balance.currentAssets.at(-1) * 0.6)));
    company.balance.totalDebt.push(num(row, "totaldebt", num(row, "total_debt", rev * 0.3)));
    company.balance.equity.push(num(row, "equity", company.balance.totalAssets.at(-1) * 0.5));
    const ocf = num(row, "operatingcf", num(row, "operating_cf", pat * 0.9));
    company.cashflow.operating.push(ocf);
    company.cashflow.investing.push(num(row, "investingcf", num(row, "investing_cf", -rev * 0.08)));
    company.cashflow.financing.push(num(row, "financingcf", num(row, "financing_cf", 0)));
    company.cashflow.capex.push(num(row, "capex", Math.abs(company.cashflow.investing.at(-1))));
  });
  if (!INDUSTRIES[company.industry]) company.industry = "General";
  return company;
}

function parseJsonFile(text) {
  const raw = JSON.parse(text);
  if (!raw.income || !raw.balance || !raw.cashflow || !raw.periods) {
    throw new Error("JSON must include periods, income, balance, and cashflow.");
  }
  raw.industry = INDUSTRIES[raw.industry] ? raw.industry : "General";
  raw.ticker = raw.ticker || "N/A";
  raw.currency = String(raw.currency || "INR").toUpperCase();
  raw.unit = String(raw.unit || "crore").toLowerCase();
  raw.source = raw.source || "Uploaded JSON";
  return raw;
}
