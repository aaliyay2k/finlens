const PDFJS_VERSION = "3.11.174";
const PDFJS_SRC = `https://cdn.jsdelivr.net/npm/pdfjs-dist@${PDFJS_VERSION}/build/pdf.min.js`;
const PDFJS_WORKER = `https://cdn.jsdelivr.net/npm/pdfjs-dist@${PDFJS_VERSION}/build/pdf.worker.min.js`;

let pdfjsPromise = null;

function loadPdfJs() {
  if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
  if (pdfjsPromise) return pdfjsPromise;
  pdfjsPromise = new Promise((resolve, reject) => {
    const tag = document.createElement("script");
    tag.src = PDFJS_SRC;
    tag.onload = () => {
      if (!window.pdfjsLib) return reject(new Error("PDF reader failed to start."));
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER;
      resolve(window.pdfjsLib);
    };
    tag.onerror = () => reject(new Error("The PDF reader could not be loaded — check your internet connection, or upload a CSV instead."));
    document.head.appendChild(tag);
  });
  return pdfjsPromise;
}

// pdf.js hands back positioned text fragments. Group them into visual rows by
// their y coordinate, then merge fragments that sit close enough on x to be one cell.
function rowsFromTextContent(items) {
  const rows = [];
  for (const item of items) {
    if (!item.str || !item.str.trim()) continue;
    const y = item.transform[5];
    const x = item.transform[4];
    let row = rows.find((r) => Math.abs(r.y - y) <= 3.2);
    if (!row) {
      row = { y, frags: [] };
      rows.push(row);
    }
    row.frags.push({ x, width: item.width || 0, str: item.str });
  }
  rows.sort((a, b) => b.y - a.y);
  return rows.map((row) => {
    row.frags.sort((a, b) => a.x - b.x);
    const cells = [];
    for (const frag of row.frags) {
      const prev = cells[cells.length - 1];
      if (prev && frag.x - (prev.x + prev.width) < 4) {
        prev.str += frag.str;
        prev.width = frag.x + frag.width - prev.x;
      } else {
        cells.push({ x: frag.x, width: frag.width, str: frag.str });
      }
    }
    return {
      cells: cells
        .map((c) => ({ x: c.x, width: c.width, center: c.x + c.width / 2, text: c.str.trim() }))
        .filter((c) => c.text),
      text: cells.map((c) => c.str).join(" ").replace(/\s+/g, " ").trim()
    };
  }).filter((row) => row.text);
}

async function pdfRows(file) {
  const pdfjsLib = await loadPdfJs();
  const data = new Uint8Array(await file.arrayBuffer());
  const doc = await pdfjsLib.getDocument({ data, isEvalSupported: false }).promise;
  const rows = [];
  // Annual reports bury the statements deep in the file, so read most of it.
  const pages = Math.min(doc.numPages, 220);
  for (let p = 1; p <= pages; p++) {
    const page = await doc.getPage(p);
    const content = await page.getTextContent();
    rows.push(...rowsFromTextContent(content.items));
  }
  return rows;
}

const NUM_RE = /^\(?-?\s*(?:₹|rs\.?|inr)?\s*-?[\d,]+(?:\.\d+)?\s*\)?%?$/i;

function parseNumber(text) {
  if (!text) return null;
  let s = String(text).trim().replace(/^[₹]|(?:rs\.?|inr)\s*/gi, "").trim();
  if (/^[-–—]$/.test(s)) return 0;
  const negative = /^\(.*\)$/.test(s) || /^[-–—]/.test(s);
  s = s.replace(/[()]/g, "").replace(/^[-–—]/, "").replace(/[,\s]/g, "").replace(/%$/, "");
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  const v = parseFloat(s);
  if (!isFinite(v)) return null;
  return negative ? -v : v;
}

function numbersIn(row) {
  return row.cells
    .filter((c) => NUM_RE.test(c.text))
    .map((c) => ({ center: c.center, value: parseNumber(c.text) }))
    .filter((n) => n.value != null);
}

const YEAR_RE = /^(?:fy\s?['’]?\d{2,4}|20\d{2}(?:\s?[-–/]\s?\d{2,4})?|\d{2}\s?[-–/]\s?\d{2}|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[-–\s']?\d{2,4}|q[1-4]\s?fy?\s?\d{2,4})$/i;

function periodYear(label) {
  const fy = label.match(/\b(?:fy)\s?['’]?(\d{2,4})\b/i);
  if (fy) return Number(fy[1].length === 2 ? "20" + fy[1] : fy[1]);
  const range = label.match(/\b(20\d{2})\s?[-–/]\s?(\d{2,4})\b/);
  if (range) return Number(range[2].length === 2 ? "20" + range[2] : range[2]);
  const four = label.match(/\b(20\d{2})\b/);
  if (four) return Number(four[1]);
  const two = label.match(/\b(\d{2})\s?[-–/]\s?(\d{2})\b/);
  if (two) return Number("20" + two[2]);
  const mon = label.match(/[-–\s'](\d{2,4})$/);
  if (mon) return Number(mon[1].length === 2 ? "20" + mon[1] : mon[1]);
  return null;
}

// Every row that looks like a column header of reporting periods. A report can
// repeat the header on each statement, sometimes with different column positions.
function headerCandidates(rows) {
  const found = [];
  rows.forEach((row, index) => {
    const hits = row.cells.filter((c) => YEAR_RE.test(c.text.replace(/\s+/g, " ").trim()));
    if (hits.length < 2) return;
    const labels = hits.map((c) => c.text.replace(/\s+/g, " ").trim());
    if (new Set(labels).size !== labels.length) return;
    const years = labels.map(periodYear);
    const descending = years.every((y) => y != null) && years.every((y, i) => i === 0 || y < years[i - 1]);
    const centers = hits.map((c) => c.center);
    const gaps = centers.slice(1).map((c, i) => c - centers[i]);
    found.push({
      index,
      reversed: descending,
      labels: descending ? [...labels].reverse() : labels,
      centers,
      tolerance: Math.max(14, Math.min(...gaps) * 0.45)
    });
  });
  return found;
}

// A full annual report also contains ten-year highlight tables and shareholding
// grids. Rather than trusting the widest header, group headers by column count and
// keep whichever group actually yields the most statement lines.
function headerGroups(headers) {
  const byCount = new Map();
  for (const h of headers) {
    const count = h.centers.length;
    if (!byCount.has(count)) byCount.set(count, []);
    byCount.get(count).push(h);
  }
  return [...byCount.values()];
}

function detectScale(rows) {
  const head = rows.slice(0, 200).map((r) => r.text.toLowerCase()).join(" ");
  if (/\b(in\s+)?(₹|rs\.?|inr)?\s*(crores?|cr\b)/.test(head)) return { factor: 1, unit: "crore" };
  if (/\b(in\s+)?(₹|rs\.?|inr)?\s*(lakhs?|lacs?)\b/.test(head)) return { factor: 0.01, unit: "lakh" };
  if (/\b(in\s+)?(₹|rs\.?|inr)?\s*(millions?|mn)\b/.test(head)) return { factor: 0.1, unit: "million" };
  if (/\b(in\s+)?(₹|rs\.?|inr)?\s*(thousands?|'000)\b/.test(head)) return { factor: 0.0001, unit: "thousand" };
  return { factor: 1, unit: "crore" };
}

// Ordered most specific first: "total assets" must win over a bare "assets".
const FIELDS = [
  { key: "revenue", group: "income", patterns: [/revenue from operations/, /^total (revenue|income)\b/, /^net sales\b/, /^(gross )?turnover\b/, /^revenue\b/, /^sales\b/] },
  { key: "cogs", group: "income", patterns: [/cost of goods sold/, /cost of materials consumed/, /cost of (sales|revenue)/, /^raw material/, /^material (cost|consumed)/] },
  { key: "grossProfit", group: "income", patterns: [/^gross (profit|margin)\b/] },
  { key: "operatingProfit", group: "income", patterns: [/operating profit/, /\bebit\b/, /profit before interest and tax/, /^pbit\b/, /operating income/, /\bebitda\b/] },
  { key: "interest", group: "income", patterns: [/finance costs?/, /interest (expense|cost|and finance)/, /finance charges/, /^interest\b/] },
  { key: "pbt", group: "income", patterns: [/profit before tax/, /^pbt\b/] },
  { key: "tax", group: "income", patterns: [/tax expense/, /^(current )?tax\b/, /provision for tax/] },
  { key: "netProfit", group: "income", patterns: [/profit for the (year|period)/, /profit after tax/, /^net profit\b/, /^pat\b/, /net income/] },

  { key: "cash", group: "balance", patterns: [/cash and cash equivalents/, /cash & cash equivalents/, /cash and bank/, /^cash\b/] },
  { key: "receivables", group: "balance", patterns: [/trade receivables/, /accounts receivable/, /sundry debtors/, /^debtors\b/, /^receivables\b/] },
  { key: "inventory", group: "balance", patterns: [/^inventor(y|ies)\b/, /stock[- ]in[- ]trade/, /closing stock/] },
  { key: "currentAssets", group: "balance", patterns: [/total current assets/, /^current assets\b/] },
  { key: "totalAssets", group: "balance", patterns: [/total assets/] },
  { key: "currentLiabilities", group: "balance", patterns: [/total current liabilities/, /^current liabilities\b/] },
  { key: "totalDebt", group: "balance", patterns: [/total (borrowings|debt)/, /^borrowings\b/, /^long[- ]term borrowings/, /^loans? funds?\b/] },
  { key: "equity", group: "balance", patterns: [/total equity\b/, /shareholders'? (equity|funds)/, /stakeholders'? equity/, /^net worth\b/, /equity and (other )?reserves/, /^total (shareholders|share holders)/] },

  { key: "operating", group: "cashflow", patterns: [/net cash (flow )?(generated |used )?(from|in) operating/, /cash (flow|generated)? ?(from|in) operating activities/, /^operating activities\b/] },
  { key: "investing", group: "cashflow", patterns: [/net cash (flow )?(generated |used )?(from|in) investing/, /cash (flow)? ?(from|in) investing activities/, /^investing activities\b/] },
  { key: "financing", group: "cashflow", patterns: [/net cash (flow )?(generated |used )?(from|in) financing/, /cash (flow)? ?(from|in) financing activities/, /^financing activities\b/] },
  { key: "capex", group: "cashflow", patterns: [/purchase of (property|plant|fixed assets|tangible)/, /capital expenditure/, /^capex\b/, /additions to (property|fixed assets)/, /payments? for (property|fixed assets)/] }
];

function labelOf(row) {
  const stop = row.cells.findIndex((c) => NUM_RE.test(c.text));
  const cells = stop === -1 ? row.cells : row.cells.slice(0, stop);
  return cells.map((c) => c.text).join(" ")
    .toLowerCase()
    .replace(/[₹"']/g, "")
    .replace(/\s+/g, " ")
    .replace(/^[\d.\s]*[).]?\s*/, "")
    .trim();
}

// Take the number sitting under each period column. This is what keeps a note
// reference column ("Revenue  8  1,240  1,100") from shifting the whole row.
function alignedValues(row, header) {
  const nums = numbersIn(row);
  if (nums.length < header.centers.length) return null;
  const used = new Set();
  const values = [];
  for (const col of header.centers) {
    let pick = -1;
    let closest = Infinity;
    nums.forEach((n, i) => {
      if (used.has(i)) return;
      const d = Math.abs(n.center - col);
      if (d < closest) {
        closest = d;
        pick = i;
      }
    });
    if (pick === -1 || closest > header.tolerance) return null;
    used.add(pick);
    values.push(nums[pick].value);
  }
  return values;
}

// Layouts that defeat column alignment (wrapped labels, merged cells) still get
// a chance: drop leading numbers that look like note references, then read left to right.
function sequentialValues(row, count) {
  let nums = numbersIn(row);
  if (nums.length > count) {
    const extra = nums.length - count;
    const head = nums.slice(0, extra);
    const tail = nums.slice(extra);
    const tailMax = Math.max(...tail.map((n) => Math.abs(n.value)), 0);
    const looksLikeNotes = head.every((n) => Number.isInteger(n.value) && Math.abs(n.value) < 100 && Math.abs(n.value) * 8 < tailMax);
    nums = looksLikeNotes ? tail : nums.slice(0, count);
  }
  if (nums.length < count) return null;
  return nums.slice(0, count).map((n) => n.value);
}

// A header only governs the rows beneath it, until the next table starts. Reading
// a row against a header from a different table is how silent mis-parsing happens.
const MAX_BAND_ROWS = 140;

function buildBands(group, allHeaderIndices, rowCount) {
  return group.map((header) => {
    const next = allHeaderIndices.find((i) => i > header.index);
    const end = Math.min(next === undefined ? rowCount : next, header.index + 1 + MAX_BAND_ROWS);
    return { header, start: header.index + 1, end };
  });
}

function matchField(rows, labels, field, bands, count) {
  for (const pattern of field.patterns) {
    for (const band of bands) {
      for (let i = band.start; i < band.end; i++) {
        const label = labels[i];
        if (!label || label.length > 90 || !pattern.test(label)) continue;
        const values = alignedValues(rows[i], band.header) || sequentialValues(rows[i], count);
        if (!values || !values.some((v) => v !== 0)) continue;
        return { values: band.header.reversed ? [...values].reverse() : values, header: band.header };
      }
    }
  }
  return null;
}

function extractFields(rows, labels, bands, count) {
  const found = {};
  const source = {};
  for (const field of FIELDS) {
    const hit = matchField(rows, labels, field, bands, count);
    if (hit) {
      found[field.key] = hit.values;
      source[field.key] = hit.header;
    }
  }
  return { found, source };
}

// Only pick a specific peer set when the document says so; otherwise the broad
// benchmark is the honest default.
function guessIndustry(rows) {
  const text = rows.map((r) => r.text).join(" ").toLowerCase();
  if (/\b(chemical|chemicals|speciality chemical|specialty chemical|agrochem|petrochem)\b/.test(text)) return "Specialty Chemicals";
  if (/\b(fmcg|consumer goods|foods|beverage|personal care|household products|dairy)\b/.test(text)) return "FMCG";
  return "General";
}

function guessName(rows, fallback) {
  for (const row of rows.slice(0, 25)) {
    const t = row.text.trim();
    if (/\b(limited|ltd\.?|plc|inc\.?|llp|private)\b/i.test(t) && t.length <= 70) {
      return t.replace(/\s+/g, " ").replace(/[,.]$/, "");
    }
  }
  for (const row of rows.slice(0, 12)) {
    const t = row.text.trim();
    if (t.length >= 4 && t.length <= 60 && /^[A-Za-z][A-Za-z&.\-\s]+$/.test(t) && !/statement|balance|sheet|report|annual|consolidated|standalone|income|cash flow/i.test(t)) {
      return t.replace(/\s+/g, " ");
    }
  }
  return fallback;
}

function parsePdfRows(rows, fileName) {
  const headers = headerCandidates(rows);
  const groups = headerGroups(headers);
  if (!groups.length) {
    throw new Error("No reporting periods were found in it. FinLens needs a statement table with year columns such as FY23 and FY24 — the CSV template always works.");
  }
  const labels = rows.map(labelOf);
  const headerIndices = headers.map((h) => h.index).sort((a, b) => a - b);

  let best = null;
  for (const group of groups) {
    const columns = group[0].centers.length;
    const bands = buildBands(group, headerIndices, rows.length);
    const { found, source } = extractFields(rows, labels, bands, columns);
    const score = Object.keys(found).length;
    if (!best || score > best.score || (score === best.score && columns > best.columns)) {
      best = { group, found, source, score, columns };
    }
  }
  const found = best.found;
  // Name the periods after the table the revenue line came from, not some other
  // grid that happens to share the same column count.
  const primary = best.source.revenue || best.source[Object.keys(best.source)[0]] || best.group[0];
  const scale = detectScale(rows);

  if (!found.revenue) {
    throw new Error("The year columns are there, but no revenue line could be matched, so the layout is one FinLens cannot follow. The CSV template always works.");
  }

  const scaled = (arr) => arr.map((v) => v * scale.factor);
  const rev = scaled(found.revenue);
  const estimated = [];

  const take = (key, fallback) => {
    if (found[key]) return scaled(found[key]);
    estimated.push(key);
    return rev.map((r, i) => fallback(r, i));
  };

  const cogs = found.cogs
    ? scaled(found.cogs)
    : found.grossProfit
      ? rev.map((r, i) => r - scaled(found.grossProfit)[i])
      : take("cogs", (r) => r * 0.65);

  let operatingProfit;
  if (found.operatingProfit) operatingProfit = scaled(found.operatingProfit);
  else if (found.pbt && found.interest) operatingProfit = scaled(found.pbt).map((v, i) => v + scaled(found.interest)[i]);
  else operatingProfit = take("operatingProfit", (r) => r * 0.12);

  let netProfit;
  if (found.netProfit) netProfit = scaled(found.netProfit);
  else if (found.pbt && found.tax) netProfit = scaled(found.pbt).map((v, i) => v - Math.abs(scaled(found.tax)[i]));
  else if (found.pbt) netProfit = scaled(found.pbt).map((v) => v * 0.75);
  else netProfit = take("netProfit", (r) => r * 0.08);

  const interest = found.interest ? scaled(found.interest).map((v) => Math.abs(v)) : take("interest", (r, i) => Math.abs(operatingProfit[i]) * 0.15);
  const cash = take("cash", (r) => r * 0.08);
  const receivables = take("receivables", (r) => r * 0.15);
  const inventory = take("inventory", (r, i) => Math.abs(cogs[i]) * 0.2);
  const currentAssets = found.currentAssets ? scaled(found.currentAssets) : (estimated.push("currentAssets"), rev.map((_, i) => cash[i] + receivables[i] + inventory[i]));
  const totalAssets = found.totalAssets ? scaled(found.totalAssets) : (estimated.push("totalAssets"), currentAssets.map((v) => v * 2));
  const currentLiabilities = found.currentLiabilities ? scaled(found.currentLiabilities) : (estimated.push("currentLiabilities"), currentAssets.map((v) => v * 0.6));
  const totalDebt = take("totalDebt", (r) => r * 0.3);
  const equity = found.equity ? scaled(found.equity) : (estimated.push("equity"), totalAssets.map((v) => v * 0.5));

  const operating = found.operating ? scaled(found.operating) : (estimated.push("operating"), netProfit.map((v) => v * 0.9));
  const investing = found.investing ? scaled(found.investing) : (estimated.push("investing"), rev.map((r) => -r * 0.08));
  const financing = found.financing ? scaled(found.financing) : (estimated.push("financing"), rev.map(() => 0));
  const capex = found.capex ? scaled(found.capex).map((v) => Math.abs(v)) : (estimated.push("capex"), investing.map((v) => Math.abs(v)));

  const extracted = FIELDS.filter((f) => found[f.key]).length;
  const note = estimated.length
    ? `Extracted from PDF · ${extracted} lines read, ${estimated.length} estimated`
    : `Extracted from PDF · ${extracted} lines read`;

  return {
    name: guessName(rows, fileName.replace(/\.pdf$/i, "")),
    ticker: "N/A",
    industry: guessIndustry(rows),
    currency: "INR",
    unit: "crore",
    periods: primary.labels,
    source: note,
    estimatedFields: estimated,
    income: { revenue: rev, cogs, operatingProfit, netProfit, interest },
    balance: { cash, receivables, inventory, currentAssets, totalAssets, currentLiabilities, totalDebt, equity },
    cashflow: { operating, investing, financing, capex }
  };
}

async function parsePdfFile(file) {
  const rows = await pdfRows(file);
  if (!rows.length) {
    throw new Error("There is no readable text in it, so it is probably a scan. FinLens cannot read numbers out of an image — use the CSV template instead.");
  }
  const company = parsePdfRows(rows, file.name);
  if (company.periods.length < 2) {
    throw new Error("Only one reporting period was found. FinLens needs at least two so it can compare years.");
  }
  return company;
}
