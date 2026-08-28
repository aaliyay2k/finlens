const pctOf = (n, digits = 1) => fmt.share(n, digits);

const GLOSSARY = {
  revenue: {
    term: "Revenue",
    aka: ["sales", "turnover", "top line", "net sales", "revenue from operations"],
    where: "Income statement — the first line",
    plain: "The total value of everything the company sold during the year, before any costs are taken out.",
    formula: "Units sold × price (summed across products)",
    analogy: "If you ran a tea stall, this is every rupee customers handed you all year — not what you kept.",
    watch: "Revenue can rise while profit and cash fall. Growth only counts if it survives the journey down the statement.",
    exam: "Recognised when control of the goods or service passes to the customer, not when cash arrives. That gap is why receivables exist.",
    value: (r) => `${r.company.name} reported ${fmt.amt(last(r.company.income.revenue))} in ${last(r.company.periods)}, up from ${fmt.amt(r.company.income.revenue[0])} in ${r.company.periods[0]}.`
  },
  cogs: {
    term: "Cost of goods sold (COGS)",
    aka: ["cost of sales", "cost of materials", "direct cost"],
    where: "Income statement — right under revenue",
    plain: "What it directly cost to make or buy the things that were sold. Raw material, factory labour, power for the plant.",
    formula: "Opening stock + purchases − closing stock",
    analogy: "For the tea stall: milk, tea leaves, sugar and gas. Not the rent.",
    watch: "If COGS grows faster than revenue, the company is either paying more for inputs or discounting to sell.",
    exam: "Only costs tied to production belong here. Office salaries and marketing sit lower down as operating expenses.",
    value: (r) => {
      const rev = last(r.company.income.revenue), c = last(r.company.income.cogs);
      return `COGS is ${fmt.amt(c)}, which is ${pctOf(c / rev, 1)} of revenue — so ${pctOf(1 - c / rev, 1)} is left as gross profit.`;
    }
  },
  "gross-profit": {
    term: "Gross profit",
    aka: ["gross margin rupees", "gross income"],
    where: "Income statement",
    plain: "What's left after paying only the direct cost of making the product. It's the money available to cover everything else.",
    formula: "Revenue − COGS",
    analogy: "Sold ₹100 of tea, spent ₹60 on milk and leaves, so ₹40 is left to pay rent, staff and yourself.",
    watch: "A shrinking gross margin usually means pricing pressure or costlier inputs — and it squeezes every line below it.",
    exam: "Gross margin is the purest read on pricing power because it excludes overheads and financing choices.",
    value: (r) => `Gross profit is ${fmt.amt(last(r.company.income.revenue) - last(r.company.income.cogs))}, a gross margin of ${pctOf(last(r.ratios).grossMargin, 1)} (it was ${pctOf(r.ratios[0].grossMargin, 1)} at the start).`
  },
  "operating-profit": {
    term: "Operating profit (EBIT)",
    aka: ["ebit", "operating income", "pbit", "earnings before interest and tax"],
    where: "Income statement",
    plain: "Profit from actually running the business — after all operating costs, but before interest on loans and before tax.",
    formula: "Gross profit − operating expenses",
    analogy: "What the tea stall earned from selling tea, ignoring the loan you took to buy the cart and ignoring tax.",
    watch: "This is the fairest line for comparing two companies, because it strips out how much each one borrowed.",
    exam: "EBIT is the numerator in interest cover and in return on capital employed. Know it cold.",
    value: (r) => `Operating profit is ${fmt.amt(last(r.company.income.operatingProfit))} — an EBIT margin of ${pctOf(last(r.ratios).opMargin, 1)} versus ${pctOf(r.ratios[0].opMargin, 1)} earlier.`
  },
  interest: {
    term: "Interest (finance cost)",
    aka: ["finance cost", "interest expense", "borrowing cost"],
    where: "Income statement",
    plain: "The rent the company pays on money it borrowed.",
    formula: "Roughly: average debt × interest rate",
    analogy: "The EMI's interest portion on the loan for your cart. It's owed whether or not you had a good year.",
    watch: "Interest is a fixed obligation. When it climbs while operating profit stalls, a bad year turns dangerous quickly.",
    exam: "Interest sits below EBIT because it reflects financing decisions, not operating performance.",
    value: (r) => `Interest is ${fmt.amt(last(r.company.income.interest))} a year, and operating profit covers it ${fmt.x(last(r.ratios).interestCover)} over (it was ${fmt.x(r.ratios[0].interestCover)}).`
  },
  "net-profit": {
    term: "Net profit (PAT)",
    aka: ["pat", "profit after tax", "bottom line", "net income", "net earnings"],
    where: "Income statement — the last line",
    plain: "What's finally left for the owners after every cost, including interest and tax.",
    formula: "Operating profit − interest − tax",
    analogy: "The money you can actually take home from the tea stall after paying everyone, including the bank and the government.",
    watch: "Profit is an opinion until cash confirms it. Always read net profit next to operating cash flow.",
    exam: "PAT drives EPS and ROE. But it includes one-off items, so check whether this year's number repeats.",
    value: (r) => `Net profit is ${fmt.amt(last(r.company.income.netProfit))}, a net margin of ${pctOf(last(r.ratios).netMargin, 1)}. Operating cash flow the same year was ${fmt.amt(last(r.company.cashflow.operating))}.`
  },
  cash: {
    term: "Cash and equivalents",
    aka: ["cash balance", "cash and bank", "liquid funds"],
    where: "Balance sheet — current assets",
    plain: "Money the company can spend today: bank balances and things that turn into cash within about three months.",
    formula: "Opening cash + net cash from operations, investing and financing",
    analogy: "The balance in your wallet and bank account right now.",
    watch: "Falling cash isn't automatically bad — it may be funding a new plant. Check the cash flow statement to see where it went.",
    exam: "Cash is a stock (a point in time); cash flow is a flow (over a period). Exams love that distinction.",
    value: (r) => `Cash stands at ${fmt.amt(last(r.company.balance.cash))}, from ${fmt.amt(r.company.balance.cash[0])} at the start of the window.`
  },
  receivables: {
    term: "Trade receivables (debtors)",
    aka: ["debtors", "accounts receivable", "sundry debtors", "trade debtors"],
    where: "Balance sheet — current assets",
    plain: "Sales the company has already booked as revenue but hasn't been paid for yet. Money customers still owe.",
    formula: "Days outstanding: (Receivables ÷ Revenue) × 365",
    analogy: "You served tea to an office on credit. It counts as a sale, but the cash is still with them.",
    watch: "If receivables grow much faster than sales, the company is either selling to weaker customers or struggling to collect.",
    exam: "Rising receivable days with rising revenue is the classic revenue-quality red flag examiners expect you to spot.",
    value: (r) => {
      const rec = last(r.company.balance.receivables), rev = last(r.company.income.revenue);
      return `Receivables are ${fmt.amt(rec)} — about ${Math.round((rec / rev) * 365)} days of sales, versus ${Math.round((r.company.balance.receivables[0] / r.company.income.revenue[0]) * 365)} days earlier.`;
    }
  },
  inventory: {
    term: "Inventory (stock)",
    aka: ["stock", "stock in trade", "closing stock", "inventories"],
    where: "Balance sheet — current assets",
    plain: "Goods sitting unsold: raw material, half-finished production, and finished product in the warehouse.",
    formula: "Days: (Inventory ÷ COGS) × 365",
    analogy: "Packets of tea leaves stacked in the back that no customer has bought yet.",
    watch: "Inventory growing faster than sales ties up cash, and old stock often has to be discounted later.",
    exam: "Inventory is excluded from the quick ratio precisely because it can be slow or costly to convert into cash.",
    value: (r) => {
      const inv = last(r.company.balance.inventory), cogs = last(r.company.income.cogs);
      return `Inventory is ${fmt.amt(inv)} — roughly ${Math.round((inv / cogs) * 365)} days of cost of sales.`;
    }
  },
  "current-assets": {
    term: "Current assets",
    aka: ["short term assets"],
    where: "Balance sheet",
    plain: "Everything the company expects to turn into cash within a year: cash itself, money owed by customers, and stock.",
    formula: "Cash + receivables + inventory + other short-term assets",
    analogy: "Your wallet, the money friends owe you this month, and goods you'll sell soon.",
    watch: "Compare this against current liabilities. That comparison is what liquidity means.",
    exam: "The one-year rule is what makes an asset 'current'. Anything longer is non-current.",
    value: (r) => `Current assets total ${fmt.amt(last(r.company.balance.currentAssets))} against ${fmt.amt(last(r.company.balance.currentLiabilities))} of current liabilities.`
  },
  "total-assets": {
    term: "Total assets",
    aka: ["balance sheet size", "asset base"],
    where: "Balance sheet",
    plain: "Everything the company owns or controls — factories, machines, stock, receivables and cash.",
    formula: "Current assets + non-current assets (and it equals equity + liabilities)",
    analogy: "Your cart, your stock, and your cash added together.",
    watch: "Assets growing much faster than revenue means each rupee invested is producing less. Watch asset turnover.",
    exam: "Assets = Equity + Liabilities. That identity is why it's called a balance sheet.",
    value: (r) => `Total assets are ${fmt.amt(last(r.company.balance.totalAssets))}, generating ${fmt.amt(last(r.company.income.revenue))} of revenue — an asset turnover of ${(last(r.company.income.revenue) / last(r.company.balance.totalAssets)).toFixed(2)}x.`
  },
  "current-liabilities": {
    term: "Current liabilities",
    aka: ["short term liabilities", "creditors", "payables", "trade payables"],
    where: "Balance sheet",
    plain: "Bills the company must settle within a year: suppliers, short-term loans, taxes due.",
    formula: "Payables + short-term borrowings + other dues within a year",
    analogy: "The rent, the supplier's bill and the credit card payment all due this month.",
    watch: "When these grow faster than current assets, the safety margin on near-term payments thins out.",
    exam: "Stretching payables flatters cash flow temporarily. Look at payable days before praising a cash improvement.",
    value: (r) => `Current liabilities are ${fmt.amt(last(r.company.balance.currentLiabilities))}, up from ${fmt.amt(r.company.balance.currentLiabilities[0])}.`
  },
  "total-debt": {
    term: "Total debt (borrowings)",
    aka: ["debt", "borrowings", "loans", "loan funds"],
    where: "Balance sheet — liabilities",
    plain: "All the money the company has borrowed and must repay, short-term and long-term together.",
    formula: "Short-term borrowings + long-term borrowings",
    analogy: "Every loan against your cart, added up.",
    watch: "Debt itself isn't bad — it's cheap fuel for growth. It becomes bad when profits don't grow with it.",
    exam: "Distinguish gross debt from net debt (gross debt − cash). Both appear in exam ratios.",
    value: (r) => `Total debt is ${fmt.amt(last(r.company.balance.totalDebt))} versus ${fmt.amt(r.company.balance.totalDebt[0])} earlier. Net of cash, that's ${fmt.amt(last(r.company.balance.totalDebt) - last(r.company.balance.cash))}.`
  },
  equity: {
    term: "Shareholders' equity",
    aka: [
      "equity", "shareholder equity", "shareholders equity", "stakeholders equity",
      "stakeholder equity", "share holders equity", "net worth", "owners equity",
      "owner's equity", "book value", "shareholders funds", "share capital and reserves"
    ],
    where: "Balance sheet — the funding side",
    plain: "The owners' share of the company. If you sold everything the company owns and paid off every debt, this is what would be left for shareholders.",
    formula: "Total assets − total liabilities  (also: share capital + accumulated reserves)",
    analogy: "Your flat is worth ₹50 lakh and the home loan outstanding is ₹30 lakh, so your equity in it is ₹20 lakh. The company version is exactly the same idea.",
    watch: "Equity grows quietly each year through retained profit. If it stops growing while assets do, the company is funding itself with debt instead.",
    exam: "It's called a residual claim: shareholders are paid last, after every lender. That's precisely why they demand a higher return — and why ROE is measured against this number.",
    value: (r) => {
      const eq = last(r.company.balance.equity);
      return `Equity is ${fmt.amt(eq)} (from ${fmt.amt(r.company.balance.equity[0])}). Against total assets of ${fmt.amt(last(r.company.balance.totalAssets))}, owners fund ${pctOf(eq / last(r.company.balance.totalAssets), 0)} of the business and lenders the rest. Net profit of ${fmt.amt(last(r.company.income.netProfit))} on that equity is an ROE of ${pctOf(last(r.ratios).roe, 1)}.`;
    }
  },
  ocf: {
    term: "Operating cash flow (OCF)",
    aka: ["cash from operations", "operating cash", "cfo", "cash flow from operations"],
    where: "Cash flow statement — first section",
    plain: "Actual cash the core business brought in this year, after paying for day-to-day running. The reality check on reported profit.",
    formula: "Net profit + non-cash charges (like depreciation) − increase in working capital",
    analogy: "Cash that genuinely landed in the tea stall's tin box — not sales you made on credit.",
    watch: "Healthy companies convert most of their profit into operating cash. A persistent gap means profit is being tied up in receivables or stock.",
    exam: "Profit is an accounting result; OCF is a cash result. Comparing them (OCF ÷ PAT) is the standard earnings-quality test.",
    value: (r) => {
      const ocf = last(r.company.cashflow.operating), pat = last(r.company.income.netProfit);
      return `OCF is ${fmt.amt(ocf)} against net profit of ${fmt.amt(pat)} — a conversion of ${(ocf / pat).toFixed(2)}x. It was ${fmt.amt(r.company.cashflow.operating[0])} at the start of the window.`;
    }
  },
  icf: {
    term: "Investing cash flow",
    aka: ["cash from investing", "cfi", "investing activities"],
    where: "Cash flow statement — second section",
    plain: "Cash spent on building the future, or received from selling assets. Usually negative for a growing company.",
    formula: "Asset sales − capital expenditure − investments made",
    analogy: "Buying a second tea cart. Money leaves now so more can come in later.",
    watch: "Negative investing cash flow is normal and often healthy. The question is whether that spending later shows up as revenue.",
    exam: "Heavy capex funded by debt rather than operating cash is a sustainability question worth flagging.",
    value: (r) => `Investing cash flow is ${fmt.amt(last(r.company.cashflow.investing))}, with capital expenditure of ${fmt.amt(last(r.company.cashflow.capex))}.`
  },
  "fcf-fin": {
    term: "Financing cash flow",
    aka: ["cash from financing", "cff", "financing activities"],
    where: "Cash flow statement — third section",
    plain: "Cash raised from lenders and shareholders, minus what was repaid to them as loan repayments or dividends.",
    formula: "Borrowings raised − repayments − dividends + share issues",
    analogy: "Taking a fresh loan for the cart (cash in) or paying an instalment (cash out).",
    watch: "If operating cash is falling while financing cash is positive, the business is increasingly running on borrowed money.",
    exam: "Read the three sections together. The pattern across them tells the story, not any single one.",
    value: (r) => `Financing cash flow is ${fmt.amt(last(r.company.cashflow.financing))}, while operating cash flow is ${fmt.amt(last(r.company.cashflow.operating))}.`
  },
  capex: {
    term: "Capital expenditure (capex)",
    aka: ["capital expenditure", "capex spend", "fixed asset purchase", "ppe purchase"],
    where: "Cash flow statement — investing section",
    plain: "Money spent on long-lived assets: land, buildings, plant and machinery.",
    formula: "Purchases of property, plant and equipment",
    analogy: "Buying the cart itself, not the milk you use daily.",
    watch: "Capex should eventually raise revenue or margins. If spending rises for years with no payoff, ask why.",
    exam: "Capex is capitalised on the balance sheet and expensed slowly as depreciation — that's why it hits cash flow before it hits profit.",
    value: (r) => `Capex is ${fmt.amt(last(r.company.cashflow.capex))} — that's ${pctOf(last(r.company.cashflow.capex) / last(r.company.income.revenue), 1)} of revenue.`
  },
  fcf: {
    term: "Free cash flow (FCF)",
    aka: ["free cash", "fcf"],
    where: "Derived from the cash flow statement",
    plain: "Cash left over after running the business and paying for its asset needs. This is what can repay debt or reward shareholders.",
    formula: "Operating cash flow − capital expenditure",
    analogy: "What's in the tin box after restocking milk and setting aside money to repair the cart.",
    watch: "Negative FCF for several years means growth is being funded from outside — usually debt.",
    exam: "FCF is the basis of valuation models, because dividends and debt repayment can only come from real surplus cash.",
    value: (r) => `Free cash flow is ${fmt.amt(last(r.ratios).fcf)} — operating cash of ${fmt.amt(last(r.company.cashflow.operating))} minus capex of ${fmt.amt(last(r.company.cashflow.capex))}.`
  },
  "working-capital": {
    term: "Working capital",
    aka: ["net working capital", "nwc"],
    where: "Derived from the balance sheet",
    plain: "The cushion between what's coming in soon and what must be paid soon. It's the money tied up in running daily operations.",
    formula: "Current assets − current liabilities",
    analogy: "The float you need in the tin box to keep the stall open, before any profit.",
    watch: "Growth eats working capital: more sales means more stock and more receivables. That's why fast growth can starve a company of cash.",
    exam: "An increase in working capital is a cash outflow in the cash flow statement. Get the sign right.",
    value: (r) => `Working capital is ${fmt.amt(last(r.ratios).wc)}, versus ${fmt.amt(r.ratios[0].wc)} at the start.`
  },
  "current-ratio": {
    term: "Current ratio",
    aka: ["liquidity ratio", "liquidity"],
    where: "Ratio — liquidity",
    plain: "How many rupees of short-term assets the company has for every ₹1 it must pay within a year.",
    formula: "Current assets ÷ current liabilities",
    analogy: "You owe ₹1,000 this month and hold ₹1,500 you can access. Your current ratio is 1.5.",
    watch: "Around 1.5 is comfortable for most industries. Below 1 means near-term dues exceed near-term resources.",
    exam: "A very high ratio isn't automatically good — it can mean idle cash or bloated inventory.",
    value: (r) => `The current ratio is ${fmt.x(last(r.ratios).currentRatio)} — ${fmt.sym()}${last(r.ratios).currentRatio.toFixed(2)} of current assets per ${fmt.sym()}1 of short-term dues, down from ${fmt.sym()}${r.ratios[0].currentRatio.toFixed(2)}. The industry average is ${fmt.x(r.industry.currentRatio)}.`
  },
  "quick-ratio": {
    term: "Quick ratio (acid test)",
    aka: ["acid test", "acid test ratio", "quick assets ratio"],
    where: "Ratio — liquidity",
    plain: "The current ratio's stricter cousin: it ignores inventory, because unsold stock may not convert to cash quickly.",
    formula: "(Current assets − inventory) ÷ current liabilities",
    analogy: "Counting only your cash and what people owe you — not the goods still on the shelf.",
    watch: "A big gap between current and quick ratio tells you liquidity depends heavily on selling stock.",
    exam: "Also called the acid test. Know both names and why inventory is excluded.",
    value: (r) => `The quick ratio is ${fmt.x(last(r.ratios).quickRatio)} against a current ratio of ${fmt.x(last(r.ratios).currentRatio)} — the difference is inventory of ${fmt.amt(last(r.company.balance.inventory))}.`
  },
  "debt-equity": {
    term: "Debt-to-equity (D/E)",
    aka: ["debt equity ratio", "debt to equity", "de ratio", "d/e", "debt/equity", "leverage", "gearing"],
    where: "Ratio — leverage",
    plain: "How much the company has borrowed for every ₹1 the owners have put in. A measure of how leveraged the business is.",
    formula: "Total debt ÷ shareholders' equity",
    analogy: "A ₹30 lakh loan against ₹20 lakh of your own money in the flat is a D/E of 1.5.",
    watch: "Higher leverage magnifies both good and bad years. Read it alongside interest cover, which shows whether the debt is affordable.",
    exam: "Leverage inflates ROE without improving the business. Always check whether a strong ROE is earned or borrowed.",
    value: (r) => `D/E is ${fmt.x(last(r.ratios).de)} versus ${fmt.x(r.ratios[0].de)} earlier, against an industry average of ${fmt.x(r.industry.de)}.`
  },
  "interest-cover": {
    term: "Interest coverage",
    aka: ["interest cover", "times interest earned", "icr"],
    where: "Ratio — leverage",
    plain: "How many times over the company's operating profit could pay its interest bill. A safety margin on its borrowing.",
    formula: "Operating profit (EBIT) ÷ interest expense",
    analogy: "You earn ₹50,000 a month and the loan interest is ₹10,000, so you cover it 5 times over.",
    watch: "Above about 3x is generally comfortable. Below 1.5x, a single weak year can mean trouble paying lenders.",
    exam: "This is the affordability test for debt, where D/E is only the size test. Examiners want both.",
    value: (r) => `Interest cover is ${fmt.x(last(r.ratios).interestCover)}, down from ${fmt.x(r.ratios[0].interestCover)} — operating profit of ${fmt.amt(last(r.company.income.operatingProfit))} against interest of ${fmt.amt(last(r.company.income.interest))}.`
  },
  "gross-margin": {
    term: "Gross margin",
    aka: ["gross profit margin", "gp margin"],
    where: "Ratio — profitability",
    plain: "The share of each sales rupee left after direct production costs.",
    formula: "(Revenue − COGS) ÷ Revenue",
    analogy: "₹40 left from every ₹100 of tea sold, before rent and staff.",
    watch: "This is the first place cost inflation or price discounting shows up.",
    exam: "Compare only within an industry — a software firm and a steel mill are not comparable here.",
    value: (r) => `Gross margin is ${pctOf(last(r.ratios).grossMargin, 1)}, versus ${pctOf(r.ratios[0].grossMargin, 1)} at the start.`
  },
  "op-margin": {
    term: "Operating margin",
    aka: ["ebit margin", "operating profit margin"],
    where: "Ratio — profitability",
    plain: "Profit from operations as a share of sales, before interest and tax.",
    formula: "Operating profit ÷ revenue",
    analogy: "Of every ₹100 of tea sold, what the stall itself earned before loan and tax.",
    watch: "If revenue grows but this margin falls, the company is buying growth rather than earning it.",
    exam: "The cleanest cross-company profitability comparison, since it ignores capital structure.",
    value: (r) => `Operating margin is ${pctOf(last(r.ratios).opMargin, 1)} against an industry average of ${pctOf(r.industry.opMargin, 1)}.`
  },
  "net-margin": {
    term: "Net margin",
    aka: ["net profit margin", "pat margin", "margins", "profit margin"],
    where: "Ratio — profitability",
    plain: "How much of every ₹100 of sales survives all the way to final profit.",
    formula: "Net profit ÷ revenue",
    analogy: "₹8 kept from every ₹100 of tea sold, after absolutely everything.",
    watch: "A thin net margin with a healthy gross margin points to heavy interest or overhead costs.",
    exam: "Decompose it: net margin = operating margin − the drag from interest and tax. Know where the leak is.",
    value: (r) => `Net margin is ${pctOf(last(r.ratios).netMargin, 1)} — ₹${(last(r.ratios).netMargin * 100).toFixed(1)} of profit per ₹100 of sales — versus an industry ${pctOf(r.industry.netMargin, 1)}.`
  },
  roe: {
    term: "Return on equity (ROE)",
    aka: ["return on equity", "roe percent", "return on net worth"],
    where: "Ratio — returns",
    plain: "The return the company earned on the owners' money. If you own shares, this is your capital's productivity.",
    formula: "Net profit ÷ shareholders' equity",
    analogy: "You put in ₹100 of your own money and the business earned ₹15 this year. That's a 15% ROE.",
    watch: "A high ROE built on heavy debt is fragile. Check D/E before admiring the number.",
    exam: "DuPont: ROE = net margin × asset turnover × equity multiplier. Learn to say which of the three is driving a change.",
    value: (r) => {
      const rt = last(r.ratios), c = r.company;
      return `ROE is ${pctOf(rt.roe, 1)} against an industry ${pctOf(r.industry.roe, 1)}. Broken down: net margin ${pctOf(rt.netMargin, 1)} × asset turnover ${(last(c.income.revenue) / last(c.balance.totalAssets)).toFixed(2)} × leverage ${(last(c.balance.totalAssets) / last(c.balance.equity)).toFixed(2)}.`;
    }
  },
  roa: {
    term: "Return on assets (ROA)",
    aka: ["return on assets", "roa percent"],
    where: "Ratio — returns",
    plain: "How much profit the company squeezes out of everything it owns, regardless of who funded it.",
    formula: "Net profit ÷ total assets",
    analogy: "Profit earned per rupee of cart, stock and cash combined.",
    watch: "ROA ignores how assets were financed, so unlike ROE it can't be flattered by borrowing.",
    exam: "The gap between ROE and ROA is essentially the leverage effect. That comparison is a common exam question.",
    value: (r) => `ROA is ${pctOf(last(r.ratios).roa, 1)} versus an industry ${pctOf(r.industry.roa, 1)}. ROE is ${pctOf(last(r.ratios).roe, 1)}, and the gap between them comes from debt.`
  },
  cagr: {
    term: "CAGR",
    aka: ["compound annual growth rate", "compounded growth", "annual growth rate"],
    where: "Trend measure",
    plain: "The steady yearly growth rate that would take you from the first year's figure to the last one.",
    formula: "(End ÷ Start)^(1 ÷ years) − 1",
    analogy: "Sales went ₹100 to ₹150 over 3 years. That's about 14% a year compounded, not 50% a year.",
    watch: "CAGR hides volatility. Two companies with identical CAGR can have wildly different year-to-year paths.",
    exam: "Use CAGR for multi-year trends and year-on-year for the latest change. Don't mix them up.",
    value: (r) => {
      const y = yearsSpan(r.company.periods);
      return `Revenue CAGR over ${y} years is ${fmt.pct(cagr(r.company.income.revenue[0], last(r.company.income.revenue), y), 1)} while net profit CAGR is ${fmt.pct(cagr(r.company.income.netProfit[0], last(r.company.income.netProfit), y), 1)}.`;
    }
  },
  "common-size": {
    term: "Common-size analysis",
    aka: ["common size", "vertical analysis", "percentage of sales"],
    where: "Statement technique",
    plain: "Restating every line as a percentage of a base — revenue for the income statement, total assets for the balance sheet.",
    formula: "Line item ÷ base line",
    analogy: "Instead of rupees, ask: of every ₹100 of sales, where did each rupee go?",
    watch: "It makes a small company comparable to a giant, and makes cost creep obvious.",
    exam: "Vertical analysis compares within one year; horizontal analysis compares across years. Know both terms.",
    value: (r) => `Here, COGS is ${pctOf(last(r.company.income.cogs) / last(r.company.income.revenue), 1)} of revenue and net profit is ${pctOf(last(r.ratios).netMargin, 1)}.`
  },
  "ocf-margin": {
    term: "Operating cash flow margin",
    aka: ["ocf margin", "cash margin", "cash conversion"],
    where: "Ratio — cash",
    plain: "How much hard cash each rupee of sales actually generates.",
    formula: "Operating cash flow ÷ revenue",
    analogy: "Of every ₹100 billed, how much reached the tin box.",
    watch: "Compare against net margin. If cash margin is far lower, working capital is swallowing the profit.",
    exam: "A useful bridge between the income statement and the cash flow statement.",
    value: (r) => `OCF margin is ${pctOf(last(r.ratios).ocfMargin, 1)} against a net margin of ${pctOf(last(r.ratios).netMargin, 1)} and an industry OCF margin of ${pctOf(r.industry.ocfMargin, 1)}.`
  }
};

const TERM_BY_LABEL = {
  "Revenue": "revenue",
  "COGS": "cogs",
  "Gross profit": "gross-profit",
  "Operating profit": "operating-profit",
  "Interest": "interest",
  "Net profit": "net-profit",
  "Cash": "cash",
  "Receivables": "receivables",
  "Inventory": "inventory",
  "Current assets": "current-assets",
  "Total assets": "total-assets",
  "Current liabilities": "current-liabilities",
  "Total debt": "total-debt",
  "Equity": "equity",
  "Operating cash flow": "ocf",
  "Investing cash flow": "icf",
  "Financing cash flow": "fcf-fin",
  "Capital expenditure": "capex",
  "Free cash flow": "fcf",
  "Gross margin": "gross-margin",
  "EBIT margin": "op-margin",
  "Operating margin": "op-margin",
  "Net margin": "net-margin",
  "Current ratio": "current-ratio",
  "Quick ratio": "quick-ratio",
  "Debt / equity": "debt-equity",
  "Interest cover": "interest-cover",
  "ROE": "roe",
  "ROA": "roa",
  "OCF margin": "ocf-margin",
  "Revenue growth": "cagr",
  "Profit growth": "net-profit",
  "Margins": "net-margin",
  "Liquidity": "current-ratio",
  "Debt": "debt-equity",
  "Cash flow": "ocf",
  "ROE / ROA": "roe",
  "Working capital": "working-capital"
};

function termFor(label) {
  return TERM_BY_LABEL[label] || null;
}

function normalizeTerm(s) {
  return String(s)
    .toLowerCase()
    .replace(/['’`]/g, "")
    .replace(/[^a-z0-9 /]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function findTerm(query) {
  const hits = findTerms(query);
  return hits.length ? hits[0] : null;
}

function findTerms(query) {
  if (!query) return [];
  const q = normalizeTerm(query);
  if (!q) return [];
  if (GLOSSARY[q]) return [q];

  const hits = [];
  for (const [key, entry] of Object.entries(GLOSSARY)) {
    const names = [entry.term.toLowerCase(), key.replace(/-/g, " "), ...(entry.aka || [])];
    let best = 0;
    for (const name of names) {
      const n = normalizeTerm(name);
      if (!n || n.length < 3) continue;
      if (q === n) return [key];
      if (q.includes(n)) best = Math.max(best, n.length);
    }
    if (best >= 4) hits.push({ key, n: best });
  }
  hits.sort((a, b) => b.n - a.n);
  const seen = new Set();
  const out = [];
  for (const h of hits) {
    if (seen.has(h.key)) continue;
    if (out.some((k) => k !== h.key && (GLOSSARY[k].term + " " + (GLOSSARY[k].aka || []).join(" ")).toLowerCase().includes(h.key.replace(/-/g, " ")))) {
      continue;
    }
    seen.add(h.key);
    out.push(h.key);
  }
  return out;
}

function guidedReading(report) {
  const c = report.company;
  const r = report.ratios;
  const latest = last(r);
  const p = last(c.periods);
  const y = yearsSpan(c.periods);

  return {
    income: {
      title: "How to read this income statement",
      intro: `Work top to bottom. Each line takes a bite out of the one above it, and the survivors tell you how much of ${p}'s selling actually turned into profit.`,
      steps: [
        {
          step: "Start at the top line",
          term: "revenue",
          body: `Revenue is ${fmt.amt(last(c.income.revenue))}. That's everything sold in ${p}. Over ${y} years it grew about ${fmt.pct(cagr(c.income.revenue[0], last(c.income.revenue), y))} a year. Note the number, then stop admiring it — nothing here is profit yet.`
        },
        {
          step: "Subtract the direct cost of making it",
          term: "cogs",
          body: `COGS of ${fmt.amt(last(c.income.cogs))} leaves a gross profit of ${fmt.amt(last(c.income.revenue) - last(c.income.cogs))}, a gross margin of ${pctOf(latest.grossMargin, 1)}. Ask: is this margin holding up? Here it moved from ${pctOf(r[0].grossMargin, 1)} to ${pctOf(latest.grossMargin, 1)}.`
        },
        {
          step: "Take out the cost of running the business",
          term: "operating-profit",
          body: `Operating profit is ${fmt.amt(last(c.income.operatingProfit))}, an EBIT margin of ${pctOf(latest.opMargin, 1)}. This is the honest measure of the business itself, before any effect of borrowing or tax.`
        },
        {
          step: "Pay the lenders",
          term: "interest",
          body: `Interest of ${fmt.amt(last(c.income.interest))} is deducted next. Operating profit covers it ${fmt.x(latest.interestCover)} over. Under about 1.5x, lenders start getting nervous.`
        },
        {
          step: "What's left belongs to owners",
          term: "net-profit",
          body: `Net profit is ${fmt.amt(last(c.income.netProfit))} — a net margin of ${pctOf(latest.netMargin, 1)}. Now compare the two growth rates: revenue grew ${fmt.pct(cagr(c.income.revenue[0], last(c.income.revenue), y))} a year, profit ${fmt.pct(cagr(c.income.netProfit[0], last(c.income.netProfit), y))}. When those diverge, the reason is always somewhere in the lines above.`
        }
      ]
    },
    balance: {
      title: "How to read this balance sheet",
      intro: `A balance sheet is a photograph on one day, not a film of the year. It has two sides that must match: what the company owns, and who funded it. Assets = Equity + Liabilities, always.`,
      steps: [
        {
          step: "See what the company owns",
          term: "total-assets",
          body: `Total assets are ${fmt.amt(last(c.balance.totalAssets))}. Of that, ${fmt.amt(last(c.balance.currentAssets))} is current — expected to become cash within a year — and the rest is long-lived things like plant and machinery.`
        },
        {
          step: "Look inside current assets",
          term: "receivables",
          body: `Cash ${fmt.amt(last(c.balance.cash))}, receivables ${fmt.amt(last(c.balance.receivables))}, inventory ${fmt.amt(last(c.balance.inventory))}. Receivables are sales already booked but not yet collected — about ${Math.round((last(c.balance.receivables) / last(c.income.revenue)) * 365)} days of sales here. Rising days is a warning.`
        },
        {
          step: "See what it owes soon",
          term: "current-liabilities",
          body: `Current liabilities are ${fmt.amt(last(c.balance.currentLiabilities))}. Compare with current assets of ${fmt.amt(last(c.balance.currentAssets))}: that ratio is ${fmt.x(latest.currentRatio)}, meaning ${fmt.sym()}${latest.currentRatio.toFixed(2)} available for every ${fmt.sym()}1 due soon.`
        },
        {
          step: "Separate lenders from owners",
          term: "equity",
          body: `Two groups funded these assets. Lenders provided debt of ${fmt.amt(last(c.balance.totalDebt))}. Owners hold equity of ${fmt.amt(last(c.balance.equity))} — the residual after every liability. Owners fund ${pctOf(last(c.balance.equity) / last(c.balance.totalAssets), 0)} of the business here.`
        },
        {
          step: "Judge the balance between them",
          term: "debt-equity",
          body: `Debt ÷ equity is ${fmt.x(latest.de)} (industry ${fmt.x(report.industry.de)}). Then check affordability, not just size: interest cover is ${fmt.x(latest.interestCover)}. Size and affordability are two different questions.`
        },
        {
          step: "Finish with the cushion",
          term: "working-capital",
          body: `Working capital — current assets minus current liabilities — is ${fmt.amt(latest.wc)}, from ${fmt.amt(r[0].wc)} earlier. This is the money locked into simply keeping operations running.`
        }
      ]
    },
    cash: {
      title: "How to read this cash flow statement",
      intro: `Profit is an opinion; cash is a fact. Three sections tell you where cash came from and went. Read them as a pattern, never one alone.`,
      steps: [
        {
          step: "Operations: did the business generate cash?",
          term: "ocf",
          body: `Operating cash flow is ${fmt.amt(last(c.cashflow.operating))} against net profit of ${fmt.amt(last(c.income.netProfit))} — a conversion of ${(last(c.cashflow.operating) / last(c.income.netProfit)).toFixed(2)}x. Healthy businesses convert most profit into cash. A gap means it's stuck in receivables or stock.`
        },
        {
          step: "Investing: what is it building?",
          term: "capex",
          body: `Investing cash flow is ${fmt.amt(last(c.cashflow.investing))}, mostly capex of ${fmt.amt(last(c.cashflow.capex))}. Negative here is normal for a growing company — the test is whether it later shows up as revenue.`
        },
        {
          step: "Financing: who is topping up the tank?",
          term: "fcf-fin",
          body: `Financing cash flow is ${fmt.amt(last(c.cashflow.financing))}. ${last(c.cashflow.financing) > 0 ? "Positive means the company took in more from lenders and shareholders than it returned — worth pairing with the debt trend." : "Negative means it repaid lenders or paid shareholders out of its own generation."}`
        },
        {
          step: "Now compute the surplus",
          term: "fcf",
          body: `Free cash flow is ${fmt.amt(latest.fcf)} — operating cash minus capex. This is what's genuinely available to repay debt or reward owners. ${latest.fcf < 0 ? "It's negative here, so growth is being funded from outside the business." : "It's positive, so the business is self-funding its asset needs."}`
        },
        {
          step: "Read the pattern together",
          term: "ocf",
          body: `Cash on the balance sheet went from ${fmt.amt(c.balance.cash[0])} to ${fmt.amt(last(c.balance.cash))}. Trace why: operations ${fmt.amt(last(c.cashflow.operating))}, investing ${fmt.amt(last(c.cashflow.investing))}, financing ${fmt.amt(last(c.cashflow.financing))}. That three-way pattern is the story examiners ask you to narrate.`
        }
      ]
    }
  };
}
