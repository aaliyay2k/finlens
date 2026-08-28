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
    { label: "How healthy is it?", ask: "How healthy is this company?" },
    { label: "What should worry me?", ask: "What should worry me?" },
    { label: "Read the balance sheet with me", ask: "How do I read the balance sheet?" }
  ];

  function greet() {
    greeted = true;
    const r = report();
    if (r) {
      pushBot(`<p class="chat-lead">I've read the statements for ${esc(shortName(r))} — ${esc(r.company.periods[0])} to ${esc(last(r.company.periods))}.</p>
        <p>Ask me about its cash, debt, margins or alerts — or whether the statements look investable. Point at anything you don't understand and I'll teach it using this company's own numbers.</p>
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

  function investAnswer(r) {
    const high = r.flags.filter((f) => f.severity === "high");
    const watch = r.flags.filter((f) => f.severity === "watch");
    const rt = last(r.ratios);
    const c = r.company;
    const estimated = (c.estimatedFields || []).length;
    const name = esc(shortName(r));
    let lead;
    if (r.score.tone === "Stretched") {
      lead = `From these statements I would treat ${name} as a <b>cautious</b> file — health <b>${r.score.total}/100 (${esc(r.score.tone)})</b>. The accounts show strain. That is not a sell order, because the share price is not in this report, but it is not a comfortable yes either.`;
    } else if (r.score.tone === "Strong" && !high.length) {
      lead = `From these statements ${name} does not look distressed — health <b>${r.score.total}/100 (${esc(r.score.tone)})</b>. That still is not a yes to invest. The file only says how the business has been running, not whether the share is cheap.`;
    } else {
      lead = `It's a mixed picture for ${name}: health <b>${r.score.total}/100 (${esc(r.score.tone)})</b>. The statements don't give a clean yes or no.`;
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
    return {
      html: `<p class="chat-term">Should you invest?<span class="chat-where">Not advice · statements only</span></p>
        <p class="chat-lead">${lead}</p>
        <p>${esc(r.briefing.body)}</p>
        <p class="chat-fact"><b>Latest snapshot</b> ${facts}</p>
        ${look}
        ${est}
        <p>I can't see the share price, valuation, or what management will do next year. Those decide whether a decent (or stretched) business is a decent buy. Use this as a reading of the accounts, then make your own call.</p>`,
      chips: [
        { label: "What should worry me?", ask: "what should worry me" },
        { label: "How healthy is it?", ask: "How healthy is this company?" },
        { label: "Versus peers?", ask: "how does it compare to peers" }
      ]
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
            <li><b>Reading this company</b> — growth, margins, cash, debt, liquidity, returns, peers, alerts, and whether the statements look investable.</li>
            <li><b>Clearing a doubt</b> — ask “what is X” for any line or ratio, or say “glossary” to see every term I know.</li>
            <li><b>Walking a statement</b> — “read the balance sheet with me”, step by step, with real numbers.</li>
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
      test: (q) => /\b(balance sheet)\b/.test(q) && /\b(read|walk|understand|explain|how)\b/.test(q),
      answer: () => walkthrough("balance")
    },
    {
      id: "walk-cash",
      test: (q) => /\b(cash flow statement|cashflow statement|cash flow)\b/.test(q) && /\b(read|walk|understand|how)\b/.test(q),
      answer: () => walkthrough("cash")
    },
    {
      id: "walk-income",
      test: (q) => /\b(income statement|profit and loss|p&l|pnl)\b/.test(q) && /\b(read|walk|understand|explain|how)\b/.test(q),
      answer: () => walkthrough("income")
    },
    {
      id: "advice",
      test: (q) => /\b(should (i|you|we|one) (buy|invest|sell)|would you invest|can i invest|worth invest|good (buy|investment|stock)|invest in (this|the) (company|stock|share)|buy this (company|stock|share)|is it (safe|wise|smart) to (buy|invest)|target price|will the (stock|share) (price )?(go|rise|fall)|buy or sell|hold or buy)\b/.test(q) || /\binvest in this\b/.test(q),
      answer: (r) => investAnswer(r)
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

  function answerFor(raw) {
    const q = raw.toLowerCase().trim();
    const r = report();

    const explicit = q.match(/^(?:explain|what(?:'s| is| are|s)|define|meaning of|tell me about|help me understand|i don'?t understand|what does)\s+(?:the\s+|a\s+|an\s+)?(.+?)(?:\s+mean(?:s)?)?[?.!]*$/);
    if (explicit) {
      const key = findTerm(explicit[1]);
      if (key) return { html: termAnswer(key), chips: termChips(key) };
    }

    for (const intent of INTENTS) {
      if (!intent.test(q)) continue;
      const needsReport = !["help", "upload", "greeting", "thanks", "glossary"].includes(intent.id);
      if (needsReport && !r) {
        const key = findTerm(q);
        if (key) return { html: termAnswer(key), chips: termChips(key) };
        return noReportAnswer();
      }
      return intent.answer(r);
    }

    const key = findTerm(q);
    if (key) return { html: termAnswer(key), chips: termChips(key) };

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
