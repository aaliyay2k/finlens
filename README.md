# FinLens

Turn raw financial statements into insight you can act on. Upload a company's annual or quarterly numbers and FinLens explains its health, trends, alerts and peer gaps — in English, not jargon.

FinLens is a static web app (HTML/CSS/JS). An optional Express backend can save analyses and serve the same scoring/chat logic over HTTP.

## What it does

- **Financial health** — revenue and profit growth, margins, liquidity, debt, cash flow, ROE/ROA and working capital, each scored and explained.
- **Trend analysis** — not "Revenue: ₹627 Cr" but "sales rose 15% a year while profit rose 5%", and what that gap implies.
- **Alerts** — signals worth investigating: cash falling while sales rise, receivables outpacing revenue, debt up while profit stalls, inventory building faster than sales.
- **Peer comparison** — company against its industry average, with a plain-English reason for each gap.
- **Two reading modes** — *Investor* explains it without assuming a finance background; *Analyst* adds full ratios, statements and trend math.
- **Ask FinLens** — a chatbot that answers from the open company's actual figures, and clears doubts about any line in the statements.

## Clearing a doubt

Anything dotted in the report is explainable. Tap a statement line (say *Equity*), a health-card heading, or a peer metric and the chatbot opens with a plain-English definition, the formula, an everyday analogy, what to watch for, an exam note, and this company's own figure.

You can also select any words in the report and press the **Explain** button that appears, or just type the question — "I don't understand shareholders' equity" works. Ask "read the balance sheet with me" for a step-by-step walkthrough of the open company's statement, or "glossary" for every term FinLens knows.

The chatbot is deterministic: every number it quotes is computed from the statements you loaded, so it can't invent figures.

## Run it locally

Open `index.html` directly, or serve the folder to avoid browser file restrictions:

```bash
python -m http.server 8000
# then open http://localhost:8000
```

Handy URL parameter: `?mode=analyst`.

### Optional backend

To persist analyses and expose a chat/analyze API (file store by default, MongoDB if you set `MONGODB_URI`):

```bash
cd backend
npm install
npm run dev
# open http://localhost:8788/
```

Details: [backend/README.md](backend/README.md).

## Deploy it

### App + API (Render) — recommended

The Express backend serves the site and API together.

1. Push this repo to GitHub (already linked as `aaliyay2k/finlens`).
2. On [Render](https://render.com): **New → Blueprint** → select this repo (uses `render.yaml`), or **New → Web Service** with:
   - **Root directory:** `backend`
   - **Build:** `npm install`
   - **Start:** `npm start`
3. Live app + API: [https://finlens-ffdc.onrender.com](https://finlens-ffdc.onrender.com)

GitHub Pages at https://aaliyay2k.github.io/finlens/ keeps working for the UI and calls the Render API when available.

Optional: set `MONGODB_URI` on Render so saved analyses survive restarts (file store is wiped on free-tier redeploys).

### Static-only hosts

Because the frontend is static, any static host still works for UI-only use:

- **GitHub Pages** — push this repo to GitHub, then set *Settings → Pages → Source* to **GitHub Actions**. The included workflow at `.github/workflows/pages.yml` publishes on every push to `main`.
- **Netlify** — drop the folder at [app.netlify.com/drop](https://app.netlify.com/drop), or connect the repo; `netlify.toml` is already configured.
- **Vercel** — import the repo and accept the defaults (no framework, no build command).

## Loading your own statements

Drop a CSV, JSON or PDF file on the landing page. `sample.csv` is the template — download it from the app with "Download CSV template".

CSV columns (only `Period` and `Revenue` are required; anything missing is estimated):

`Company, Ticker, Industry, Period, Revenue, COGS, OperatingProfit, NetProfit, Interest, Cash, Receivables, Inventory, CurrentAssets, TotalAssets, CurrentLiabilities, TotalDebt, Equity, OperatingCF, InvestingCF, FinancingCF, Capex`

One row per reporting period, oldest first. Figures in ₹ crore.

### PDF statements

PDFs are read for real. `js/pdf.js` pulls the positioned text out of the file with pdf.js, rebuilds the table rows, then:

- finds the column headers (`FY24`, `2023-24`, `Mar-24`, `Q3FY25`, `Years Ended December 31, 2024`) and reverses them when the latest year is printed first;
- **BSE/NSE Regulation 33** packs: picks comparable columns from mixed 3M / YTD / year-ended grids (prefers year-ended pairs, else corresponding quarters);
- **SEC Form 10-K**: recognises Statements of Operations / Financial Position / Cash Flows, US GAAP line labels, and `(In millions, except per share data)` scaling to USD millions;
- **Fuzzy label recovery**: maps non-standard names (e.g. “Total Turnover”) to a taxonomy via Levenshtein match ≥ 85%;
- **Long-filing pre-filter**: for large PDFs, keeps cover pages plus pages near statement anchors so buried Item 8 tables are found without scanning every page into the ledger;
- **Sub-item indent filter**: indented “of which / comprising” rows are skipped so nested notes don’t distort primary balances;
- reads each figure from under its own column, so a `Note` reference column doesn't shift the row;
- handles `(1,240)` and trailing-minus negatives, `₹` / `$` symbols and dashes for nil;
- rescales `Rs. in lakhs`, `Rs. in crores`, `in millions` or `in thousands` into the display unit;
- multi-tier waterfall: text extract → OCR for sparse/scanned pages → looser fuzzy retry when too many lines would otherwise be estimated;
- derives what it can — COGS from gross profit, PAT from profit before tax less tax, EBIT from PBT plus finance costs;
- names the company from the title page and picks the closest peer group from the document text.

The header line under the company name says how many statement lines were read and how many had to be estimated, so you always know how much of the report is measured rather than inferred.

Text PDFs from exchanges and EDGAR work best. Scanned (picture) PDFs use in-browser OCR — slower, and figures can be less exact. If no statement table is found, FinLens says so plainly; use the CSV template in that case.

Parser fixtures: `node _verify_parser.js`

## Layout

| File | Purpose |
| --- | --- |
| `index.html` | Markup for the landing, extraction and report views |
| `css/styles.css` | Theme and layout |
| `js/data.js` | Industry benchmarks |
| `js/engine.js` | Ratios, alert rules, scoring, peer maths, statement tables, file parsing |
| `js/pdf.js` | PDF text extraction and statement table parsing |
| `js/learn.js` | Term knowledge base and statement walkthroughs |
| `js/chat.js` | Chatbot: intent matching, answers, term explainer, selection pill |
| `js/app.js` | Rendering, charts, modes, uploads |
| `_verify.js` | `node _verify.js` checks every glossary entry and walkthrough against the demo data |

FinLens presents extracted figures and investigation signals. It is not investment advice.
