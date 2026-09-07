(() => {
  const state = { mode: "investor", company: null, report: null, chart: null, stmt: "income" };

  const cssVar = (name, fallback) =>
    getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;

  const PALETTE = {
    accent: cssVar("--accent", "#c2187e"),
    accentFill: "rgba(194, 24, 126, 0.10)",
    plum: cssVar("--plum", "#3b0d2b"),
    amber: cssVar("--warn", "#b45309"),
    grid: cssVar("--line", "#f0d6e4"),
    tick: cssVar("--muted", "#7a6470")
  };

  const els = {
    landing: document.getElementById("view-landing"),
    extract: document.getElementById("view-extract"),
    app: document.getElementById("view-app"),
    drop: document.getElementById("dropzone"),
    file: document.getElementById("file-input"),
    browse: document.getElementById("btn-browse"),
    steps: document.getElementById("extract-steps"),
    extractTitle: document.getElementById("extract-title")
  };

  function show(view) {
    els.landing.hidden = view !== "landing";
    els.extract.hidden = view !== "extract";
    els.app.hidden = view !== "app";
    if (view !== "app") clearBalanceAlert();
  }

  function setMode(mode) {
    state.mode = mode;
    document.body.dataset.mode = mode;
    document.querySelectorAll(".mode-btn").forEach((b) => b.classList.toggle("is-active", b.dataset.mode === mode));
    if (state.company) render(analyze(state.company, mode), false);
  }

  function termTag(label, tag = "span") {
    const key = typeof termFor === "function" ? termFor(label) : null;
    if (!key) return label;
    return `<${tag} class="term" data-term="${key}" role="button" tabindex="0" title="Explain ${label.toLowerCase()}">${label}</${tag}>`;
  }

  function sparkSvg(series) {
    const pts = sparkPoints(series);
    const lastY = pts.split(" ").pop().split(",")[1];
    return `<svg class="spark" viewBox="0 0 100 36" preserveAspectRatio="none" aria-hidden="true">
      <polyline fill="none" stroke="${PALETTE.accent}" stroke-width="2" points="${pts}" />
      <circle cx="${series.length === 1 ? 50 : 100}" cy="${lastY}" r="2.2" fill="${PALETTE.accent}" />
    </svg>`;
  }

  function deltaChip(delta, invert, kind) {
    if (delta == null || !isFinite(delta)) return `<span class="delta delta-flat">n/a</span>`;
    const positive = invert ? delta < 0 : delta > 0;
    const negative = invert ? delta > 0 : delta < 0;
    const cls = positive ? "delta-up" : negative ? "delta-down" : "delta-flat";
    let label;
    if (kind === "x") label = (delta > 0 ? "+" : "−") + Math.abs(delta).toFixed(2) + "x";
    else if (kind === "pp") label = fmt.pctPts(delta);
    else label = fmt.pct(delta, 0);
    return `<span class="delta ${cls}">${label}</span>`;
  }

  function renderHealth(cards) {
    document.getElementById("health-grid").innerHTML = cards.map((card) => `
      <article class="health-card">
        <h3>${termTag(card.title)}</h3>
        <div class="health-top">
          <p class="health-value">${card.value}</p>
          ${deltaChip(card.delta, card.invertDelta, card.deltaKind)}
        </div>
        ${sparkSvg(card.series)}
        <p class="health-note">${card.note}</p>
      </article>
    `).join("");
  }

  function renderTrends(report) {
    document.getElementById("trend-narratives").innerHTML = report.trends.map((t) => `
      <article><h3>${t.title}</h3><p>${t.body}</p></article>
    `).join("");
    document.getElementById("chart-legend").innerHTML = `
      <span><i class="legend-dot" style="background:${PALETTE.accent}"></i>Revenue</span>
      <span><i class="legend-dot" style="background:${PALETTE.plum}"></i>Net profit</span>
      <span><i class="legend-dot" style="background:${PALETTE.amber}"></i>Operating cash flow</span>
    `;
    const ctx = document.getElementById("trend-chart");
    if (state.chart) state.chart.destroy();
    if (typeof Chart === "undefined") {
      ctx.parentElement.insertAdjacentHTML("beforeend", "<p class='health-note'>Charts need an internet connection for Chart.js.</p>");
      return;
    }
    const c = report.company;
    state.chart = new Chart(ctx, {
      type: "line",
      data: {
        labels: c.periods,
        datasets: [
          { label: "Revenue", data: c.income.revenue, borderColor: PALETTE.accent, backgroundColor: PALETTE.accentFill, pointBackgroundColor: PALETTE.accent, tension: 0.28, fill: true },
          { label: "Net profit", data: c.income.netProfit, borderColor: PALETTE.plum, pointBackgroundColor: PALETTE.plum, tension: 0.28, fill: false },
          { label: "Operating cash flow", data: c.cashflow.operating, borderColor: PALETTE.amber, pointBackgroundColor: PALETTE.amber, borderDash: [5, 4], tension: 0.28, fill: false }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          y: {
            ticks: { callback: (v) => fmt.sym() + v, color: PALETTE.tick },
            grid: { color: PALETTE.grid },
            border: { color: PALETTE.grid }
          },
          x: {
            ticks: { color: PALETTE.tick },
            grid: { display: false },
            border: { color: PALETTE.grid }
          }
        }
      }
    });
    ctx.parentElement.style.height = "300px";
  }

  function renderFlags(flags) {
    document.getElementById("flag-list").innerHTML = flags.map((f) => {
      const cls = f.severity === "high" ? "" : f.severity === "watch" ? "is-watch" : "is-ok";
      const sev = f.severity === "high" ? "Alert" : f.severity === "watch" ? "Watch" : "Clear";
      const body = state.mode === "analyst" ? f.analyst : f.investor;
      return `<article class="flag-card ${cls}">
        <span class="flag-sev">${sev}</span>
        <h3>${f.title}</h3>
        <p>${body}</p>
        <p class="flag-evidence">${f.evidence}</p>
      </article>`;
    }).join("");
  }

  const isGrowthMetric = (row) => /growth/i.test(row.metric);

  function formatPeer(row) {
    if (row.format !== "pct") return fmt.x(row.co);
    return isGrowthMetric(row) ? fmt.pct(row.co, 1) : fmt.share(row.co, 1);
  }
  function formatInd(row) {
    if (row.format !== "pct") return fmt.x(row.ind);
    return isGrowthMetric(row) ? fmt.pct(row.ind, 1) : fmt.share(row.ind, 1);
  }

  function renderPeers(report) {
    document.getElementById("peer-co-head").textContent = report.company.name.replace(/ Ltd| Limited/gi, "");
    document.getElementById("peer-sub").textContent = `Compared with the ${report.industry.label} industry average, then explained in ${state.mode === "analyst" ? "ratio language" : "plain English"}.`;
    document.querySelector("#peer-table tbody").innerHTML = report.peers.map((row) => {
      const gapCls = row.better ? "gap-better" : row.worse ? "gap-worse" : "delta-flat";
      const gapTxt = row.format === "pct" ? fmt.pctPts(row.gap) : ((row.gap >= 0 ? "+" : "") + row.gap.toFixed(2) + "x");
      const rowMax = Math.max(Math.abs(row.co), Math.abs(row.ind), 0.0001);
      const coW = Math.min(100, (Math.abs(row.co) / rowMax) * 100);
      const indW = Math.min(100, (Math.abs(row.ind) / rowMax) * 100);
      return `<tr>
        <td>${termTag(row.metric)}</td>
        <td class="num">${formatPeer(row)}</td>
        <td class="num">${formatInd(row)}</td>
        <td>
          <div class="bar-compare" title="Company vs industry">
            <span><i class="bar-co" style="width:${coW}%"></i></span>
            <span><i class="bar-ind" style="width:${indW}%"></i></span>
          </div>
          <span class="gap-chip ${gapCls}" style="margin-top:6px;display:inline-block">${gapTxt}</span>
        </td>
      </tr>`;
    }).join("");
    document.getElementById("peer-notes").innerHTML = report.peerNotes.map((n) => `
      <article><h3>${n.title}</h3><p>${n.body}</p></article>
    `).join("");
  }

  function cellVal(row, v) {
    if (row.pct) return fmt.share(v, 1);
    if (row.x) return fmt.x(v);
    return fmt.amt(v);
  }

  function renderStmt(report, which) {
    state.stmt = which;
    document.querySelectorAll(".stmt-tab").forEach((b) => b.classList.toggle("is-active", b.dataset.stmt === which));
    const table = report.statements[which];
    const head = `<thead><tr><th>Line</th>${table.periods.map((p) => `<th class="num">${p}</th>`).join("")}<th class="num">Common-size (latest)</th><th class="num">YoY (latest)</th></tr></thead>`;
    const body = table.rows.map((row) => {
      const latestCommon = row.common ? row.common[row.common.length - 1] : null;
      const latestYoy = row.yoy[row.yoy.length - 1];
      return `<tr>
        <td class="row-head">${termTag(row.label)}</td>
        ${row.values.map((v) => `<td class="num ${v < 0 ? "neg" : ""}">${cellVal(row, v)}</td>`).join("")}
        <td class="num">${latestCommon == null ? "—" : fmt.share(latestCommon, 1)}</td>
        <td class="num">${latestYoy}</td>
      </tr>`;
    }).join("");
    document.getElementById("stmt-table").innerHTML = head + `<tbody>${body}</tbody>`;
  }

  function parseAmount(val) {
    if (typeof val === "number") return Number.isFinite(val) ? val : 0;
    if (typeof val === "string") {
      const cleaned = val.replace(/[^0-9.-]/g, "");
      const parsed = parseFloat(cleaned);
      return Number.isFinite(parsed) ? parsed : 0;
    }
    return 0;
  }

  function latestValue(val) {
    if (Array.isArray(val)) return val.length ? val[val.length - 1] : 0;
    return val;
  }

  function clearBalanceAlert() {
    const slot = document.getElementById("balance-alert-slot");
    if (slot) {
      slot.innerHTML = "";
      slot.hidden = true;
    }
    const orphan = document.getElementById("finlens-balance-alert");
    if (orphan) orphan.remove();
  }

  /**
   * Injects a clean alert banner into the top of the FinLens report.
   * @param {{ type?: string, title: string, message: string }} alert
   */
  function displayAlertBanner({ type = "warning", title, message }) {
    clearBalanceAlert();
    const slot = document.getElementById("balance-alert-slot") || document.querySelector("main.report");
    if (!slot) return;

    const banner = document.createElement("div");
    banner.id = "finlens-balance-alert";
    banner.className = `balance-alert balance-alert-${type}`;
    banner.setAttribute("role", "alert");
    banner.innerHTML = `
      <div class="balance-alert-copy">
        <strong class="balance-alert-title"></strong>
        <span class="balance-alert-msg"></span>
      </div>
      <button type="button" class="balance-alert-close" aria-label="Dismiss alert">&times;</button>
    `;
    banner.querySelector(".balance-alert-title").textContent = title;
    banner.querySelector(".balance-alert-msg").textContent = message;
    banner.querySelector(".balance-alert-close").addEventListener("click", () => clearBalanceAlert());

    if (slot.id === "balance-alert-slot") {
      slot.hidden = false;
      slot.appendChild(banner);
    } else {
      slot.prepend(banner);
    }
  }

  /**
   * Verifies Balance Sheet integrity and renders a warning if Assets != Liabilities + Equity.
   * @param {Object} parsedData - Report or company object from FinLens.
   */
  function verifyBalanceSheetIntegrity(parsedData) {
    const company = parsedData?.company || parsedData || {};
    const bs = company.balance || company.balanceSheet || company.balance_sheet || {};
    const est = company.estimatedFields || [];

    const totalAssets = parseAmount(
      latestValue(bs.totalAssets) ?? bs.total_assets ?? bs["Total Assets"]
    );

    let totalLiabEquity = parseAmount(
      latestValue(bs.totalLiabilitiesAndEquity) ??
        latestValue(bs.totalLiabilitiesAndStockholdersEquity) ??
        bs.total_liabilities_and_equity ??
        bs["Total Liabilities and Equity"] ??
        bs["Total Liabilities & Stockholders' Equity"]
    );

    let explicit = totalLiabEquity > 0;
    if (!explicit) {
      // FinLens ledger proxy — skip when lines were estimated (proxy would false-alarm).
      if (
        est.includes("totalAssets") ||
        est.includes("equity") ||
        est.includes("currentLiabilities") ||
        est.includes("totalDebt")
      ) {
        clearBalanceAlert();
        return;
      }
      const equity = parseAmount(latestValue(bs.equity));
      const currentLiab = parseAmount(latestValue(bs.currentLiabilities));
      const debt = parseAmount(latestValue(bs.totalDebt));
      if (!(equity || currentLiab || debt) || !(totalAssets > 0)) {
        clearBalanceAlert();
        return;
      }
      totalLiabEquity = equity + currentLiab + debt;
    }

    if (!(totalAssets > 0 && totalLiabEquity > 0)) {
      clearBalanceAlert();
      return;
    }

    const discrepancy = Math.abs(totalAssets - totalLiabEquity);
    // Explicit L+E line: 0.5% rounding band. Proxy sum: 35% (incomplete liabilities coverage).
    const threshold = totalAssets * (explicit ? 0.005 : 0.35);

    if (discrepancy > threshold) {
      const fmtAmt = (n) =>
        (typeof fmt !== "undefined" && fmt.amt)
          ? fmt.amt(n)
          : n.toLocaleString(undefined, { maximumFractionDigits: 1 });
      displayAlertBanner({
        type: "warning",
        title: "Balance Sheet Imbalance Detected",
        message: `Total Assets (${fmtAmt(totalAssets)}) do not match Total Liabilities & Equity (${fmtAmt(totalLiabEquity)}). Solvency and leverage metrics should be treated as an unverified draft.`
      });
    } else {
      clearBalanceAlert();
    }
  }

  function render(report, withScroll) {
    state.report = report;
    const c = report.company;
    document.getElementById("app-company").textContent = c.name;
    const meta = [
      c.ticker && c.ticker !== "N/A" ? c.ticker : null,
      INDUSTRIES[c.industry] ? INDUSTRIES[c.industry].label : c.industry,
      fmt.span(c.periods),
      fmt.unitNote(),
      c.source
    ].filter(Boolean);
    document.getElementById("app-meta").textContent = meta.join(" · ");
    document.getElementById("score-value").textContent = report.score.total;
    document.getElementById("score-tone").textContent = report.score.tone;
    document.getElementById("briefing-eyebrow").textContent = state.mode === "analyst" ? "Analyst briefing" : "Briefing";
    document.getElementById("briefing-headline").textContent = report.briefing.headline;
    document.getElementById("briefing-body").textContent = report.briefing.body;
    document.getElementById("score-breakdown").innerHTML = report.score.parts.map((p) => `<li>${p.key} ${p.score}</li>`).join("");
    document.getElementById("health-sub").textContent = state.mode === "analyst"
      ? "Latest-year ratios with CAGR / YoY context and DuPont-style returns."
      : "Eight lenses on the latest year, written so a non-specialist can use them.";
    renderHealth(report.health);
    renderTrends(report);
    renderFlags(report.flags);
    renderPeers(report);
    renderStmt(report, state.stmt);
    verifyBalanceSheetIntegrity(report);
    if (window.FinLensChat) window.FinLensChat.onReport();
    if (withScroll) window.scrollTo({ top: 0, behavior: "instant" });
  }

  function runExtract(company, title) {
    show("extract");
    els.extractTitle.textContent = title || "Extracting the story behind the numbers";
    const items = [...els.steps.querySelectorAll("li")];
    items.forEach((li) => li.classList.remove("is-on", "is-done"));
    let i = 0;
    const tick = () => {
      if (i > 0) items[i - 1].classList.replace("is-on", "is-done");
      if (i < items.length) {
        items[i].classList.add("is-on");
        i += 1;
        setTimeout(tick, 420);
      } else {
        try {
          state.company = company;
          show("app");
          render(analyze(company, state.mode), true);
          saveAnalysis(company);
        } catch (err) {
          uploadError(err.message || "The statements were read, but the report could not be built from those figures.");
        }
      }
    };
    setTimeout(tick, 180);
  }

  function uploadError(message) {
    const box = document.getElementById("upload-error");
    box.textContent = message;
    box.hidden = false;
    show("landing");
  }

  function clearUploadError() {
    const box = document.getElementById("upload-error");
    box.hidden = true;
    box.textContent = "";
  }

  async function handleFile(file) {
    const name = file.name.toLowerCase();
    clearUploadError();
    try {
      if (name.endsWith(".pdf")) {
        show("extract");
        els.extractTitle.textContent = `Reading ${file.name}`;
        const eyebrow = document.getElementById("extract-eyebrow");
        const bar = document.getElementById("extract-bar");
        els.steps.querySelectorAll("li").forEach((li) => li.classList.remove("is-on", "is-done"));
        els.steps.querySelector("li").classList.add("is-on");
        const company = await parsePdfFile(file, (info) => {
          if (info.phase === "scan-check") {
            if (eyebrow) eyebrow.textContent = "Checking for scanned pages";
            els.extractTitle.textContent = info.message || `Checking page ${info.page} of ${info.pages}`;
            if (bar) {
              bar.hidden = false;
              bar.value = info.page;
              bar.max = info.pages;
            }
          }
          if (info.phase === "ocr-load") {
            if (eyebrow) eyebrow.textContent = "This PDF is a scan — first load can take a minute";
            els.extractTitle.textContent = "Loading the picture reader…";
          }
          if (info.phase === "ocr") {
            if (eyebrow) eyebrow.textContent = "Reading pictures — leave this tab open";
            els.extractTitle.textContent = info.message || `Reading scanned page ${info.page} of ${info.pages}`;
            if (bar) {
              bar.hidden = false;
              bar.value = info.page;
              bar.max = info.pages;
            }
          }
        });
        if (bar) bar.hidden = true;
        runExtract(company, `Reading ${file.name}`);
        return;
      }
      const text = await file.text();
      const company = name.endsWith(".json") ? parseJsonFile(text) : parseCsv(text);
      runExtract(company, `Reading ${file.name}`);
    } catch (err) {
      uploadError(err.message || "Could not read that file. Use the CSV template, or try a PDF with readable statement tables.");
    }
  }

  els.browse.addEventListener("click", (e) => {
    e.stopPropagation();
    els.file.click();
  });
  els.drop.addEventListener("click", () => els.file.click());
  els.drop.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); els.file.click(); }
  });
  els.file.addEventListener("change", () => {
    if (els.file.files[0]) handleFile(els.file.files[0]);
    els.file.value = "";
  });
  ["dragenter", "dragover"].forEach((ev) => {
    els.drop.addEventListener(ev, (e) => { e.preventDefault(); els.drop.classList.add("is-drag"); });
  });
  ["dragleave", "drop"].forEach((ev) => {
    els.drop.addEventListener(ev, (e) => { e.preventDefault(); els.drop.classList.remove("is-drag"); });
  });
  els.drop.addEventListener("drop", (e) => {
    const file = e.dataTransfer.files[0];
    if (file) handleFile(file);
  });

  document.querySelectorAll(".mode-btn").forEach((btn) => {
    btn.addEventListener("click", () => setMode(btn.dataset.mode));
  });
  document.querySelectorAll("[data-demo]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      clearUploadError();
      const key = btn.dataset.demo;
      const company = typeof DEMOS !== "undefined" ? DEMOS[key] : null;
      if (!company) {
        uploadError("That sample company is not available in this build.");
        return;
      }
      runExtract(JSON.parse(JSON.stringify(company)), `Opening ${company.name}`);
    });
  });
  document.getElementById("btn-new").addEventListener("click", () => { show("landing"); if (state.chart) state.chart.destroy(); });
  document.getElementById("brand-reset").addEventListener("click", (e) => { e.preventDefault(); show("landing"); });
  document.getElementById("brand-home").addEventListener("click", (e) => e.preventDefault());
  document.querySelectorAll(".stmt-tab").forEach((btn) => {
    btn.addEventListener("click", () => { if (state.report) renderStmt(state.report, btn.dataset.stmt); });
  });
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    const term = e.target.closest && e.target.closest(".term");
    if (!term) return;
    e.preventDefault();
    term.click();
  });

  document.body.dataset.mode = "investor";

  async function saveAnalysis(company) {
    if (!window.FinLensApi) return;
    try {
      await FinLensApi.save(company, state.mode);
      loadRecent();
    } catch {
      /* backend optional when on static hosting */
    }
  }

  async function loadRecent() {
    const box = document.getElementById("recent-analyses");
    const list = document.getElementById("recent-list");
    if (!box || !list || !window.FinLensApi) return;
    try {
      const data = await FinLensApi.list(8);
      const rows = data?.analyses || [];
      if (!rows.length) {
        box.hidden = true;
        return;
      }
      box.hidden = false;
      list.innerHTML = rows.map((row) => {
        const score = row.score?.total != null ? `${row.score.total}/100` : "—";
        const when = row.updatedAt ? new Date(row.updatedAt).toLocaleDateString() : "";
        const meta = [row.ticker && row.ticker !== "N/A" ? row.ticker : null, score, when].filter(Boolean).join(" · ");
        return `<li><button type="button" data-id="${row.id}"><span class="recent-name">${row.name}</span><span class="recent-meta">${meta}</span></button></li>`;
      }).join("");
      list.querySelectorAll("button[data-id]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          try {
            const full = await FinLensApi.get(btn.dataset.id);
            if (full?.company) runExtract(full.company, `Opening ${full.name}`);
          } catch (err) {
            uploadError(err.message || "Could not open that saved analysis.");
          }
        });
      });
    } catch {
      box.hidden = true;
    }
  }

  window.FinLens = {
    getReport: () => state.report,
    getMode: () => state.mode,
    setMode,
    openCompany: (company, title) => {
      clearUploadError();
      runExtract(JSON.parse(JSON.stringify(company)), title || `Opening ${company.name}`);
    }
  };

  const params = new URLSearchParams(location.search);
  if (params.get("mode") === "analyst") setMode("analyst");
  loadRecent();
})();
