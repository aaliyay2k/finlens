# FinLens

Turn raw financial statements into insight you can act on. Upload a company's annual or quarterly numbers and FinLens explains its health, trends, alerts and peer gaps — in English, not jargon.

FinLens is a static web app. No build step, no server, no API keys.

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

Handy URL parameters: `?demo=aurelia`, `?demo=sagar`, `?mode=analyst`.

## Deploy it

Because it's a static site, any static host works.

- **GitHub Pages** — push this repo to GitHub, then set *Settings → Pages → Source* to **GitHub Actions**. The included workflow at `.github/workflows/pages.yml` publishes on every push to `main`.
- **Netlify** — drop the folder at [app.netlify.com/drop](https://app.netlify.com/drop), or connect the repo; `netlify.toml` is already configured.
- **Vercel** — import the repo and accept the defaults (no framework, no build command).

## Loading your own statements

Drop a CSV or JSON file on the landing page. `sample.csv` is the template — download it from the app with "Download CSV template".

CSV columns (only `Period` and `Revenue` are required; anything missing is estimated):

`Company, Ticker, Industry, Period, Revenue, COGS, OperatingProfit, NetProfit, Interest, Cash, Receivables, Inventory, CurrentAssets, TotalAssets, CurrentLiabilities, TotalDebt, Equity, OperatingCF, InvestingCF, FinancingCF, Capex`

One row per reporting period, oldest first. Figures in ₹ crore. PDFs are accepted as a demo extraction only.

## Layout

| File | Purpose |
| --- | --- |
| `index.html` | Markup for the landing, extraction and report views |
| `css/styles.css` | Theme and layout |
| `js/data.js` | Industry benchmarks and the two demo companies |
| `js/engine.js` | Ratios, alert rules, scoring, peer maths, statement tables, file parsing |
| `js/learn.js` | Term knowledge base and statement walkthroughs |
| `js/chat.js` | Chatbot: intent matching, answers, term explainer, selection pill |
| `js/app.js` | Rendering, charts, modes, uploads |
| `_verify.js` | `node _verify.js` checks every glossary entry and walkthrough against the demo data |

FinLens presents extracted figures and investigation signals. It is not investment advice.
