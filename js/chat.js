const FinLensChat = (() => {
  const els = {
    launch: document.getElementById("chat-launch"),
    panel: document.getElementById("chat-panel"),
    close: document.getElementById("chat-close"),
    log: document.getElementById("chat-log"),
    suggest: document.getElementById("chat-suggest"),
    form: document.getElementById("chat-form"),
    input: document.getElementById("chat-input")
  };

  let greeted = false;
  let lastTermKey = null;

  const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]));
  const report = () => (window.FinLens ? window.FinLens.getReport() : null);
  const shortName = (r) => r.company.name.replace(/ Ltd| Limited| Products/gi, "").trim();
  const plainName = (term) => term.replace(/\s*\(.*?\)/g, "").toLowerCase();

  function open() {
    els.panel.hidden = false;
    els.panel.classList.add("is-open");
    els.launch.classList.add("is-hidden");
    if (!greeted) greet();
    setTimeout(() => els.input.focus(), 60);
  }

  function close() {
    els.panel.classList.remove("is-open");
    els.panel.hidden = true;
    els.launch.classList.remove("is-hidden");
  }

  function scrollDown() {
    els.log.scrollTop = els.log.scrollHeight;
  }

  function pushUser(text) {
    els.log.insertAdjacentHTML("beforeend", `<div class="chat-msg is-user">${esc(text)}</div>`);
    scrollDown();
  }

  function pushBot(html, opts = {}) {
    const node = document.createElement("div");
    node.className = "chat-msg is-bot";
    node.innerHTML = html;
    els.log.appendChild(node);
    if (opts.chips && opts.chips.length) setChips(opts.chips);
    scrollDown();
  }

  function thinking() {
    const node = document.createElement("div");
    node.className = "chat-msg is-bot is-thinking";
    node.innerHTML = `<span class="chat-dots"><i></i><i></i><i></i></span>`;
    els.log.appendChild(node);
    scrollDown();
    return node;
  }

  function reply(html, chips) {
    const dots = thinking();
    setTimeout(() => {
      dots.remove();
      pushBot(html, { chips });
    }, 320);
  }

  function setChips(chips) {
    els.suggest.innerHTML = chips.map((c) =>
      `<button type="button" class="chat-chip" data-ask="${esc(c.ask || c)}">${esc(c.label || c)}</button>`
    ).join("");
  }

  const DEFAULT_CHIPS = [
    { label: "Should I invest?", ask: "Should I invest in this company?" },
    { label: "Long or short term?", ask: "Should I buy this stock for long term or short term?" },
    { label: "Compare to last year", ask: "Compare this year to last year" },
    { label: "What does the future look like?", ask: "What do these statements suggest for the future?" }
  ];

  function greet() {
    greeted = true;
    const r = report();
    if (r) {
      pushBot(`<p class="chat-lead">I've read the statements for ${esc(shortName(r))} — ${esc(r.company.periods[0])} to ${esc(last(r.company.periods))}.</p>
        <p>Ask investment questions in plain English — should you invest, long vs short term, this year vs last year, or what the path ahead looks like. I'll decide from this company's numbers.</p>
        <p class="chat-hint">Tip: select any text in the report and an <b>Explain</b> button appears.</p>`);
      setChips(DEFAULT_CHIPS);
    } else {
      pushBot(`<p class="chat-lead">I'm FinLens. I explain financial statements in plain English.</p>
        <p>Upload a company's PDF, CSV or JSON first and I can answer from its actual numbers. Even now, I can teach you any concept — try “what is shareholders' equity”.</p>`);
      setChips([
        { label: "How do I upload?", ask: "how do I upload" },
        { label: "What is shareholders' equity?", ask: "what is shareholders equity" },
        { label: "What is operating cash flow?", ask: "what is operating cash flow" }
      ]);
    }
  }

  function factRow(label, body) {
    return `<p class="chat-fact"><b>${label}</b> ${body}</p>`;
  }

  function termAnswer(key, opts = {}) {
    const entry = GLOSSARY[key];
    if (!entry) return null;
    lastTermKey = key;
    const r = report();
    let html = `<p class="chat-term">${esc(entry.term)}<span class="chat-where">${esc(entry.where)}</span></p>`;
    if (opts.lead) html += `<p class="chat-hint">${esc(opts.lead)}</p>`;
    html += `<p class="chat-lead">${esc(fmt.localize(entry.plain))}</p>`;
    if (r && entry.value) {
      try {
        html += `<p class="chat-num"><b>In ${esc(shortName(r))}:</b> ${entry.value(r)}</p>`;
      } catch (err) {
        /* a company may lack the lines this term needs */
      }
    }
    html += factRow("Formula", esc(fmt.localize(entry.formula)));
    html += factRow("Think of it like", esc(fmt.localize(entry.analogy)));
    html += factRow("Watch out for", esc(fmt.localize(entry.watch)));
    if (entry.exam) html += factRow("Exam note", esc(fmt.localize(entry.exam)));
    return html;
  }

  function termChips(key) {
    const entry = GLOSSARY[key];
    const where = (entry.where || "").toLowerCase();
    const guide = where.includes("balance")
      ? { label: "Read the balance sheet with me", ask: "How do I read the balance sheet?" }
      : where.includes("cash flow")
        ? { label: "Read the cash flow with me", ask: "How do I read the cash flow statement?" }
        : { label: "Read the income statement with me", ask: "How do I read the income statement?" };
    const related = {
      equity: [{ label: "How is ROE linked to it?", ask: "explain return on equity" }, { label: "And total debt?", ask: "explain total debt" }],
      ocf: [{ label: "Why differ from profit?", ask: "why is profit different from cash" }, { label: "What is free cash flow?", ask: "explain free cash flow" }],
      "net-profit": [{ label: "Did cash follow profit?", ask: "how is the cash flow" }],
      receivables: [{ label: "Is that a problem here?", ask: "what should worry me" }],
      "debt-equity": [{ label: "Can it afford the debt?", ask: "explain interest coverage" }],
      roe: [{ label: "What is equity again?", ask: "explain shareholders equity" }]
    }[key] || [{ label: "Show the alerts", ask: "what should worry me" }];
    return [guide, ...related, { label: "Something else", ask: "help" }];
  }

  function walkthrough(which) {
    const r = report();
    if (!r) {
      return {
        html: `<p class="chat-lead">Upload a company's statements first and I'll walk you through them line by line, with its real numbers.</p>`,
        chips: [{ label: "How do I upload?", ask: "how do I upload" }]
      };
    }
    const guide = guidedReading(r)[which];
    const steps = guide.steps.map((s, idx) => {
      const cta = s.term && GLOSSARY[s.term]
        ? `<button type="button" class="term-cta" data-term="${s.term}">Explain ${plainName(GLOSSARY[s.term].term)}</button>`
        : "";
      return `<li><b>${idx + 1}. ${esc(s.step)}</b><br>${s.body}${cta}</li>`;
    }).join("");
    return {
      html: `<p class="chat-term">${esc(guide.title)}</p>
        <p class="chat-lead">${esc(guide.intro)}</p>
        <ol class="chat-steps">${steps}</ol>
        <p class="chat-hint">Stuck on any step? Tap its Explain button, or select the words in the report itself.</p>`,
      chips: [
        { label: "Show me every term", ask: "glossary" },
        { label: "What should worry me?", ask: "what should worry me" },
        { label: "Read another statement", ask: "how do I read the cash flow statement" }
      ]
    };
  }

  function deltaLine(label, a, b, invert) {
    if (a == null || b == null || !isFinite(a) || !isFinite(b)) return null;
    const d = b - a;
    const better = invert ? d < 0 : d > 0;
    const worse = invert ? d > 0 : d < 0;
    const word = better ? "improved" : worse ? "worsened" : "flat";
    return { label, a, b, d, word, better, worse };
  }

  function yoyMoves(r) {
    const c = r.company;
    const i0 = Math.max(0, c.periods.length - 2);
    const i1 = c.periods.length - 1;
    const r0 = r.ratios[i0];
    const r1 = r.ratios[i1];
    const moves = [
      deltaLine("Revenue", c.income.revenue[i0], c.income.revenue[i1]),
      deltaLine("Net profit", c.income.netProfit[i0], c.income.netProfit[i1]),
      deltaLine("Operating cash flow", c.cashflow.operating[i0], c.cashflow.operating[i1]),
      deltaLine("Total debt", c.balance.totalDebt[i0], c.balance.totalDebt[i1], true),
      deltaLine("Equity", c.balance.equity[i0], c.balance.equity[i1]),
      deltaLine("Current ratio", r0.currentRatio, r1.currentRatio),
      deltaLine("Debt / equity", r0.de, r1.de, true),
      deltaLine("Net margin", r0.netMargin, r1.netMargin)
    ].filter(Boolean);
    return {
      from: c.periods[i0],
      to: c.periods[i1],
      moves,
      better: moves.filter((m) => m.better),
      worse: moves.filter((m) => m.worse)
    };
  }

  function outlookFrom(r) {
    const v = viewOf(r);
    const y = yearsSpan(r.company.periods);
    const rev = cagr(r.company.income.revenue[0], last(r.company.income.revenue), y);
    const pat = cagr(r.company.income.netProfit[0], last(r.company.income.netProfit), y);
    const ocf = last(r.company.cashflow.operating);
    const lastPat = last(r.company.income.netProfit);
    const signals = [];
    if (rev > 0.08 && pat > 0.05 && ocf > 0) signals.push({ kind: "up", text: `Sales have been compounding about ${fmt.pct(rev, 1)} a year and cash from operations is positive — the momentum, if it continues, is constructive.` });
    if (pat < 0 || ocf < 0) signals.push({ kind: "down", text: `The latest year still shows ${lastPat < 0 ? "a loss" : "profit"} with ${ocf < 0 ? "cash leaving the business" : "cash coming in"} — that is not a base you extrapolate into a recovery without more evidence.` });
    if (v.eq < 0) signals.push({ kind: "down", text: `Negative equity (${fmt.amt(v.eq)}) means the next few years need recapitalisation or a sharp turnaround before owners have a residual claim again.` });
    if (v.rt.currentRatio < 1.2) signals.push({ kind: "down", text: `Liquidity is tight (${fmt.x(v.rt.currentRatio)}). Near-term pressure can dominate any long-term story.` });
    if (pat > rev + 0.03 && ocf >= lastPat * 0.7) signals.push({ kind: "up", text: `Profit has been growing faster than sales, with cash roughly tracking earnings — a better quality path if it holds.` });
    if (rev > 0 && pat < rev - 0.05) signals.push({ kind: "mixed", text: `Sales grew faster than profit. If that gap keeps widening, the future is bigger but thinner.` });
    if (!signals.length) {
      signals.push({
        kind: v.call === "constructive" ? "up" : v.call === "cautious" ? "down" : "mixed",
        text: v.call === "constructive"
          ? "The accounts do not show a broken trajectory — the base case is continuity, not a cliff."
          : v.call === "cautious"
            ? "The accounts argue for stress first, growth second. Any optimistic future needs a clear fix for the weak lines."
            : "The path is mixed. Future years could go either way depending on whether cash and margins catch sales."
      });
    }
    let horizon = "wait";
    if (v.call === "constructive" && ocf > 0 && lastPat > 0) horizon = "patient";
    else if (v.call === "cautious" || v.eq < 0 || ocf < 0) horizon = "defensive";
    else horizon = "watch";
    return { signals, horizon, rev, pat, v };
  }

  function investAnswer(r) {
    const high = r.flags.filter((f) => f.severity === "high");
    const watch = r.flags.filter((f) => f.severity === "watch");
    const rt = last(r.ratios);
    const c = r.company;
    const estimated = (c.estimatedFields || []).length;
    const name = esc(shortName(r));
    const v = viewOf(r);
    const yoy = yoyMoves(r);
    let decision;
    let lead;
    if (v.call === "cautious") {
      decision = "Lean no — not until the books look less stretched";
      lead = `From these statements I would <b>not</b> treat ${name} as a comfortable buy. Health <b>${r.score.total}/100 (${esc(r.score.tone)})</b>. The accounts show strain that a share price alone cannot erase.`;
    } else if (v.call === "constructive" && !high.length) {
      decision = "Statements do not block a buy — valuation still decides";
      lead = `From these statements ${name} does <b>not</b> look distressed — health <b>${r.score.total}/100 (${esc(r.score.tone)})</b>. That is permission to study the stock, not a yes to buy. Price and future cash still decide.`;
    } else {
      decision = "No clean yes — wait for clearer proof in the accounts";
      lead = `It's a mixed file for ${name}: health <b>${r.score.total}/100 (${esc(r.score.tone)})</b>. I would not force a buy or a sell from the statements alone.`;
    }
    const facts = `Sales ${fmt.amt(c.income.revenue[0])} → ${fmt.amt(last(c.income.revenue))} · Net profit ${fmt.amt(c.income.netProfit[0])} → ${fmt.amt(last(c.income.netProfit))} · Current ratio ${fmt.x(rt.currentRatio)} · Debt/equity ${fmt.x(rt.de)} · Operating cash ${fmt.amt(last(c.cashflow.operating))} vs profit ${fmt.amt(last(c.income.netProfit))}`;
    const look = high.length
      ? `<p class="chat-fact"><b>Look at first</b> ${high.map((f) => esc(f.title)).join("; ")}.</p>`
      : watch.length
        ? `<p class="chat-fact"><b>Watch items</b> ${watch.map((f) => esc(f.title)).join("; ")}.</p>`
        : "";
    const est = estimated
      ? `<p class="chat-hint">${estimated} statement line${estimated === 1 ? "" : "s"} had to be estimated from this PDF, so treat the balance-sheet half of this view with extra care.</p>`
      : "";
    const yoyBit = yoy.worse.length
      ? `<p class="chat-fact"><b>${esc(yoy.from)} → ${esc(yoy.to)}</b> Soft spots: ${yoy.worse.slice(0, 3).map((m) => esc(m.label)).join(", ")}.</p>`
      : `<p class="chat-fact"><b>${esc(yoy.from)} → ${esc(yoy.to)}</b> The year-on-year moves do not show an obvious collapse.</p>`;
    return {
      html: `<p class="chat-term">Should you invest?<span class="chat-where">Not advice · statements only</span></p>
        <p class="chat-call is-${v.call}">My call · ${esc(decision)}</p>
        <p class="chat-lead">${lead}</p>
        <p>${esc(r.briefing.body)}</p>
        <p class="chat-fact"><b>Latest snapshot</b> ${facts}</p>
        ${yoyBit}
        ${look}
        ${est}
        <p>I can't see the share price, P/E, or news after the balance-sheet date. Those decide whether a decent (or stretched) business is a decent buy. Use this as a reading of the accounts, then make your own call.</p>`,
      chips: [
        { label: "Long or short term?", ask: "Should I buy this stock for long term or short term?" },
        { label: "Compare to last year", ask: "Compare this year to last year" },
        { label: "What does the future look like?", ask: "What do these statements suggest for the future?" }
      ]
    };
  }

  function compareYearsAnswer(r) {
    const yoy = yoyMoves(r);
    const c = r.company;
    const i0 = Math.max(0, c.periods.length - 2);
    const i1 = c.periods.length - 1;
    const rows = [
      ["Revenue", c.income.revenue[i0], c.income.revenue[i1]],
      ["Net profit", c.income.netProfit[i0], c.income.netProfit[i1]],
      ["Operating cash flow", c.cashflow.operating[i0], c.cashflow.operating[i1]],
      ["Cash on hand", c.balance.cash[i0], c.balance.cash[i1]],
      ["Total debt", c.balance.totalDebt[i0], c.balance.totalDebt[i1]],
      ["Equity", c.balance.equity[i0], c.balance.equity[i1]],
      ["Current ratio", r.ratios[i0].currentRatio, r.ratios[i1].currentRatio, "x"],
      ["Debt / equity", r.ratios[i0].de, r.ratios[i1].de, "x"],
      ["Net margin", r.ratios[i0].netMargin, r.ratios[i1].netMargin, "pct"]
    ].map(([label, a, b, kind]) => {
      const show = (v) => kind === "x" ? fmt.x(v) : kind === "pct" ? fmt.share(v) : fmt.amt(v);
      const d = b - a;
      const arrow = d > 0 ? "↑" : d < 0 ? "↓" : "→";
      return `<li><b>${esc(label)}</b> ${show(a)} → <b>${show(b)}</b> <span class="chat-sev ${d === 0 ? "sev-watch" : (label === "Total debt" || label === "Debt / equity" ? (d < 0 ? "sev-ok" : "sev-high") : (d > 0 ? "sev-ok" : "sev-high"))}">${arrow}</span></li>`;
    }).join("");
    const lead = yoy.worse.length > yoy.better.length
      ? `Latest year (${esc(yoy.to)}) looks <b>weaker</b> than ${esc(yoy.from)} on more lines than it improved.`
      : yoy.better.length > yoy.worse.length
        ? `Latest year (${esc(yoy.to)}) looks <b>stronger</b> than ${esc(yoy.from)} on more lines than it slipped.`
        : `Latest year (${esc(yoy.to)}) versus ${esc(yoy.from)} is a mixed bag — some lines up, some down.`;
    return {
      html: `<p class="chat-term">${esc(yoy.from)} vs ${esc(yoy.to)}<span class="chat-where">Year-on-year from the statements</span></p>
        ${stanceLead(r)}
        <p class="chat-lead">${lead}</p>
        <ul class="chat-list">${rows}</ul>
        <p>${yoy.better.length ? `<b>Improved:</b> ${yoy.better.map((m) => esc(m.label)).join(", ")}. ` : ""}${yoy.worse.length ? `<b>Softened:</b> ${yoy.worse.map((m) => esc(m.label)).join(", ")}.` : ""}</p>
        <p class="chat-hint">This is last year versus this year in the file — not a forecast, and not the share price.</p>`,
      chips: [
        { label: "Should I invest?", ask: "Should I invest in this company?" },
        { label: "What does the future look like?", ask: "What do these statements suggest for the future?" },
        { label: "What should worry me?", ask: "what should worry me" }
      ]
    };
  }

  function outlookAnswer(r) {
    const out = outlookFrom(r);
    const name = esc(shortName(r));
    const title = out.horizon === "patient"
      ? "Base case: continuity, if cash keeps confirming"
      : out.horizon === "defensive"
        ? "Base case: repair first, growth later"
        : "Base case: wait for the next clean year";
    return {
      html: `<p class="chat-term">What the statements suggest next<span class="chat-where">Trajectory · not a price target</span></p>
        <p class="chat-call is-${out.v.call}">Outlook · ${esc(title)}</p>
        <p class="chat-lead">I cannot predict the share price. I can read the direction the accounts have been travelling for ${name}.</p>
        ${factRow("Growth so far", `Revenue CAGR ${fmt.pct(out.rev, 1)} · profit CAGR ${fmt.pct(out.pat, 1)} over the window in this file.`)}
        <ul class="chat-list">${out.signals.map((s) => `<li><span class="chat-sev ${s.kind === "up" ? "sev-ok" : s.kind === "down" ? "sev-high" : "sev-watch"}">${s.kind === "up" ? "Support" : s.kind === "down" ? "Drag" : "Mixed"}</span> ${esc(s.text)}</li>`).join("")}</ul>
        <p>${out.horizon === "patient"
          ? "If the next statements keep showing positive cash and stable or rising margins, the operating story supports a longer hold. Still check valuation separately."
          : out.horizon === "defensive"
            ? "Until equity, cash, or liquidity improves in a later filing, treating this as a turnaround bet is more honest than treating it as compounding."
            : "The file does not yet give a clean compounding path. Wait for another period that confirms cash and margins before leaning on a long-term thesis."}</p>
        <p class="chat-hint">No forecast of next year's EPS or the stock price — only what these statements make more or less likely.</p>`,
      chips: [
        { label: "Long or short term?", ask: "Should I buy this stock for long term or short term?" },
        { label: "Compare to last year", ask: "Compare this year to last year" },
        { label: "Should I invest?", ask: "Should I invest in this company?" }
      ]
    };
  }

  function horizonAnswer(r) {
    const out = outlookFrom(r);
    const v = out.v;
    const name = esc(shortName(r));
    let pick;
    let why;
    if (out.horizon === "defensive" || v.call === "cautious") {
      pick = "Neither looks clean — avoid forcing a trade";
      why = `For ${name}, the statements show stress (${v.issues.slice(0, 2).map((i) => i.text).join(" ")}). Short-term trading needs a catalyst the accounts do not provide, and long-term compounding needs a healthier base. Sitting out, or waiting for a cleaner filing, is the honest read.`;
    } else if (out.horizon === "patient") {
      pick = "If you buy, bias long-term — not a flip";
      why = `The operating trajectory (sales CAGR ${fmt.pct(out.rev, 1)}, profit CAGR ${fmt.pct(out.pat, 1)}, latest OCF ${fmt.amt(last(r.company.cashflow.operating))}) is the kind of path that only pays if you hold through more than one reporting cycle. Short-term stock moves are mostly about price and news, which are not in this PDF.`;
    } else {
      pick = "Not a short-term story — and long-term needs proof";
      why = `The file is mixed. A short hold would be a bet on sentiment, not on these numbers. A long hold only makes sense if the next statements fix the soft spots (${(v.issues[0] && v.issues[0].text) || "cash, margins, or leverage"}).`;
    }
    return {
      html: `<p class="chat-term">Long term or short term?<span class="chat-where">Horizon from the accounts</span></p>
        <p class="chat-call is-${v.call}">My call · ${esc(pick)}</p>
        <p class="chat-lead">${why}</p>
        <ul class="chat-list">
          <li><b>Short term</b> — statements almost never tell you the next few weeks of the share price. Skip that question for this file.</li>
          <li><b>Long term</b> — only as strong as cash, equity and margins repeating. Here that case is <b>${out.horizon === "patient" ? "possible" : out.horizon === "defensive" ? "weak" : "incomplete"}</b>.</li>
        </ul>
        <p class="chat-hint">Not a brokerage recommendation. No view on entry price, stop-loss, or chart patterns.</p>`,
      chips: [
        { label: "Should I invest?", ask: "Should I invest in this company?" },
        { label: "What does the future look like?", ask: "What do these statements suggest for the future?" },
        { label: "Compare to last year", ask: "Compare this year to last year" }
      ]
    };
  }

  let thread = null;

  function isEvaluative(q) {
    return /\b(should|would you|good|bad|ok|okay|fine|worry|risk|invest|buy|sell|healthy|safe|wise|problem|too (high|low)|enough|bankrupt|survive|distressed|strong|weak)\b/.test(q);
  }

  function needsReport(id) {
    return !["help", "upload", "greeting", "thanks", "glossary"].includes(id);
  }

  function viewOf(r) {
    if (!r) return null;
    const rt = last(r.ratios);
    const c = r.company;
    const eq = last(c.balance.equity);
    const ocf = last(c.cashflow.operating);
    const pat = last(c.income.netProfit);
    const high = r.flags.filter((f) => f.severity === "high");
    const issues = [];
    const supports = [];
    if (eq < 0) issues.push({ id: "equity", weight: 4, text: `Shareholders' equity is negative (${fmt.amt(eq)}), so the book says lenders, not owners, are carrying the company.` });
    if (rt.currentRatio < 1) issues.push({ id: "liquidity", weight: 3, text: `Current ratio ${fmt.x(rt.currentRatio)} — short-term dues exceed short-term assets.` });
    else if (rt.currentRatio < 1.3) issues.push({ id: "liquidity", weight: 2, text: `Current ratio ${fmt.x(rt.currentRatio)} is a thin cushion.` });
    if (pat < 0) issues.push({ id: "loss", weight: 2, text: `The latest year is a loss of ${fmt.amt(pat)}.` });
    if (ocf < 0) issues.push({ id: "ocf", weight: 2, text: `Operations used cash (${fmt.amt(ocf)}), they did not generate it.` });
    else if (pat > 0 && ocf < pat * 0.6) issues.push({ id: "accrual", weight: 2, text: `Profit ${fmt.amt(pat)} is running ahead of operating cash ${fmt.amt(ocf)}.` });
    if (eq > 0 && rt.de > Math.max(2, r.industry.de * 1.4)) issues.push({ id: "debt", weight: 2, text: `Debt/equity ${fmt.x(rt.de)} is heavy versus the ${esc(r.industry.label)} average of ${fmt.x(r.industry.de)}.` });
    if (rt.interestCover < 1.5 && last(c.income.interest) > 0) issues.push({ id: "cover", weight: 2, text: `Interest cover ${fmt.x(rt.interestCover)} leaves little room if a year goes wrong.` });
    high.forEach((f) => issues.push({ id: "flag", weight: 2, text: f.title }));
    if (pat > 0 && ocf >= pat) supports.push(`Cash is keeping up with profit.`);
    if (rt.currentRatio >= 1.5) supports.push(`Liquidity (${fmt.x(rt.currentRatio)}) is not the weak spot.`);
    if (r.score.tone === "Strong") supports.push(`The automated health score is ${r.score.total}/100 (Strong).`);
    const pressure = issues.reduce((n, i) => n + i.weight, 0);
    let call = "mixed";
    if (pressure >= 6 || r.score.tone === "Stretched" || eq < 0) call = "cautious";
    else if (pressure <= 1 && (r.score.tone === "Strong" || r.score.total >= 70)) call = "constructive";
    return { call, issues, supports, rt, c, eq, ocf, pat, high, pressure };
  }

  function stanceLead(r) {
    const v = viewOf(r);
    if (!v) return "";
    const label = v.call === "cautious" ? "Cautious" : v.call === "constructive" ? "Constructive" : "Mixed";
    const why = v.issues.slice(0, 2).map((i) => i.text).join(" ");
    const ok = v.supports[0] || "";
    let line;
    if (v.call === "cautious") line = `I would not treat this as a comfortable file. ${why}`;
    else if (v.call === "constructive") line = `The accounts do not look distressed. ${ok}`;
    else line = `The file is mixed — health ${v.rt ? r.score.total : "—"}/100. ${why || ok}`;
    return `<p class="chat-call is-${v.call}">My read · ${label}</p><p class="chat-lead">${line}</p>`;
  }

  function scoreIntent(intent, q) {
    if (!intent.test(q)) return 0;
    if (intent.id === "greeting" || intent.id === "thanks") return 0.99;
    if (intent.id === "help" || intent.id === "upload" || intent.id === "glossary") return 0.93;
    if (intent.id === "advice" || intent.id === "horizon" || intent.id === "outlook" || intent.id === "compare-years" || intent.id === "survival") return 0.96;
    if (intent.id.startsWith("walk")) return 0.91;
    if (intent.id === "accrual" || intent.id === "growth-gap") return 0.9;
    return 0.72;
  }

  function bodyOf(html) {
    return String(html || "").replace(/<p class="chat-term">[\s\S]*?<\/p>/, "");
  }

  function remember(id, q, extra = {}) {
    thread = { id, q, term: extra.term || lastTermKey, at: Date.now() };
  }

  function followUpAnswer(q, r) {
    if (!thread || Date.now() - thread.at > 8 * 60 * 1000) return null;
    if (/^(why|why'?s that|why is (that|it|this)|how come|explain (that|it)|because)\??$/.test(q)) {
      if (!r && needsReport(thread.id)) return noReportAnswer();
      if (thread.id === "cash" || thread.id === "margins") return withMemory("accrual", INTENTS.find((i) => i.id === "accrual").answer(r));
      if (thread.id === "growth") return withMemory("growth-gap", INTENTS.find((i) => i.id === "growth-gap").answer(r));
      if (thread.id === "debt" || thread.id === "survival") {
        return withMemory(thread.id, {
          html: `<p class="chat-lead">Because size and affordability are different questions.</p>
            <p>Debt can look large in rupees and still be fine if operating profit covers the interest, or small and dangerous if coverage is thin. I look at both, then at whether cash from operations is actually arriving.</p>
            ${r ? factRow("Here", `Debt ${fmt.amt(last(r.company.balance.totalDebt))} · D/E ${fmt.x(last(r.ratios).de)} · interest cover ${fmt.x(last(r.ratios).interestCover)} · OCF ${fmt.amt(last(r.company.cashflow.operating))}.`) : ""}`,
          chips: DEFAULT_CHIPS
        });
      }
      if (thread.term && GLOSSARY[thread.term]) return withMemory(thread.id, { html: termAnswer(thread.term, { lead: "Picking up from that term:" }), chips: termChips(thread.term) });
      if (r) return withMemory("summary", INTENTS.find((i) => i.id === "summary").answer(r));
    }
    if (/^(is that (bad|good|ok|okay|fine|a problem|serious|dangerous)|should i (worry|care)|does that matter)\??$/.test(q)) {
      if (!r) return noReportAnswer();
      const v = viewOf(r);
      const hit = v.issues.find((i) => i.id === thread.id || (thread.id === "flags" && i.id === "flag") || (thread.id === "liquidity" && i.id === "liquidity"));
      const html = hit
        ? `<p class="chat-lead">Yes — on this file I would treat that as a real point, not a curiosity.</p><p>${esc(hit.text)}</p>${stanceLead(r)}`
        : `<p class="chat-lead">${v.call === "cautious" ? "It belongs on the worry list for this company." : v.call === "constructive" ? "It is worth knowing, but it is not the thing that breaks the file." : "It depends on the rest of the accounts — here it is one input, not the whole verdict."}</p>${stanceLead(r)}`;
      return withMemory(thread.id, { html, chips: DEFAULT_CHIPS });
    }
    if (/^(tell me more|go on|continue|and\??|so\??|what else)\??$/.test(q)) {
      if (!r) return noReportAnswer();
      if (thread.id === "advice" || thread.id === "horizon") return withMemory("outlook", outlookAnswer(r));
      if (thread.id === "outlook") return withMemory("compare-years", compareYearsAnswer(r));
      if (thread.id === "summary") return withMemory("flags", INTENTS.find((i) => i.id === "flags").answer(r));
      return withMemory("summary", INTENTS.find((i) => i.id === "summary").answer(r));
    }
    const about = q.match(/^(?:and|what about|how about)\s+(.+?)\??$/);
    if (about) {
      thread = { ...thread, at: Date.now() };
      return answerFor(about[1], { fromFollow: true });
    }
    return null;
  }

  function withMemory(id, res, q) {
    remember(id, q || (thread && thread.q) || "", { term: lastTermKey });
    return res;
  }

  function decideOpen(q, r) {
    if (/\b(future|predict|prediction|forecast|outlook|prospect|ahead|long[- ]?term|short[- ]?term|invest|buy|sell)\b/.test(q)) {
      if (/\b(long|short)[- ]?term\b/.test(q) || /\b(long|short)\b.*\b(buy|hold|invest)\b/.test(q)) return horizonAnswer(r);
      if (/\b(compar|last year|yoy|this year|previous year)\b/.test(q)) return compareYearsAnswer(r);
      if (/\b(invest|buy|sell|worth|should)\b/.test(q)) return investAnswer(r);
      return outlookAnswer(r);
    }
    const v = viewOf(r);
    const terms = typeof findTerms === "function" ? findTerms(q) : [];
    if (terms[0]) return { html: termAnswer(terms[0]), chips: termChips(terms[0]) };
    return {
      html: `${stanceLead(r)}
        <p>I don't have a canned reply for that wording, so I decided from the accounts themselves. The points that actually move the needle here:</p>
        <ul class="chat-list">${(v.issues.length ? v.issues : [{ text: "Nothing in the usual danger list jumped out." }]).slice(0, 4).map((i) => `<li>${esc(i.text)}</li>`).join("")}</ul>
        <p class="chat-hint">Try: “should I invest?”, “compare to last year”, “long or short term?”, or “what does the future look like?”</p>`,
      chips: DEFAULT_CHIPS
    };
  }

  const GROUPS = [
    { label: "Income statement", keys: ["revenue", "cogs", "gross-profit", "operating-profit", "interest", "net-profit"] },
    { label: "Balance sheet", keys: ["cash", "receivables", "inventory", "current-assets", "total-assets", "current-liabilities", "total-debt", "equity"] },
    { label: "Cash flow", keys: ["ocf", "icf", "fcf-fin", "capex", "fcf"] },
    { label: "Ratios and measures", keys: ["working-capital", "current-ratio", "quick-ratio", "debt-equity", "interest-cover", "gross-margin", "op-margin", "net-margin", "roe", "roa", "ocf-margin", "cagr", "common-size"] }
  ];

  const ACCRUAL_Q = /(profit|earnings|pat)[^.?]*(different|differ|not match|mismatch|vs|versus|gap|higher than|more than|ahead of)[^.?]*cash|cash[^.?]*(different|differ|not match|mismatch|vs|versus|gap|lower than|less than|behind)[^.?]*(profit|earnings|pat)/;

  const INTENTS = [
    {
      id: "help",
      test: (q) => /^(help|what can you do|what can i ask|options|menu)\b/.test(q),
      answer: () => ({
        html: `<p class="chat-lead">Here's what I'm good at.</p>
          <ul class="chat-list">
            <li><b>Investment questions</b> — should you invest, long vs short term, this year vs last year, and what the statements suggest for the path ahead. I form a call from the numbers (not the share price).</li>
            <li><b>Deciding what matters</b> — ask in your own words. Follow-ups like “why?” or “is that bad?” stay on the same thread.</li>
            <li><b>Clearing a doubt</b> — ask “what is X” for any line or ratio, or say “glossary”.</li>
            <li><b>Walking a statement</b> — “read the balance sheet with me”, step by step.</li>
          </ul>
          <p class="chat-hint">Quickest way: tap any dotted term in the report, or select any words and press Explain.</p>`,
        chips: DEFAULT_CHIPS
      })
    },
    {
      id: "upload",
      test: (q) => /\b(upload|how do i (start|begin|use)|drop (a |the )?file|csv template|what file)\b/.test(q) || /\b(open|load|show)\b.*\b(demo|company|example|sample)\b/.test(q),
      answer: () => ({
        html: `<p class="chat-lead">Drop a PDF, CSV or JSON of the company's statements on the landing page.</p>
          <p>PDF works for text statements and for scans. A photograph of a page is slower to read, and a number can be misread — if that happens, the CSV template is the accurate path.</p>
          <p class="chat-hint">Once the report is open, ask me about cash, debt, margins or any line you don't understand.</p>`,
        chips: [
          { label: "What is shareholders' equity?", ask: "what is shareholders equity" },
          { label: "What is operating cash flow?", ask: "what is operating cash flow" }
        ]
      })
    },
    {
      id: "glossary",
      test: (q) => /\b(glossary|all terms|list of terms|every term|what terms|what can you explain|show me the terms)\b/.test(q),
      answer: () => ({
        html: `<p class="chat-lead">Tap any of these and I'll explain it in plain English, with the formula and this company's own figure.</p>
          ${GROUPS.map((g) => `<p class="chat-fact"><b>${g.label}</b></p><div class="chat-terms">${g.keys.map((k) => `<button type="button" class="glossary-pill" data-term="${k}">${esc(GLOSSARY[k].term)}</button>`).join("")}</div>`).join("")}`,
        chips: DEFAULT_CHIPS
      })
    },
    {
      id: "walk-balance",
      test: (q) => /\b(balance sheet)\b/.test(q) && /\b(read|walk|teach|step by step|with me)\b/.test(q),
      answer: () => walkthrough("balance")
    },
    {
      id: "walk-cash",
      test: (q) => /\b(cash flow statement|cashflow statement|cash flow)\b/.test(q) && /\b(read|walk|teach|step by step|with me)\b/.test(q),
      answer: () => walkthrough("cash")
    },
    {
      id: "walk-income",
      test: (q) => /\b(income statement|profit and loss|p&l|pnl)\b/.test(q) && /\b(read|walk|teach|step by step|with me)\b/.test(q),
      answer: () => walkthrough("income")
    },
    {
      id: "horizon",
      test: (q) => /\b(long[- ]?term|short[- ]?term|long run|short run|hold for|buy and hold|swing|intraday|positional)\b/.test(q) || /\b(long|short)\b.*\b(term|hold|invest|buy)\b/.test(q) || /\b(invest|buy|hold)\b.*\b(long|short)\b/.test(q),
      answer: (r) => horizonAnswer(r)
    },
    {
      id: "outlook",
      test: (q) => /\b(future|outlook|forecast|predict|prediction|predictions|project(?:ion)?|next year|coming years|what will happen|where is (it|this) going|trajectory|prospects|ahead|make .{0,20}predict|estimat(?:e|ion) .{0,20}(future|growth|profit|sales))\b/.test(q) || /\b(predict|forecast|project)\b/.test(q),
      answer: (r) => outlookAnswer(r)
    },
    {
      id: "compare-years",
      test: (q) => /\b(compar(e|ison|ing)|versus|vs|against|from last year|year on year|year-on-year|yoy|this year|previous year|last year|prior year|how did .{0,20}change)\b/.test(q) && !/\bpeer|industry|competitor\b/.test(q),
      answer: (r) => compareYearsAnswer(r)
    },
    {
      id: "advice",
      test: (q) => /\b(should (i|you|we|one) (buy|invest|sell)|would you invest|can i invest|worth invest|good (buy|investment|stock)|invest in (this|the) (company|stock|share)|buy this (company|stock|share)|is it (safe|wise|smart) to (buy|invest)|target price|will the (stock|share) (price )?(go|rise|fall)|buy or sell|hold or buy)\b/.test(q) || /\binvest in this\b/.test(q),
      answer: (r) => investAnswer(r)
    },
    {
      id: "survival",
      test: (q) => /\b(bankrupt|bankruptcy|insolvent|insolvency|going concern|survive|collapse|default|wipe out|negative (net )?worth|can they pay|will (it|they) fail|going under)\b/.test(q),
      answer: (r) => {
        const v = viewOf(r);
        const c = r.company;
        return {
          html: `<p class="chat-term">Can it hold together?<span class="chat-where">Accounts only · not a prediction</span></p>
            ${stanceLead(r)}
            ${factRow("Equity", last(c.balance.equity) < 0
              ? `Negative ${fmt.amt(last(c.balance.equity))} — on paper, liabilities already exceed assets. That is a distress signal, not a court filing.`
              : `${fmt.amt(last(c.balance.equity))} is still a positive residual for owners.`)}
            ${factRow("Near-term bills", `Current ratio ${fmt.x(last(r.ratios).currentRatio)}. ${last(r.ratios).currentRatio < 1 ? "Current liabilities are larger than current assets." : "Short-term assets still cover short-term dues."}`)}
            ${factRow("Cash from the business", `OCF ${fmt.amt(last(c.cashflow.operating))} vs profit ${fmt.amt(last(c.income.netProfit))}.`)}
            <p>Statements cannot tell you if a lender will roll a facility, or if the government will recapitalise a utility. They can tell you whether the books already look stretched — and here my call is <b>${v.call}</b>.</p>`,
          chips: [
            { label: "Should I invest?", ask: "Should I invest in this company?" },
            { label: "How much debt?", ask: "how much debt" },
            { label: "What should worry me?", ask: "what should worry me" }
          ]
        };
      }
    },
    {
      id: "summary",
      test: (q) => /\b(summary|summarise|summarize|overview|how healthy|health score|overall|how is (this|the) company|verdict|tell me about)\b/.test(q),
      answer: (r) => ({
        html: `<p class="chat-term">${esc(shortName(r))} in short<span class="chat-where">Score ${r.score.total}/100 · ${esc(r.score.tone)}</span></p>
          <p class="chat-lead">${esc(r.briefing.headline)}</p>
          <p>${esc(r.briefing.body)}</p>
          <p class="chat-fact"><b>Score drivers</b> ${r.score.parts.map((p) => `${esc(p.key)} ${p.score}`).join(" · ")}</p>`,
        chips: [{ label: "What should worry me?", ask: "what should worry me" }, { label: "How is the cash?", ask: "how is the cash flow" }, { label: "Versus peers?", ask: "how does it compare to peers" }]
      })
    },
    {
      id: "flags",
      test: (q) => /\b(worry|worried|risk|risks|red flag|red flags|alert|alerts|concern|concerns|problem|problems|wrong|bad news)\b/.test(q),
      answer: (r) => {
        const items = r.flags.map((f) => {
          const sev = f.severity === "high" ? "Alert" : f.severity === "watch" ? "Watch" : "Clear";
          return `<li><span class="chat-sev sev-${f.severity}">${sev}</span> <b>${esc(f.title)}</b><br>${esc(f.investor)}</li>`;
        }).join("");
        const high = r.flags.filter((f) => f.severity === "high").length;
        return {
          html: `<p class="chat-lead">${high ? `${high} high-severity signal${high === 1 ? "" : "s"} fired, plus the watch items.` : "Nothing high-severity fired on the standard screen."} These are prompts to investigate, not verdicts.</p>
            <ul class="chat-list chat-flags">${items}</ul>`,
          chips: [{ label: "Why does cash lag profit?", ask: "why is profit different from cash" }, { label: "Explain receivables", ask: "explain receivables" }, { label: "Overall summary", ask: "summary" }]
        };
      }
    },
    {
      id: "cash",
      test: (q) => /\b(cash|cash flow|ocf|liquid|cash position)\b/.test(q) && !ACCRUAL_Q.test(q),
      answer: (r) => {
        const c = r.company, rt = last(r.ratios);
        const ocf = last(c.cashflow.operating), pat = last(c.income.netProfit);
        return {
          html: `<p class="chat-lead">Operating cash flow is <b>${fmt.amt(ocf)}</b> against net profit of <b>${fmt.amt(pat)}</b> — a conversion of ${(ocf / pat).toFixed(2)}x.</p>
            <p>${ocf < pat ? "Profit is running ahead of the cash the business actually collected. The difference is usually stuck in receivables or inventory." : "Cash is keeping pace with reported profit, which is the healthier pairing."}</p>
            ${factRow("The path", c.cashflow.operating.map((v, i) => `${esc(c.periods[i])} ${fmt.amt(v)}`).join(" → "))}
            ${factRow("Free cash flow", `${fmt.amt(rt.fcf)} after capex of ${fmt.amt(last(c.cashflow.capex))}`)}
            ${factRow("Cash on hand", `${fmt.amt(last(c.balance.cash))}, from ${fmt.amt(c.balance.cash[0])}`)}`,
          chips: [{ label: "What is operating cash flow?", ask: "explain operating cash flow" }, { label: "Why does it differ from profit?", ask: "why is profit different from cash" }, { label: "Show the alerts", ask: "what should worry me" }]
        };
      }
    },
    {
      id: "accrual",
      test: (q) => ACCRUAL_Q.test(q),
      answer: (r) => {
        const c = r.company;
        const ocf = last(c.cashflow.operating), pat = last(c.income.netProfit);
        return {
          html: `<p class="chat-lead">Because profit is recorded when a sale is <i>made</i>, and cash arrives when the customer actually <i>pays</i>.</p>
            <p>A credit sale becomes revenue and profit immediately, but sits on the balance sheet as a receivable until the money comes in. Stock works the same way: buying inventory drains cash without touching profit until it sells.</p>
            ${factRow("Here", `Net profit ${fmt.amt(pat)} vs operating cash ${fmt.amt(ocf)} — a gap of ${fmt.amt(pat - ocf)}. Receivables are ${fmt.amt(last(c.balance.receivables))} and inventory ${fmt.amt(last(c.balance.inventory))}.`)}
            ${factRow("Rule of thumb", "Over several years, cash should roughly track profit. A persistent gap is an earnings-quality question.")}`,
          chips: [{ label: "Explain receivables", ask: "explain receivables" }, { label: "Explain working capital", ask: "explain working capital" }, { label: "Show the alerts", ask: "what should worry me" }]
        };
      }
    },
    {
      id: "debt",
      test: (q) => /\b(debt|borrow|borrowing|loan|loans|leverage|gearing|interest)\b/.test(q),
      answer: (r) => {
        const c = r.company, rt = last(r.ratios), r0 = r.ratios[0];
        return {
          html: `<p class="chat-lead">Total debt is <b>${fmt.amt(last(c.balance.totalDebt))}</b>, up from ${fmt.amt(c.balance.totalDebt[0])}. That's ${fmt.x(rt.de)} the size of shareholders' equity, against an industry average of ${fmt.x(r.industry.de)}.</p>
            ${factRow("Affordability", `Operating profit covers the interest bill ${fmt.x(rt.interestCover)} over, versus ${fmt.x(r0.interestCover)} at the start. Interest costs ${fmt.amt(last(c.income.interest))} a year.`)}
            ${factRow("Net of cash", fmt.amt(last(c.balance.totalDebt) - last(c.balance.cash)))}
            <p>Size and affordability are separate questions: ${rt.interestCover < 3 ? "coverage here is on the thinner side, so a weak year would bite." : "coverage still looks comfortable."}</p>`,
          chips: [{ label: "Explain debt-to-equity", ask: "explain debt to equity" }, { label: "Explain interest coverage", ask: "explain interest coverage" }, { label: "Is that worse than peers?", ask: "how does it compare to peers" }]
        };
      }
    },
    {
      id: "liquidity",
      test: (q) => /\b(liquidity|current ratio|quick ratio|short term|pay its bills|solvency)\b/.test(q),
      answer: (r) => {
        const rt = last(r.ratios), r0 = r.ratios[0], c = r.company;
        return {
          html: `<p class="chat-lead">The current ratio is <b>${fmt.x(rt.currentRatio)}</b> — ${fmt.sym()}${rt.currentRatio.toFixed(2)} of short-term assets for every ${fmt.sym()}1 due within a year. It was ${fmt.sym()}${r0.currentRatio.toFixed(2)}.</p>
            ${factRow("Stricter test", `The quick ratio, which ignores inventory, is ${fmt.x(rt.quickRatio)}.`)}
            ${factRow("The two sides", `Current assets ${fmt.amt(last(c.balance.currentAssets))} against current liabilities ${fmt.amt(last(c.balance.currentLiabilities))}.`)}
            <p>${rt.currentRatio < 1.3 ? "Under about 1.3 the cushion is thin — it doesn't mean bills go unpaid, but there's less room for a surprise." : "That's a reasonable cushion for most industries."}</p>`,
          chips: [{ label: "Explain the current ratio", ask: "explain current ratio" }, { label: "Explain working capital", ask: "explain working capital" }, { label: "How is the cash?", ask: "how is the cash flow" }]
        };
      }
    },
    {
      id: "margins",
      test: (q) => /\b(margin|margins|profitab|profitable|how much profit|net profit|pat|bottom line)\b/.test(q),
      answer: (r) => {
        const rt = last(r.ratios), r0 = r.ratios[0], c = r.company;
        return {
          html: `<p class="chat-lead">Of every ${fmt.sym()}100 of sales, <b>${fmt.sym()}${(rt.netMargin * 100).toFixed(1)}</b> survives as profit. It was ${fmt.sym()}${(r0.netMargin * 100).toFixed(1)} at the start of the window.</p>
            ${factRow("Down the statement", `Gross ${fmt.share(rt.grossMargin)} → operating ${fmt.share(rt.opMargin)} → net ${fmt.share(rt.netMargin)}.`)}
            ${factRow("In rupees", `Revenue ${fmt.amt(last(c.income.revenue))}, operating profit ${fmt.amt(last(c.income.operatingProfit))}, net profit ${fmt.amt(last(c.income.netProfit))}.`)}
            ${factRow("Versus industry", `Net margin ${fmt.share(rt.netMargin)} against ${fmt.share(r.industry.netMargin)} for ${esc(r.industry.label)}.`)}`,
          chips: [{ label: "Explain net margin", ask: "explain net margin" }, { label: "Why is profit lagging sales?", ask: "why is profit growing slower than revenue" }, { label: "Versus peers?", ask: "how does it compare to peers" }]
        };
      }
    },
    {
      id: "growth-gap",
      test: (q) => /(profit|pat).*(slow|lag|behind|less than|lower than).*(sales|revenue)|(revenue|sales).*(faster|ahead).*(profit)/.test(q),
      answer: (r) => {
        const c = r.company, y = yearsSpan(c.periods);
        const rev = cagr(c.income.revenue[0], last(c.income.revenue), y);
        const pat = cagr(c.income.netProfit[0], last(c.income.netProfit), y);
        const rt = last(r.ratios), r0 = r.ratios[0];
        return {
          html: `<p class="chat-lead">Revenue compounded at ${fmt.pct(rev, 1)} a year while profit managed ${fmt.pct(pat, 1)}. The leak is in the lines between them.</p>
            ${factRow("Gross margin", `${fmt.share(r0.grossMargin)} → ${fmt.share(rt.grossMargin)} — ${rt.grossMargin < r0.grossMargin ? "inputs cost more, or prices were discounted to win the sales" : "holding up, so the squeeze is lower down"}.`)}
            ${factRow("Operating margin", `${fmt.share(r0.opMargin)} → ${fmt.share(rt.opMargin)} — overheads ${rt.opMargin < r0.opMargin ? "grew faster than sales" : "stayed in check"}.`)}
            ${factRow("Interest", `${fmt.amt(c.income.interest[0])} → ${fmt.amt(last(c.income.interest))}, with cover down to ${fmt.x(rt.interestCover)}. Borrowing to grow moves profit before it moves sales.`)}`,
          chips: [{ label: "Explain operating margin", ask: "explain operating margin" }, { label: "How much debt is there?", ask: "how much debt" }, { label: "Show the alerts", ask: "what should worry me" }]
        };
      }
    },
    {
      id: "growth",
      test: (q) => /\b(growth|growing|revenue|sales|top line|cagr|how fast)\b/.test(q),
      answer: (r) => {
        const c = r.company, y = yearsSpan(c.periods);
        const rev = cagr(c.income.revenue[0], last(c.income.revenue), y);
        const pat = cagr(c.income.netProfit[0], last(c.income.netProfit), y);
        return {
          html: `<p class="chat-lead">Revenue went from ${fmt.amt(c.income.revenue[0])} to <b>${fmt.amt(last(c.income.revenue))}</b> over ${y} years — about ${fmt.pct(rev, 1)} a year.</p>
            ${factRow("Year by year", c.income.revenue.map((v, i) => `${esc(c.periods[i])} ${fmt.amt(v)}`).join(" → "))}
            ${factRow("Profit alongside", `Net profit compounded at ${fmt.pct(pat, 1)} a year. ${pat < rev ? "Slower than sales — the company grew bigger faster than it grew more profitable." : "Ahead of sales, which means margins improved as it scaled."}`)}
            ${factRow("Versus industry", `${fmt.share(rev)} against ${fmt.share(r.industry.revenueGrowth)} for ${esc(r.industry.label)}.`)}`,
          chips: [{ label: "Why is profit lagging?", ask: "why is profit growing slower than revenue" }, { label: "Did cash follow?", ask: "how is the cash flow" }, { label: "Explain CAGR", ask: "explain cagr" }]
        };
      }
    },
    {
      id: "returns",
      test: (q) => /\b(roe|roa|return on|returns|shareholder return)\b/.test(q),
      answer: (r) => {
        const rt = last(r.ratios), c = r.company;
        return {
          html: `<p class="chat-lead">ROE is <b>${fmt.share(rt.roe)}</b> and ROA is <b>${fmt.share(rt.roa)}</b>, against industry figures of ${fmt.share(r.industry.roe)} and ${fmt.share(r.industry.roa)}.</p>
            ${factRow("Where it comes from", `Net margin ${fmt.share(rt.netMargin)} × asset turnover ${(last(c.income.revenue) / last(c.balance.totalAssets)).toFixed(2)} × leverage ${(last(c.balance.totalAssets) / last(c.balance.equity)).toFixed(2)}.`)}
            ${factRow("Read it with debt", `D/E is ${fmt.x(rt.de)}. The gap between ROE and ROA is the leverage effect — borrowed money lifting the owners' return.`)}`,
          chips: [{ label: "Explain ROE", ask: "explain return on equity" }, { label: "Explain equity", ask: "explain shareholders equity" }, { label: "How much debt?", ask: "how much debt" }]
        };
      }
    },
    {
      id: "peers",
      test: (q) => /\b(peer|peers|industry|compare|comparison|competitor|competitors|benchmark|average)\b/.test(q),
      answer: (r) => {
        const rows = r.peers.map((row) => {
          const co = row.format === "pct" ? fmt.share(row.co) : fmt.x(row.co);
          const ind = row.format === "pct" ? fmt.share(row.ind) : fmt.x(row.ind);
          const tag = row.better ? "sev-ok" : row.worse ? "sev-high" : "sev-watch";
          const word = row.better ? "ahead" : row.worse ? "behind" : "in line";
          return `<li><b>${esc(row.metric)}</b> ${co} vs ${ind} <span class="chat-sev ${tag}">${word}</span></li>`;
        }).join("");
        return {
          html: `<p class="chat-lead">Against the ${esc(r.industry.label)} average:</p>
            <ul class="chat-list chat-peers">${rows}</ul>
            <p>${esc(r.peerNotes[0].body)}</p>`,
          chips: [{ label: "Explain net margin", ask: "explain net margin" }, { label: "Explain debt-to-equity", ask: "explain debt to equity" }, { label: "Overall summary", ask: "summary" }]
        };
      }
    },
    {
      id: "working-capital",
      test: (q) => /\b(working capital|receivable|debtor|inventory|stock|payable|creditor)\b/.test(q),
      answer: (r) => {
        const c = r.company, rt = last(r.ratios), r0 = r.ratios[0];
        const recDays = Math.round((last(c.balance.receivables) / last(c.income.revenue)) * 365);
        const recDays0 = Math.round((c.balance.receivables[0] / c.income.revenue[0]) * 365);
        const invDays = Math.round((last(c.balance.inventory) / last(c.income.cogs)) * 365);
        return {
          html: `<p class="chat-lead">Working capital is <b>${fmt.amt(rt.wc)}</b>, from ${fmt.amt(r0.wc)}. This is cash locked into simply running the business.</p>
            ${factRow("Receivables", `${fmt.amt(last(c.balance.receivables))} — roughly ${recDays} days of sales, versus ${recDays0} days earlier. ${recDays > recDays0 + 5 ? "Customers are taking noticeably longer to pay." : "Collection discipline looks steady."}`)}
            ${factRow("Inventory", `${fmt.amt(last(c.balance.inventory))} — about ${invDays} days of cost of sales.`)}
            ${factRow("Owed soon", `Current liabilities ${fmt.amt(last(c.balance.currentLiabilities))}.`)}
            <p class="chat-hint">Growth eats working capital: more sales means more stock and more unpaid invoices. That's how a profitable company runs short of cash.</p>`,
          chips: [{ label: "Explain working capital", ask: "explain working capital" }, { label: "Explain receivables", ask: "explain receivables" }, { label: "How is the cash?", ask: "how is the cash flow" }]
        };
      }
    },
    {
      id: "thanks",
      test: (q) => /^(thanks|thank you|thx|got it|ok|okay|nice|cool|great)\b/.test(q),
      answer: () => ({
        html: `<p class="chat-lead">Any time. Point at anything else that doesn't read clearly.</p>`,
        chips: DEFAULT_CHIPS
      })
    },
    {
      id: "greeting",
      test: (q) => /^(hi|hey|hello|hola|namaste|yo)\b/.test(q),
      answer: (r) => ({
        html: `<p class="chat-lead">Hello. ${r ? `I have ${esc(shortName(r))}'s statements open — ask about any number, or any word you'd like unpacked.` : "Upload a company's statements and I'll read them with you."}</p>`,
        chips: DEFAULT_CHIPS
      })
    }
  ];

  function noReportAnswer() {
    return {
      html: `<p class="chat-lead">I need a company's statements open before I can answer that from real numbers.</p>
        <p>Upload a PDF, CSV or JSON from the landing page — or ask me to explain any concept and I'll teach it on its own.</p>`,
      chips: [{ label: "How do I upload?", ask: "how do I upload" }, { label: "What is shareholders' equity?", ask: "what is shareholders equity" }]
    };
  }

  function answerFor(raw, opts = {}) {
    const q = String(raw || "").toLowerCase().trim();
    const r = report();

    if (!opts.fromFollow) {
      const follow = followUpAnswer(q, r);
      if (follow) return follow;
    }

    const explicit = q.match(/^(?:explain|what(?:'s| is| are|s)|define|meaning of|tell me about|help me understand|i don'?t understand|what does)\s+(?:the\s+|a\s+|an\s+)?(.+?)(?:\s+mean(?:s)?)?[?.!]*$/);
    if (explicit && !isEvaluative(q)) {
      const key = findTerm(explicit[1]);
      if (key) return withMemory("term", { html: termAnswer(key), chips: termChips(key) }, q);
    }

    const ranked = INTENTS
      .map((intent) => ({ intent, s: scoreIntent(intent, q) }))
      .filter((x) => x.s > 0)
      .sort((a, b) => b.s - a.s);

    const top = ranked[0];
    const second = ranked[1] && ranked[1].s >= 0.7 && ranked[0].s - ranked[1].s < 0.28 && ranked[1].intent.id !== ranked[0].intent.id
      ? ranked[1]
      : null;

    if (top) {
      if (needsReport(top.intent.id) && !r) {
        const key = findTerm(q);
        if (key) return withMemory("term", { html: termAnswer(key), chips: termChips(key) }, q);
        return noReportAnswer();
      }
      let res = top.intent.answer(r);
      if (r && isEvaluative(q) && !["advice", "survival", "horizon", "outlook", "compare-years", "summary"].includes(top.intent.id)) {
        res = { html: stanceLead(r) + bodyOf(res.html), chips: res.chips };
      }
      if (second && r && needsReport(second.intent.id) && !["greeting", "thanks", "help"].includes(second.intent.id)) {
        const extra = second.intent.answer(r);
        res = {
          html: res.html + `<p class="chat-hint">You also asked about ${esc(second.intent.id.replace(/-/g, " "))} — here's that part.</p>` + bodyOf(extra.html),
          chips: res.chips
        };
      }
      return withMemory(top.intent.id, res, q);
    }

    const key = findTerm(q);
    if (key) return withMemory("term", { html: termAnswer(key), chips: termChips(key) }, q);
    if (r) return withMemory("open", decideOpen(q, r), q);

    return {
      html: `<p class="chat-lead">I didn't catch that one.</p>
        <p>I answer from this company's statements — growth, margins, cash, debt, liquidity, returns, peers, alerts — and I explain any line or ratio you name. Try naming the term you're stuck on, like “equity” or “operating cash flow”.</p>`,
      chips: DEFAULT_CHIPS
    };
  }

  function ask(text) {
    const clean = String(text || "").trim();
    if (!clean) return;
    if (els.panel.hidden) open();
    if (!greeted) greet();
    pushUser(clean);
    const res = answerFor(clean);
    reply(res.html, res.chips);
  }

  function explain(key, lead) {
    if (!GLOSSARY[key]) return;
    if (els.panel.hidden) open();
    if (!greeted) greet();
    const entry = GLOSSARY[key];
    pushUser(`Explain ${plainName(entry.term)}`);
    reply(termAnswer(key, { lead }), termChips(key));
  }

  function explainText(text) {
    const key = findTerm(text);
    if (key) {
      if (els.panel.hidden) open();
      if (!greeted) greet();
      pushUser(`Explain “${text}”`);
      reply(termAnswer(key), termChips(key));
    } else {
      ask(`explain ${text}`);
    }
  }

  els.launch.addEventListener("click", open);
  els.close.addEventListener("click", close);
  els.form.addEventListener("submit", (e) => {
    e.preventDefault();
    const v = els.input.value;
    els.input.value = "";
    ask(v);
  });
  els.suggest.addEventListener("click", (e) => {
    const btn = e.target.closest(".chat-chip");
    if (btn) ask(btn.dataset.ask);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !els.panel.hidden) close();
  });

  document.addEventListener("click", (e) => {
    const trigger = e.target.closest("[data-term]");
    if (!trigger) return;
    e.preventDefault();
    explain(trigger.dataset.term, trigger.dataset.termLead || null);
  });

  const pill = document.createElement("button");
  pill.type = "button";
  pill.className = "explain-pill";
  pill.hidden = true;
  pill.innerHTML = `<span aria-hidden="true">?</span> Explain`;
  document.body.appendChild(pill);
  let pillText = "";

  const hidePill = () => { pill.hidden = true; pillText = ""; };

  function selectionRect() {
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount || !sel.toString().trim()) return null;
    const rect = sel.getRangeAt(0).getBoundingClientRect();
    return rect.width || rect.height ? rect : null;
  }

  function placePill(rect) {
    const above = rect.top - 44;
    const wanted = above > 76 ? above : rect.bottom + 10;
    pill.style.top = `${Math.min(Math.max(wanted, 76), window.innerHeight - 52)}px`;
    pill.style.left = `${Math.min(Math.max(12, rect.left + rect.width / 2 - 52), window.innerWidth - 120)}px`;
  }

  pill.addEventListener("mousedown", (e) => e.preventDefault());
  pill.addEventListener("click", () => {
    const t = pillText;
    hidePill();
    window.getSelection().removeAllRanges();
    if (t) explainText(t);
  });

  document.addEventListener("mouseup", (e) => {
    if (e.target.closest(".explain-pill") || e.target.closest(".chat-panel")) return;
    setTimeout(() => {
      const sel = window.getSelection();
      const text = sel ? sel.toString().trim() : "";
      if (!text || text.length < 3 || text.length > 60 || !sel.rangeCount) return hidePill();
      const inReport = sel.anchorNode && sel.anchorNode.parentElement && sel.anchorNode.parentElement.closest(".view-app");
      if (!inReport) return hidePill();
      const rect = selectionRect();
      if (!rect) return hidePill();
      pillText = text;
      pill.hidden = false;
      placePill(rect);
    }, 10);
  });
  document.addEventListener("mousedown", (e) => {
    if (!e.target.closest(".explain-pill")) hidePill();
  });
  window.addEventListener("scroll", () => {
    if (pill.hidden) return;
    const rect = selectionRect();
    if (!rect || rect.bottom < 0 || rect.top > window.innerHeight) hidePill();
    else placePill(rect);
  }, { passive: true });

  function onReport() {
    if (!greeted) return;
    const r = report();
    if (r) setChips(DEFAULT_CHIPS);
  }

  return { open, close, ask, explain, explainText, onReport };
})();

window.FinLensChat = FinLensChat;
