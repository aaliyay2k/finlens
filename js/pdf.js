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

function rowsFromTextContent(items) {
  const rows = [];
  for (const item of items) {
    if (!item.str || !item.str.trim()) continue;
    const y = item.transform[5];
    const x = item.transform[4];
    let row = rows.find((r) => Math.abs(r.y - y) <= 3.6);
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
      const gap = prev ? frag.x - (prev.x + prev.width) : 99;
      if (prev && gap < 10) {
        prev.str += (gap > 1.5 ? " " : "") + frag.str;
        prev.width = frag.x + frag.width - prev.x;
      } else {
        cells.push({ x: frag.x, width: frag.width, str: frag.str });
      }
    }
    return {
      y: row.y,
      cells: cells
        .map((c) => ({ x: c.x, width: c.width, center: c.x + c.width / 2, text: c.str.replace(/\s+/g, " ").trim() }))
        .filter((c) => c.text),
      text: cells.map((c) => c.str).join(" ").replace(/\s+/g, " ").trim()
    };
  }).filter((row) => row.text);
}

const TESS_SRC = "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js";
const TESS_WORKER = "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/worker.min.js";
const TESS_CORE = "https://cdn.jsdelivr.net/npm/tesseract.js-core@5.1.1";
const TESS_LANG = "https://cdn.jsdelivr.net/gh/naptha/tessdata@gh-pages/4.0.0";
const OCR_SCALE = 2.2;
const MAX_OCR_PAGES = 120;
let tesseractPromise = null;

function loadTesseract() {
  if (window.Tesseract) return Promise.resolve(window.Tesseract);
  if (tesseractPromise) return tesseractPromise;
  tesseractPromise = new Promise((resolve, reject) => {
    const tag = document.createElement("script");
    tag.src = TESS_SRC;
    tag.onload = () => {
      if (!window.Tesseract) return reject(new Error("The picture reader failed to start."));
      resolve(window.Tesseract);
    };
    tag.onerror = () => reject(new Error("The picture reader could not be loaded — check your internet connection, or use the CSV template."));
    document.head.appendChild(tag);
  });
  return tesseractPromise;
}

function pageLooksSparse(items) {
  const kept = (items || []).filter((i) => i.str && i.str.trim());
  const chars = kept.reduce((n, i) => n + i.str.trim().length, 0);
  return kept.length < 20 && chars < 400;
}

function rowsFromOcrWords(words) {
  const rows = [];
  for (const word of words || []) {
    const str = cleanOcrText(word.text);
    if (!str) continue;
    if (word.confidence != null && word.confidence < 20) continue;
    const box = word.bbox || word;
    const x0 = Array.isArray(box) ? box[0] : box.x0;
    const y0 = Array.isArray(box) ? box[1] : box.y0;
    const x1 = Array.isArray(box) ? box[2] : box.x1;
    const x = x0 || 0;
    const width = Math.max(1, (x1 || 0) - x);
    const y = -(y0 || 0);
    let row = rows.find((r) => Math.abs(r.y - y) <= 14);
    if (!row) {
      row = { y, frags: [] };
      rows.push(row);
    }
    row.frags.push({ x, width, str });
  }
  rows.sort((a, b) => b.y - a.y);
  return rows.map((row) => {
    row.frags.sort((a, b) => a.x - b.x);
    const cells = [];
    for (const frag of row.frags) {
      const prev = cells[cells.length - 1];
      const gap = prev ? frag.x - (prev.x + prev.width) : 99;
      if (prev && gap < 16) {
        prev.str += (gap > 3 ? " " : "") + frag.str;
        prev.width = frag.x + frag.width - prev.x;
      } else {
        cells.push({ x: frag.x, width: frag.width, str: frag.str });
      }
    }
    const mapped = cells
      .map((c) => ({ x: c.x, width: c.width, center: c.x + c.width / 2, text: cleanOcrText(c.str) }))
      .filter((c) => c.text);
    const stitched = stitchDateCells(mapped);
    return {
      y: row.y,
      cells: stitched,
      text: stitched.map((c) => c.text).join(" ").replace(/\s+/g, " ").trim()
    };
  }).filter((row) => row.text);
}

function canvasInkRatio(canvas) {
  const ctx = canvas.getContext("2d");
  const w = canvas.width;
  const h = canvas.height;
  if (!w || !h) return 0;
  const data = ctx.getImageData(0, 0, w, h).data;
  let ink = 0;
  let samples = 0;
  const step = 64;
  for (let i = 0; i < data.length; i += step) {
    samples += 1;
    if (data[i] < 236 || data[i + 1] < 236 || data[i + 2] < 236) ink += 1;
  }
  return samples ? ink / samples : 0;
}

function canvasWorthOcr(canvas) {
  const ratio = canvasInkRatio(canvas);
  if (ratio < 0.006) return false;
  if (ratio > 0.55) return false;
  return true;
}

async function renderPageCanvas(page, targetLong = 1800) {
  const base = page.getViewport({ scale: 1 });
  const long = Math.max(base.width, base.height);
  const scale = Math.min(OCR_SCALE, targetLong / Math.max(long, 1));
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, viewport }).promise;
  return canvas;
}

async function ocrCanvas(worker, canvas) {
  const result = await worker.recognize(canvas, {}, { text: true, blocks: true });
  const data = result.data || {};
  if (data.words && data.words.length) return data.words;
  const words = [];
  for (const block of data.blocks || []) {
    for (const para of block.paragraphs || []) {
      for (const line of para.lines || []) {
        for (const word of line.words || []) words.push(word);
      }
    }
  }
  return words;
}

function pageHasStatement(rows) {
  const t = rows.map((r) => r.text).join(" ").toLowerCase();
  return {
    balance: /standalone balance sheet|consolidated balance sheet|balance sheet as at|statements? of financial position|consolidated balance sheets?\b/.test(t),
    income: /statement of profit and loss|profit and loss for the year|statements? of operations|statements? of (comprehensive )?income|financial results for the (quarter|year)/.test(t),
    cash: /statement of cash flows|cash flow statement|statements? of cash flows/.test(t)
  };
}

const STATEMENT_ANCHORS = [
  /consolidated statements? of operations/i,
  /consolidated statements? of (comprehensive )?income/i,
  /statements? of operations/i,
  /statements? of financial position/i,
  /consolidated balance sheets?/i,
  /consolidated statements? of cash flows/i,
  /statement of profit and loss/i,
  /standalone balance sheet|consolidated balance sheet/i,
  /cash flow statement|statement of cash flows/i,
  /financial results for the (quarter|year)/i,
  /unaudited financial results|audited financial results/i,
  /item\s*8[\.\s].{0,40}financial statements/i
];

function pageAnchorScore(text) {
  let n = 0;
  for (const re of STATEMENT_ANCHORS) if (re.test(text)) n += 1;
  return n;
}

function findAnchorPages(slots) {
  const hits = [];
  for (const slot of slots) {
    const t = slot.rows.map((r) => r.text).join(" ");
    const score = pageAnchorScore(t);
    if (score) hits.push({ num: slot.num, score });
  }
  return hits.sort((a, b) => b.score - a.score);
}

/** For long 10-K / AR packs, keep cover + ± around statement anchors only. */
function pageKeepSet(numPages, anchors) {
  if (numPages <= 40 || !anchors.length) return null;
  const keep = new Set([1, 2, 3, 4]);
  for (const a of anchors.slice(0, 12)) {
    for (let d = -2; d <= 4; d++) {
      const n = a.num + d;
      if (n >= 1 && n <= numPages) keep.add(n);
    }
  }
  return keep;
}

async function pdfRows(file, onProgress) {
  const pdfjsLib = await loadPdfJs();
  const data = new Uint8Array(await file.arrayBuffer());
  const doc = await pdfjsLib.getDocument({ data, isEvalSupported: false }).promise;
  const pages = Math.min(doc.numPages, 220);
  const slots = [];
  try {
    for (let p = 1; p <= pages; p++) {
      if (onProgress) {
        onProgress({
          phase: "scan-check",
          page: p,
          pages,
          message: `Looking through page ${p} of ${pages}`
        });
      }
      const page = await doc.getPage(p);
      const content = await page.getTextContent();
      const sparse = pageLooksSparse(content.items);
      let ink = 0;
      if (sparse) {
        const probe = await renderPageCanvas(page, 420);
        ink = canvasInkRatio(probe);
        probe.width = 0;
        probe.height = 0;
      }
      try { page.cleanup(); } catch (err) { /* ignore */ }
      slots.push({
        num: p,
        rows: rowsFromTextContent(content.items),
        sparse,
        ink,
        anchorScore: 0
      });
    }

    const anchors = findAnchorPages(slots);
    for (const slot of slots) {
      const hit = anchors.find((a) => a.num === slot.num);
      slot.anchorScore = hit ? hit.score : 0;
    }
    const keep = pageKeepSet(pages, anchors);
    const anchorNums = new Set(anchors.map((a) => a.num));

    const scorePage = (slot) => {
      const pos = slot.num / Math.max(pages, 1);
      let boost = slot.anchorScore * 0.35;
      if (pos >= 0.2 && pos <= 0.48) boost += 0.14;
      else if (pos >= 0.12 && pos <= 0.58) boost += 0.05;
      if (anchorNums.has(slot.num)) boost += 0.4;
      return slot.ink + boost;
    };
    const queue = slots
      .filter((s) => s.sparse && s.ink >= 0.02 && (!keep || keep.has(s.num) || anchorNums.has(s.num)))
      .sort((a, b) => scorePage(b) - scorePage(a))
      .slice(0, 24);

    let worker = null;
    let ocrUsed = 0;
    const found = { balance: false, income: false, cash: false };
    try {
      for (let i = 0; i < queue.length; i++) {
        const slot = queue[i];
        if (!worker) {
          if (onProgress) onProgress({ phase: "ocr-load", pages: queue.length });
          const Tesseract = await loadTesseract();
          worker = await Tesseract.createWorker("eng", 1, {
            workerPath: TESS_WORKER,
            corePath: TESS_CORE,
            langPath: TESS_LANG
          });
          try {
            await worker.setParameters({ tessedit_pageseg_mode: "6" });
          } catch (err) { /* ignore */ }
        }
        if (onProgress) {
          onProgress({
            phase: "ocr",
            page: i + 1,
            pages: queue.length,
            message: `Reading statement picture ${i + 1} of ${queue.length} (PDF page ${slot.num})`
          });
        }
        const page = await doc.getPage(slot.num);
        const canvas = await renderPageCanvas(page, 1800);
        try { page.cleanup(); } catch (err) { /* ignore */ }
        const words = await ocrCanvas(worker, canvas);
        const ocrRows = rowsFromOcrWords(words);
        canvas.width = 0;
        canvas.height = 0;
        if (ocrRows.length > slot.rows.length) {
          slot.rows = ocrRows;
          ocrUsed += 1;
        }
        const marks = pageHasStatement(slot.rows);
        if (marks.balance) found.balance = true;
        if (marks.income) found.income = true;
        if (marks.cash) found.cash = true;
        if (found.balance && found.income && (found.cash || ocrUsed >= 8)) break;
      }
    } finally {
      if (worker) {
        try { await worker.terminate(); } catch (err) { /* ignore */ }
      }
    }

    const rows = [];
    for (const slot of slots) {
      if (keep && !keep.has(slot.num)) continue;
      rows.push(...slot.rows);
    }
    const sparseCount = slots.filter((s) => s.sparse).length;
    const scanned = ocrUsed > 0 && sparseCount / Math.max(slots.length, 1) >= 0.35;
    return {
      rows: stitchPeriodRows(rows),
      scanned,
      pageFilter: keep ? keep.size : null,
      anchors: anchors.length
    };
  } finally {
    try { await doc.destroy(); } catch (err) { /* ignore */ }
  }
}

const NUM_RE = /^(?:\(?-?\s*(?:₹|rs\.?|inr|usd|eur|gbp)?\s*-?[\d,]+(?:\.\d+)?\s*-?\)?%?|[-–—]|nil|n\.?a\.?)$/i;

function parseNumber(text) {
  if (!text) return null;
  let s = String(text).trim().replace(/^(?:₹|rs\.?|inr|usd|eur|gbp)\s*/gi, "").trim();
  if (/^[-–—]$/i.test(s) || /^nil$/i.test(s) || /^n\.?a\.?$/i.test(s)) return 0;
  // Early transformers: (1,234.50) and 1,234.50- → negative
  const parenNeg = /^\(.*\)$/.test(s);
  const leadNeg = /^[-–—]/.test(s);
  const trailNeg = /-$/.test(s) && !/^\(.*\)$/.test(s);
  s = s.replace(/[()]/g, "").replace(/^[-–—]/, "").replace(/-$/, "").replace(/[,\s]/g, "").replace(/%$/, "");
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  const v = parseFloat(s);
  if (!isFinite(v)) return null;
  return parenNeg || leadNeg || trailNeg ? -v : v;
}

function numbersIn(row) {
  return row.cells
    .filter((c) => NUM_RE.test(c.text))
    .map((c) => ({ center: c.center, value: parseNumber(c.text) }))
    .filter((n) => n.value != null);
}

const MONTH = "(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
const YEAR_RE = new RegExp(
  "^(?:" +
    "fy\\s?['’]?\\d{2,4}" +
    "|20\\d{2}(?:\\s?[-–/]\\s?\\d{2,4})?" +
    "|\\d{2}\\s?[-–/]\\s?\\d{2}" +
    "|\\d{1,2}[\\/\\-.]\\d{1,2}[\\/\\-.](?:20\\d{2}|\\d{2})" +
    "|\\d{1,2}\\s*(?:st|nd|rd|th|%|\\*|°)?\\s+" + MONTH + "[a-z]*\\.?\\,?\\s*[-–]?\\s*\\d{2,4}" +
    "|" + MONTH + "[a-z]*\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?\\,?\\s*[-–]?\\s*\\d{2,4}" +
    "|" + MONTH + "[a-z]*\\.?\\,?\\s*[-–]?\\s*\\d{2,4}" +
    "|q[1-4]\\s?fy?\\s?\\d{2,4}" +
  ")$",
  "i"
);
const PERIOD_PREFIX = /^(?:as at|as of|for the years? ended|for the year ended|for the period ended|for the three months ended|for the nine months ended|for the six months ended|years? ended|year ended|period ended|three months ended|nine months ended|six months ended|quarter ended|year to date figures for(?: the)?(?: current| previous)?(?: period)?(?: ended)?|ended|unaudited|audited)\s+/i;

function cleanOcrText(text) {
  return String(text || "")
    .replace(/(\d{1,2})\s*[%*°º]\s*(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/gi, "$1st $2")
    .replace(/\bSheetas\b/gi, "Sheet as")
    .replace(/[¥]/g, "₹")
    .replace(/\s+/g, " ")
    .trim();
}

function cleanCell(text) {
  return cleanOcrText(text);
}

function looksLikeDatePiece(text) {
  const s = String(text || "").trim();
  if (!s || s.length > 18) return false;
  if (/^(?:as|at|of|the|year|ended|period|for)$/i.test(s)) return true;
  if (/^\d{1,4}(?:st|nd|rd|th|%)?$/i.test(s)) return true;
  if (/^20\d{2}$/.test(s)) return true;
  if (/^fy['’]?\d{0,4}$/i.test(s)) return true;
  if (new RegExp("^" + MONTH + "[a-z]*\\.?\\,?$", "i").test(s)) return true;
  if (/^[-–—,./]$/.test(s)) return true;
  return false;
}

function stitchDateCells(cells) {
  const out = [];
  for (let i = 0; i < cells.length; ) {
    if (!looksLikeDatePiece(cells[i].text) || isYearCell(cells[i].text)) {
      out.push(cells[i]);
      i += 1;
      continue;
    }
    const bits = [cells[i]];
    let j = i + 1;
    while (j < cells.length && looksLikeDatePiece(cells[j].text)) {
      const prev = bits[bits.length - 1];
      if (cells[j].x - (prev.x + prev.width) > 72) break;
      bits.push(cells[j]);
      const joined = bits.map((b) => b.text).join(" ");
      if (isYearCell(joined) && bits.length >= 2) break;
      j += 1;
    }
    const joined = bits.map((b) => b.text).join(" ");
    if (bits.length > 1 && isYearCell(joined)) {
      const first = bits[0];
      const last = bits[bits.length - 1];
      out.push({
        x: first.x,
        width: last.x + last.width - first.x,
        center: (first.x + last.x + last.width) / 2,
        text: joined
      });
      i += bits.length;
    } else {
      out.push(cells[i]);
      i += 1;
    }
  }
  return out;
}

function normalizePeriod(text) {
  let s = cleanCell(text);
  let prev;
  do {
    prev = s;
    s = s.replace(PERIOD_PREFIX, "");
  } while (s !== prev);
  return s.replace(/[.\s]+$/g, "").trim();
}

function periodYear(label) {
  const s = normalizePeriod(label);
  const dmy = s.match(/\b(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})\b/);
  if (dmy) return Number(dmy[3].length === 2 ? "20" + dmy[3] : dmy[3]);
  const fy = s.match(/\b(?:fy)\s?['’]?(\d{2,4})\b/i);
  if (fy) return Number(fy[1].length === 2 ? "20" + fy[1] : fy[1]);
  const range = s.match(/\b(20\d{2})\s?[-–/]\s?(\d{2,4})\b/);
  if (range) return Number(range[2].length === 2 ? "20" + range[2] : range[2]);
  const four = s.match(/\b(20\d{2})\b/);
  if (four) return Number(four[1]);
  const two = s.match(/\b(\d{2})\s?[-–/]\s?(\d{2})\b/);
  if (two) return Number("20" + two[2]);
  const mon = s.match(/(\d{2,4})$/);
  if (mon) return Number(mon[1].length === 2 ? "20" + mon[1] : mon[1]);
  return null;
}

/** Classify a BSE/NSE Reg-33 or SEC column so mixed quarter/YTD/annual grids can be thinned. */
function classifyPeriodColumn(label) {
  const raw = cleanCell(label).toLowerCase();
  const year = periodYear(label);
  let kind = "annual";
  if (/\b(?:three months|3 months|quarter ended|q[1-4]\b)/.test(raw)) kind = "quarter";
  else if (/\b(?:year to date|nine months|six months|half[- ]years?|ytd)\b/.test(raw)) kind = "ytd";
  else if (/\b(?:as at|as of)\b/.test(raw) && !/\b(?:year|period|months) ended\b/.test(raw)) kind = "asof";
  else if (/\b(?:years? ended|for the year|twelve months|annual)\b/.test(raw)) kind = "annual";
  else if (/\b(?:mar(?:ch)?|31[\/\-.]0?3|0?3[\/\-.]31)\b/.test(raw) && year) kind = "annual";
  else if (/\b(?:dec(?:ember)?|31[\/\-.]12|12[\/\-.]31)\b/.test(raw) && year) kind = "annual";
  return {
    kind,
    year,
    corresponding: /\b(?:corresponding|previous year|preceding)\b/.test(raw),
    key: `${kind}:${year == null ? normalizePeriod(label) : year}`
  };
}

function uniquePeriodColumns(cols) {
  const seen = new Set();
  const out = [];
  for (const col of cols) {
    const id = col.meta.key;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push(col);
  }
  return out;
}

/**
 * Reg-33 packs mix 3M / YTD / year-ended columns. Prefer one comparable family
 * (annual/as-of, else quarters, else YTD) so FinLens gets clean YoY pairs.
 * Returns columns in visual left-to-right order.
 */
function selectComparableColumns(hits) {
  if (!hits || hits.length < 2) return hits || [];
  const classified = hits
    .map((h) => ({ ...h, meta: classifyPeriodColumn(h.text) }))
    .sort((a, b) => a.center - b.center);
  const byKind = (kind) => uniquePeriodColumns(classified.filter((c) => c.meta.kind === kind));

  const annual = uniquePeriodColumns([...byKind("annual"), ...byKind("asof")])
    .sort((a, b) => a.center - b.center);
  if (annual.length >= 2) return annual.slice(0, 4);

  const quarters = byKind("quarter").sort((a, b) => a.center - b.center);
  if (quarters.length >= 2) {
    // Prefer current quarter + corresponding prior-year quarter when both exist.
    const current = quarters.filter((c) => !c.meta.corresponding);
    const prior = quarters.filter((c) => c.meta.corresponding);
    if (current.length && prior.length) {
      const pair = uniquePeriodColumns([current[0], prior[prior.length - 1]])
        .sort((a, b) => a.center - b.center);
      if (pair.length >= 2) return pair;
    }
    return quarters.slice(0, 4);
  }

  const ytd = byKind("ytd").sort((a, b) => a.center - b.center);
  if (ytd.length >= 2) return ytd.slice(0, 4);

  return uniquePeriodColumns(classified).sort((a, b) => a.center - b.center).slice(0, 4);
}

function isYearCell(text) {
  const raw = cleanCell(text);
  const norm = normalizePeriod(text);
  if (raw.length > 64) return false;
  return YEAR_RE.test(norm) || YEAR_RE.test(raw);
}

function isNoteMarker(text) {
  return /^(?:no\.?|note|notes)$/i.test(cleanCell(text));
}

const DMY_IN_TEXT = /\b\d{1,2}[\/\-.]\d{1,2}[\/\-.](?:20\d{2}|\d{2})\b/g;

function yearHits(row) {
  const merged = [];
  const cells = row.cells;
  for (let i = 0; i < cells.length; i++) {
    const a = cells[i];
    const many = a.text.match(DMY_IN_TEXT) || [];
    if (many.length >= 2) {
      const slice = a.width / many.length;
      many.forEach((text, n) => {
        merged.push({
          x: a.x + slice * n,
          width: slice,
          center: a.x + slice * n + slice / 2,
          text
        });
      });
      continue;
    }
    const b = cells[i + 1];
    const joined = b && !isNoteMarker(a.text) && (b.x - (a.x + a.width) < 36) ? cleanCell(a.text + " " + b.text) : null;
    if (joined && isYearCell(joined) && !isYearCell(a.text)) {
      merged.push({ x: a.x, width: b.x + b.width - a.x, center: (a.x + b.x + b.width) / 2, text: joined });
      i += 1;
    } else if (isYearCell(a.text)) {
      merged.push({ x: a.x, width: a.width, center: a.center, text: cleanCell(a.text) });
    }
  }
  return merged;
}

function stitchPeriodRows(rows) {
  const out = rows.map((r) => ({ ...r, cells: r.cells.map((c) => ({ ...c })) }));
  for (let i = 1; i < out.length; i++) {
    const prev = out[i - 1];
    const cur = out[i];
    const prevCue = /as at|for the year|years ended|year ended|period ended|three months|quarter|year to date|december|march/i.test(prev.text);
    const hits = yearHits(cur);
    if (hits.length < 2 || !prevCue) continue;
    const cues = prev.cells.filter((c) => /as at|ended|year|period/i.test(c.text));
    if (cues.length < 2) continue;
    cur.cells = cur.cells.map((c) => {
      const mate = cues.reduce((best, p) => {
        const d = Math.abs(p.center - c.center);
        return !best || d < best.d ? { d, p } : best;
      }, null);
      if (mate && mate.d < 40 && isYearCell(c.text) && !/as at|ended/i.test(c.text)) {
        return { ...c, text: cleanCell(mate.p.text + " " + c.text) };
      }
      return c;
    });
  }
  return out;
}

function headerCandidates(rows) {
  const found = [];
  rows.forEach((row, index) => {
    let hits = yearHits(row);
    if (hits.length === 3) {
      const opening = hits.findIndex((h) => /(?:^|\s)1(?:st)?\s+apr(?:il)?/i.test(normalizePeriod(h.text)));
      if (opening !== -1) hits = hits.filter((_, i) => i !== opening);
    }
    if (hits.length < 2) return;
    hits = selectComparableColumns(hits);
    if (hits.length < 2) return;
    const labels = hits.map((c) => c.text);
    if (new Set(labels.map((t) => classifyPeriodColumn(t).key)).size < 2) return;
    const years = labels.map(periodYear);
    if (years.filter((y) => y != null).length < 2) return;
    const descending = years.every((y) => y != null) && years.every((y, i) => i === 0 || y <= years[i - 1]);
    const centers = hits.map((c) => c.center);
    const gaps = centers.slice(1).map((c, i) => c - centers[i]).filter((g) => g > 0);
    found.push({
      index,
      reversed: descending,
      labels: descending ? [...labels].reverse() : labels,
      centers,
      kinds: (descending ? [...hits].reverse() : hits).map((c) => classifyPeriodColumn(c.text).kind),
      tolerance: Math.max(18, (gaps.length ? Math.min(...gaps) : 40) * 0.55)
    });
  });
  return found;
}

const MAGNITUDES = [
  { re: /\b(crores?|cr\.?)\b/, scale: 1e7 },
  { re: /\b(lakhs?|lacs?)\b/, scale: 1e5 },
  { re: /\b(billions?|bn)\b/, scale: 1e9 },
  { re: /\b(millions?|mn|mio)\b/, scale: 1e6 },
  { re: /\b(thousands?|'000|000s)\b/, scale: 1e3 }
];

const CURRENCY_HINTS = [
  { re: /(₹|\brs\.?\b|\binr\b|\brupees?\b|\blakhs?\b|\blacs?\b|\bcrores?\b)/, code: "INR" },
  { re: /(us\$|\busd\b|\bus dollars?\b)/, code: "USD" },
  { re: /(€|\beur\b|\beuros?\b)/, code: "EUR" },
  { re: /(£|\bgbp\b|\bpounds? sterling\b)/, code: "GBP" },
  { re: /(¥|\bjpy\b|\byen\b)/, code: "JPY" },
  { re: /(\baed\b|\bdirhams?\b)/, code: "AED" },
  { re: /(\bchf\b|\bswiss francs?\b)/, code: "CHF" },
  { re: /(\bsgd\b|\bs\$)/, code: "SGD" },
  { re: /(\baud\b|\ba\$)/, code: "AUD" },
  { re: /(\bcad\b|\bc\$)/, code: "CAD" },
  { re: /(\$|\bdollars?\b)/, code: "USD" }
];

function detectUnits(rows, nearIndex) {
  const head = rows.map((r) => r.text.toLowerCase()).join(" ");
  const near = nearIndex != null ? nearbyText(rows, nearIndex, 16) : "";
  const declared = (head.match(/\([^)]{0,100}(?:lakhs?|lacs?|crores?|\bcr\b|millions?|billions?|thousands?)[^)]{0,40}\)/gi) || []).join(" ");
  const scopes = [
    near,
    declared,
    (head.match(/\(\s*(?:rs\.?|₹|inr)?\s*in\s+(?:lakhs?|lacs?|crores?|millions?|billions?|thousands?)\s*\)/g) || []).join(" "),
    (head.match(/\(\s*in\s+millions?(?:,|\s+of|\s+except)[^)]{0,60}\)/g) || []).join(" "),
    (head.match(/\(\s*in\s+thousands?(?:\s+of|\s*,)?[^)]{0,60}\)/g) || []).join(" "),
    (head.match(/\(?\s*(?:all )?(?:amounts?|figures?|rs|₹|\$|€|£)[^)]{0,80}?(?:in|:)\s[^)]{0,60}\)?/g) || []).join(" "),
    head
  ];

  let currency = "INR";
  for (const scope of scopes) {
    const hit = CURRENCY_HINTS.find((c) => c.re.test(scope));
    if (hit) { currency = hit.code; break; }
  }
  if (/\b(?:form\s*10-?k|united states securities|u\.s\. gaap|sec\b)/i.test(head) && currency === "INR") {
    currency = "USD";
  }

  let sourceScale = null;
  const unitBlob = `${near} ${declared}`.toLowerCase();
  if (/\b(?:amount|figures?|rs\.?|₹)\s+in\s+(?:lakhs?|lacs?)\b/.test(unitBlob) || /\bamount in lakhs?\b/.test(head)) {
    sourceScale = 1e5;
  } else if (/\b(?:amount|figures?|rs\.?|₹)\s+in\s+crores?\b/.test(unitBlob)) {
    sourceScale = 1e7;
  } else if (/\bin\s+millions?(?:,|\s+of|\s+except|\))/i.test(unitBlob) || /\bin\s+millions?(?:,|\s+of|\s+except|\))/i.test(head)) {
    sourceScale = 1e6;
  } else if (/\bin\s+thousands?(?:\s+of|\s*,|\))/i.test(unitBlob) || /\bthousands of (?:u\.?s\.?\s*)?dollars\b/i.test(head)) {
    sourceScale = 1e3;
  } else {
    for (const scope of scopes) {
      const hit = MAGNITUDES.find((m) => m.re.test(scope));
      if (hit) { sourceScale = hit.scale; break; }
    }
  }

  const target = currency === "INR" ? 1e7 : 1e6;
  const unit = currency === "INR" ? "crore" : "million";
  return { currency, unit, factor: sourceScale ? sourceScale / target : 1 };
}

const FIELDS = [
  { key: "revenue", group: "income", allowZero: true, patterns: [/revenue from operations/, /total income from operations/, /^net sales\b/, /^(gross )?turnover\b/, /^revenue from ops/, /sales and services/, /total net sales/, /^net revenue\b/, /^revenues?$/] },
  { key: "totalIncome", group: "income", patterns: [/total (revenue|income)(?! from operations)/, /^total income\b/] },
  { key: "otherIncome", group: "income", allowZero: true, patterns: [/^other income\b/, /^other revenues?\b/] },
  { key: "cogs", group: "income", allowZero: true, patterns: [/cost of goods sold/, /cost of products? sold/, /cost of services?( sold)?/, /cost of revenues?/, /cost of materials consumed/, /cost of materials/, /cost of (sales|revenue)/, /^raw material/, /^material (cost|consumed)/, /contracting and material/, /purchases? of power/, /power and transmission/, /purchases? of stock[- ]in[- ]trade/] },
  { key: "grossProfit", group: "income", patterns: [/^gross (profit|margin)\b/] },
  { key: "operatingProfit", group: "income", patterns: [/operating profit/, /\bebit\b/, /profit before interest and tax/, /^pbit\b/, /income \(loss\) from operations/, /income from operations/, /loss from operations/, /operating income \(loss\)/, /operating income/, /\bebitda\b/, /from operations before exceptional/, /profit.{0,24}from operations/] },
  { key: "interest", group: "income", allowZero: true, patterns: [/finance costs?/, /interest (expense|cost|and finance)/, /finance charges/, /^interest expense\b/] },
  { key: "pbt", group: "income", patterns: [/profit before tax/, /profit\/?\s*\(loss\) before tax/, /profit.{0,40}before (exceptional|tax)/, /^pbt\b/, /income \(loss\) before (income )?tax/, /earnings before (income )?tax/] },
  { key: "tax", group: "income", allowZero: true, patterns: [/tax expense/, /^(current )?tax\b/, /provision for tax/, /taxes for earlier/, /provision for income taxes/, /income tax expense/] },
  { key: "netProfit", group: "income", patterns: [/net profit\s*\/?\s*\(loss\) for the period after tax/, /profit\s*\/?\s*\(loss\) for the period after tax/, /net profit\s*\/?\s*\(loss\) for the period/, /profit for the (year|period)/, /profit.{0,18}for the (year|period)/, /profit after tax/, /profit.{0,24}after tax/, /^net profit\b/, /^pat\b/, /net income \(loss\)/, /^net income\b/, /net earnings/, /profit \/ \(loss\) for the/] },

  { key: "cash", group: "balance", allowZero: true, patterns: [/cash and cash equivalents/, /cash & cash equivalents/, /cash and bank/, /^cash on hand/, /^cash\b/] },
  { key: "receivables", group: "balance", allowZero: true, patterns: [/trade receivables/, /accounts receivable/, /sundry debtors/, /^debtors\b/, /^receivables\b/] },
  { key: "inventory", group: "balance", allowZero: true, patterns: [/^inventor(y|ies)\b/, /total inventor(y|ies)/, /^stock[- ]in[- ]trade\b/, /^closing stock\b/] },
  { key: "currentAssets", group: "balance", patterns: [/total current assets/, /^current assets\b/] },
  { key: "totalAssets", group: "balance", patterns: [/total assets/, /total assets\s*\(/] },
  { key: "currentLiabilities", group: "balance", patterns: [/total current liabilities/, /^current liabilities\b/] },
  { key: "totalDebt", group: "balance", allowZero: true, patterns: [/total (borrowings|debt)/, /long[- ]term debt/, /current borrowings/, /^borrowings\b/, /^long[- ]term borrowings/, /^loans? funds?\b/, /short[- ]term borrowings/] },
  { key: "equity", group: "balance", patterns: [/total equity\b/, /total stockholders?'?s? equity/, /total shareholders?'?s? equity/, /shareholders?'?s? (equity|funds)/, /stockholders?'?s? equity/, /stakeholders?'?s? equity/, /^net worth\b/, /equity and (other )?reserves/, /^total (shareholders|share holders)/] },

  { key: "operating", group: "cashflow", patterns: [/net cash.{0,40}operating/, /cash (flow|generated)? ?(from|in|provided by) operating activities/, /^operating activities\b/, /cash generated from operations/, /net cash provided by operating/] },
  { key: "investing", group: "cashflow", patterns: [/net cash.{0,40}investing/, /cash (flow)? ?(from|in|used in) investing activities/, /^investing activities\b/, /net cash used in investing/] },
  { key: "financing", group: "cashflow", patterns: [/net cash.{0,40}financing/, /cash (flow)? ?(from|in|used in|provided by) financing activities/, /^financing activities\b/, /net cash (used in|provided by) financing/] },
  { key: "capex", group: "cashflow", allowZero: true, patterns: [/purchase of (property|plant|fixed assets|tangible)/, /purchases of property and equipment/, /capital expenditure/, /^capex\b/, /additions to (property|fixed assets)/, /payments? for (property|fixed assets)/] }
];

/** Canonical targets → known Ind-AS / US GAAP / Reg-33 variants for fuzzy recovery. */
const TAXONOMY = {
  revenue: [
    "revenue from operations", "total income from operations", "total turnover", "gross turnover",
    "net sales", "net revenue", "sales and services", "total net sales", "operating revenue", "turnover"
  ],
  totalIncome: ["total income", "total revenue"],
  otherIncome: ["other income", "other revenues", "other operating income"],
  cogs: [
    "cost of goods sold", "cost of sales", "cost of revenue", "cost of revenues", "cost of products sold",
    "cost of services", "cost of materials consumed", "purchases of stock in trade", "raw material consumed"
  ],
  grossProfit: ["gross profit", "gross margin"],
  operatingProfit: [
    "operating profit", "operating income", "income from operations", "income loss from operations",
    "ebit", "profit before interest and tax", "pbit"
  ],
  interest: ["finance costs", "finance cost", "interest expense", "interest and finance charges", "finance charges"],
  pbt: ["profit before tax", "profit loss before tax", "income before tax", "earnings before tax", "pbt"],
  tax: ["tax expense", "income tax expense", "provision for tax", "provision for income taxes", "current tax"],
  netProfit: [
    "net profit", "profit after tax", "profit for the year", "profit for the period",
    "net profit loss for the period after tax", "net income", "net income loss", "net earnings", "pat"
  ],
  cash: ["cash and cash equivalents", "cash and bank balances", "cash on hand", "cash"],
  receivables: ["trade receivables", "accounts receivable", "sundry debtors", "receivables", "debtors"],
  inventory: ["inventories", "inventory", "stock in trade", "closing stock"],
  currentAssets: ["total current assets", "current assets"],
  totalAssets: ["total assets"],
  currentLiabilities: ["total current liabilities", "current liabilities"],
  totalDebt: ["total borrowings", "total debt", "long term debt", "long term borrowings", "borrowings"],
  equity: [
    "total equity", "total stockholders equity", "total shareholders equity", "shareholders equity",
    "stockholders equity", "net worth", "equity and other reserves"
  ],
  operating: [
    "net cash from operating activities", "cash from operating activities", "net cash provided by operating activities",
    "cash generated from operations"
  ],
  investing: ["net cash from investing activities", "cash used in investing activities", "net cash used in investing activities"],
  financing: ["net cash from financing activities", "cash from financing activities", "net cash used in financing activities"],
  capex: ["purchase of property plant and equipment", "purchases of property and equipment", "capital expenditure", "capex"]
};

function normalizeMatchLabel(label) {
  return String(label || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\b(?:note|notes|no|nos)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function levenshtein(a, b) {
  const m = a.length;
  const n = b.length;
  if (!m) return n;
  if (!n) return m;
  const prev = new Array(n + 1);
  const cur = new Array(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;
  for (let i = 1; i <= m; i++) {
    cur[0] = i;
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      cur[j] = Math.min(cur[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= n; j++) prev[j] = cur[j];
  }
  return prev[n];
}

function fuzzyRatio(a, b) {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const longer = Math.max(a.length, b.length);
  return 1 - levenshtein(a, b) / longer;
}

function scoreLabelForField(label, field) {
  const raw = String(label || "").toLowerCase().trim();
  const norm = normalizeMatchLabel(label);
  if (!norm || norm.length < 3 || norm.length > 120) return 0;
  for (const p of field.patterns) {
    if (p.test(raw) || p.test(norm)) return 1;
  }
  const variants = TAXONOMY[field.key] || [];
  let best = 0;
  for (const v of variants) {
    if (norm === v) return 0.99;
    if (norm.includes(v) && v.length >= 6) best = Math.max(best, 0.94);
    if (v.includes(norm) && norm.length >= 10) best = Math.max(best, 0.9);
    best = Math.max(best, fuzzyRatio(norm, v));
  }
  return best;
}

function resolveField(label, minScore = 0.85) {
  let best = null;
  for (const field of FIELDS) {
    const score = scoreLabelForField(label, field);
    if (score >= minScore && (!best || score > best.score)) best = { field, score };
  }
  return best;
}

function annotateSubItems(rows, labels) {
  const indents = [];
  for (let i = 0; i < rows.length; i++) {
    if (!labels[i] || !rows[i].cells.length) continue;
    if (numbersIn(rows[i]).length >= 2) indents.push(rows[i].cells[0].x);
  }
  indents.sort((a, b) => a - b);
  const base = indents.length ? indents[Math.floor(indents.length * 0.3)] : 0;
  for (let i = 0; i < rows.length; i++) {
    const cell = rows[i].cells[0];
    const x = cell ? cell.x : 0;
    const nums = numbersIn(rows[i]).length;
    const label = labels[i] || "";
    if (
      x > base + 22 &&
      (nums < 2 || /^(?:of which|comprising|including|less\s*:|add\s*:|consisting)/i.test(label))
    ) {
      rows[i].subItem = true;
    }
  }
}

function labelOf(row) {
  const stop = row.cells.findIndex((c) => NUM_RE.test(c.text));
  const cells = stop === -1 ? row.cells : row.cells.slice(0, stop);
  return cells.map((c) => c.text).join(" ")
    .toLowerCase()
    .replace(/[₹"']/g, "")
    .replace(/\s+/g, " ")
    .replace(/^[ivxlcdm]+[\.)\s]+/i, "")
    .replace(/^[\d.\s]*[).]?\s*/, "")
    .replace(/\s*\([^)]{0,24}\)\s*/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function alignedValues(row, header) {
  const nums = numbersIn(row);
  if (!nums.length) return null;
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

function sequentialValues(row, count) {
  let nums = numbersIn(row);
  if (nums.length && isNoteNumber(nums[0].value)) {
    if (nums.length - 1 < count) return null;
    nums = nums.slice(1);
  }
  if (nums.length > count) {
    const extra = nums.length - count;
    const head = nums.slice(0, extra);
    const tail = nums.slice(extra);
    const tailMax = Math.max(...tail.map((n) => Math.abs(n.value)), 0);
    const looksLikeNotes = head.every((n) => Number.isInteger(n.value) && n.value > 0 && n.value < 80 && (tailMax === 0 || n.value * 8 < tailMax || n.value <= 40));
    nums = looksLikeNotes ? tail : nums.slice(-count);
  }
  if (nums.length < count) return null;
  return nums.slice(0, count).map((n) => n.value);
}

const MAX_BAND_ROWS = 160;

function isNoteNumber(v) {
  return Number.isInteger(v) && v > 0 && v < 80;
}

function looksLikeOwnField(label) {
  if (!label || label.length < 4) return false;
  return !!resolveField(label, 0.85);
}

function valuesOnOrBelow(rows, labels, i, header, count, end) {
  const own = valuesFor(rows[i], header, count);
  if (own) return own;
  if (i + 1 >= end || numbersIn(rows[i]).length) return null;
  if (rows[i + 1].subItem) return null;
  if (looksLikeOwnField(labels[i + 1])) return null;
  return valuesFor(rows[i + 1], header, count);
}

function valuesFor(row, header, count) {
  const aligned = alignedValues(row, header);
  const sequential = sequentialValues(row, count);
  if (aligned && sequential) {
    if (aligned.some(isNoteNumber) && sequential.some((v) => !isNoteNumber(v))) return sequential;
    if (hasSignal(aligned) && !aligned.some(isNoteNumber)) return aligned;
    if (hasSignal(sequential)) return sequential;
    return aligned;
  }
  return aligned || sequential;
}

function extractSequentialBand(rows, labels, header, stop, fuzzyMin = 0.85) {
  const count = header.centers.length;
  const start = header.index + 1;
  const end = Math.min(rows.length, stop || start + 90, start + 90);
  const found = {};
  const source = {};
  for (const field of FIELDS) {
    let zeroHit = null;
    for (let i = start; i < end; i++) {
      if (rows[i].subItem) continue;
      const label = labels[i];
      if (!label || label.length > 140) continue;
      if (scoreLabelForField(label, field) < fuzzyMin) continue;
      let values = sequentialValues(rows[i], count);
      if (!values && i + 1 < end && !rows[i + 1].subItem && !looksLikeOwnField(labels[i + 1])) {
        values = sequentialValues(rows[i + 1], count);
      }
      if (!values) continue;
      const packed = header.reversed ? [...values].reverse() : values;
      if (packed.some((v) => v !== 0)) {
        found[field.key] = packed;
        source[field.key] = header;
        zeroHit = null;
        break;
      }
      if (field.allowZero && !zeroHit) zeroHit = packed;
    }
    if (!found[field.key] && zeroHit) {
      found[field.key] = zeroHit;
      source[field.key] = header;
    }
  }
  return { found, source };
}

function matchField(rows, labels, field, bands, count, fuzzyMin = 0.85) {
  let zeroHit = null;
  for (const band of bands) {
    for (let i = band.start; i < band.end; i++) {
      if (rows[i].subItem) continue;
      const label = labels[i];
      if (!label || label.length > 140) continue;
      if (scoreLabelForField(label, field) < fuzzyMin) continue;
      const values = valuesOnOrBelow(rows, labels, i, band.header, count, band.end);
      if (!values) continue;
      const packed = { values: band.header.reversed ? [...values].reverse() : values, header: band.header };
      if (packed.values.some((v) => v !== 0)) return packed;
      if (field.allowZero && !zeroHit) zeroHit = packed;
    }
  }
  return zeroHit;
}

function extractFields(rows, labels, bands, count, fuzzyMin = 0.85) {
  const found = {};
  const source = {};
  for (const field of FIELDS) {
    const hit = matchField(rows, labels, field, bands, count, fuzzyMin);
    if (hit) {
      found[field.key] = hit.values;
      source[field.key] = hit.header;
    }
  }
  return { found, source };
}

function guessIndustry(rows) {
  const text = rows.slice(0, 400).map((r) => r.text).join(" ").toLowerCase();
  if (/\b(chemical|chemicals|speciality chemical|specialty chemical|agrochem|petrochem)\b/.test(text)) return "Specialty Chemicals";
  if (/\b(fmcg|fast[- ]moving consumer|personal care|household products)\b/.test(text)) return "FMCG";
  return "General";
}

function guessName(rows, fallback) {
  const skip = /stock exchange|listing department|securities and exchange|registrar of companies|depository|ministry of|board of directors present|commission file|washington,? d\.?c|form 10-?k|united states securities|exact name of registrant/i;
  const votes = new Map();
  for (const row of rows.slice(0, 200)) {
    const t = row.text.trim().replace(/\s+/g, " ");
    if (!/\b(limited|ltd\.?|plc|inc\.?|corp\.?|corporation|company)\b/i.test(t) || t.length > 90 || skip.test(t)) continue;
    if (/auditor|secretary|director|annexure|statement|registrant/i.test(t) && !/formerly known as/i.test(t)) continue;
    const key = t.replace(/[,.]$/, "");
    votes.set(key, (votes.get(key) || 0) + 1);
  }
  let best = null;
  let bestN = 0;
  for (const [name, n] of votes) {
    if (n > bestN) {
      best = name;
      bestN = n;
    }
  }
  if (best) return best;
  for (const row of rows.slice(0, 80)) {
    const t = row.text.trim();
    if (/\b(limited|ltd\.?|plc|inc\.?|llp|private|corp\.?|corporation)\b/i.test(t) && t.length <= 80 && !skip.test(t) && !/auditor|secretary|director|annexure|statement/i.test(t)) {
      return t.replace(/\s+/g, " ").replace(/[,.]$/, "");
    }
  }
  for (const row of rows.slice(0, 12)) {
    const t = row.text.trim();
    if (t.length >= 4 && t.length <= 60 && /^[A-Za-z][A-Za-z&.\-\s]+$/.test(t) && !/statement|balance|sheet|report|annual|consolidated|standalone|income|cash flow|form 10/i.test(t)) {
      return t.replace(/\s+/g, " ");
    }
  }
  return fallback;
}

function hasSignal(arr) {
  return Array.isArray(arr) && arr.some((v) => v !== 0);
}

function nearbyText(rows, index, span = 8) {
  return rows.slice(Math.max(0, index - span), Math.min(rows.length, index + span)).map((r) => r.text).join(" ").toLowerCase();
}

function statementBoost(rows, header) {
  const t = nearbyText(rows, header.index, 10);
  let n = 0;
  if (/financial performance|key highlights of standalone|highlights of (standalone )?financial/.test(t)) n += 45;
  if (/amount recognised in balance sheet|gratuity|plan assets|defined benefit|fair value of plan/.test(t)) n -= 120;
  if (/statement of profit|profit and loss for the|statement of profit and loss|statements? of operations|statements? of (comprehensive )?income/.test(t)) n += 90;
  if (/balance sheet as at|standalone balance sheet|consolidated balance sheet|statements? of financial position|consolidated balance sheets?\b/.test(t)) n += 90;
  else if (/\bbalance sheet\b/.test(t) && /\bparticulars\b/.test(t) && !/recognised in/.test(t)) n += 50;
  if (/cash flow statement|statement of cash flows|statements? of cash flows/.test(t)) n += 70;
  if (/regulation\s*33|financial results for the (quarter|year)|unaudited financial results|audited financial results/.test(t)) n += 28;
  if (/form\s*10-?k|item\s*8|united states securities|u\.s\. gaap/.test(t)) n += 22;
  if (/\bparticulars\b/.test(t)) n += 12;
  if (/\bnote\b/.test(t)) n += 8;
  if (header.centers.length >= 2 && header.centers.length <= 4) n += 20;
  if (header.centers.length >= 8) n -= 30;
  if (header.kinds && header.kinds.every((k) => k === header.kinds[0])) n += 15;
  return n;
}

function periodKey(header) {
  return header.labels.map((label) => classifyPeriodColumn(label).key).join("|");
}

function bandEndFor(header, headerIndices, rows) {
  const next = headerIndices.find((i) => i > header.index);
  let end = Math.min(next === undefined ? rows.length : next, header.index + 1 + MAX_BAND_ROWS);
  for (let i = header.index + 6; i < end; i++) {
    if (/^notes forming parts|^notes to the (standalone |consolidated )?financial|^significant accounting policies/.test(rows[i].text.toLowerCase())) {
      end = i;
      break;
    }
  }
  return end;
}

function mergeFound(found, source, extra, extraSource) {
  for (const [key, values] of Object.entries(extra)) {
    if (!found[key] || (hasSignal(values) && !hasSignal(found[key]))) {
      found[key] = values;
      source[key] = extraSource[key];
    }
  }
}

function displayPeriod(label) {
  const meta = classifyPeriodColumn(label);
  const y = meta.year;
  const s = normalizePeriod(label);
  if (meta.kind === "quarter" && y) {
    const q = s.match(/\bq\s?([1-4])\b/i) || label.match(/\bq\s?([1-4])\b/i);
    if (q) return `Q${q[1]} FY${String(y).slice(-2)}`;
    if (/jun|30[\/\-.]0?6|0?6[\/\-.]30/i.test(s)) return `Q1 FY${String(y).slice(-2)}`;
    if (/sep|30[\/\-.]0?9|0?9[\/\-.]30/i.test(s)) return `Q2 FY${String(y).slice(-2)}`;
    if (/dec|31[\/\-.]12|12[\/\-.]31/i.test(s)) return `Q3 FY${String(y).slice(-2)}`;
    if (/mar|31[\/\-.]0?3|0?3[\/\-.]31/i.test(s)) return `Q4 FY${String(y).slice(-2)}`;
    return `Q FY${String(y).slice(-2)}`;
  }
  if (y && /mar/i.test(s)) return "FY" + String(y).slice(-2);
  if (y && /^\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{2,4}$/.test(s)) return "FY" + String(y).slice(-2);
  if (y && /dec/i.test(s) && meta.kind === "annual") return String(y);
  if (s && s.length <= 12) return s;
  return y ? String(y) : label;
}

function pickRevenue(found) {
  if (hasSignal(found.revenue)) return found.revenue;
  if (hasSignal(found.totalIncome)) return found.totalIncome;
  if (hasSignal(found.otherIncome) && (!found.revenue || !hasSignal(found.revenue))) {
    return found.revenue && found.revenue.length === found.otherIncome.length
      ? found.otherIncome.map((v, i) => v + found.revenue[i])
      : found.otherIncome;
  }
  if (hasSignal(found.revenue)) return found.revenue;
  if (hasSignal(found.otherIncome)) return found.otherIncome;
  if (found.totalIncome) return found.totalIncome;
  if (found.revenue) return found.revenue;
  return null;
}

function parsePdfRows(rows, fileName, options = {}) {
  const fuzzyMin = options.fuzzyMin == null ? 0.85 : options.fuzzyMin;
  const headers = headerCandidates(rows);
  if (!headers.length) {
    throw new Error("No reporting periods were found in it. FinLens needs a statement table with year columns such as FY23, 2023-24 or 31 March 2026 — the CSV template always works.");
  }
  const labels = rows.map(labelOf);
  annotateSubItems(rows, labels);
  const headerIndices = headers.map((h) => h.index).sort((a, b) => a - b);

  const scored = [];
  for (const header of headers) {
    const columns = header.centers.length;
    if (columns < 2 || columns > 8) continue;
    const end = bandEndFor(header, headerIndices, rows);
    const bands = [{ header, start: header.index + 1, end }];
    const { found: local, source } = extractFields(rows, labels, bands, columns, fuzzyMin);
    const seq = extractSequentialBand(rows, labels, header, end, fuzzyMin);
    mergeFound(local, source, seq.found, seq.source);
    scored.push({ header, found: local, source, boost: statementBoost(rows, header), columns });
  }

  const clusters = [];
  const ordered = [...scored].sort((a, b) => a.header.index - b.header.index);
  for (const item of ordered) {
    const cluster = clusters[clusters.length - 1];
    const prev = cluster && cluster[cluster.length - 1];
    if (
      prev &&
      item.header.index - prev.header.index < 220 &&
      item.columns === prev.columns &&
      periodKey(item.header) === periodKey(prev.header)
    ) {
      cluster.push(item);
    } else {
      clusters.push([item]);
    }
  }

  const ANCHORS = ["totalAssets", "netProfit", "totalIncome", "currentAssets", "equity", "operating"];
  let best = null;
  let bestScore = -1;
  for (const cluster of clusters) {
    const keys = new Set();
    let boost = 0;
    let signals = 0;
    for (const item of cluster) {
      boost = Math.max(boost, item.boost);
      for (const [k, v] of Object.entries(item.found)) {
        keys.add(k);
        if (hasSignal(v)) signals += 1;
      }
    }
    const statementish = ANCHORS.filter((k) => keys.has(k)).length;
    const score = statementish * 50 + signals * 8 + boost + (cluster[0].columns <= 4 ? 8 : 0);
    if (score > bestScore) {
      bestScore = score;
      best = cluster;
    }
  }

  const incomeItem = clusters.flat().find((i) => i.found.netProfit || i.found.revenue || i.found.totalIncome);
  const axis = (incomeItem && incomeItem.header) || (best && best[0].header);
  const targetKeys = axis ? axis.labels.map((label) => classifyPeriodColumn(label).key) : [];
  const found = {};
  const source = {};
  for (const cluster of clusters) {
    const maxBoost = Math.max(...cluster.map((i) => i.boost || 0), 0);
    if (best && cluster !== best && maxBoost < 40) continue;
    for (const item of cluster) {
      const fromKeys = item.header.labels.map((label) => classifyPeriodColumn(label).key);
      const projected = {};
      const projectedSource = {};
      for (const [k, vals] of Object.entries(item.found)) {
        const aligned = targetKeys.map((key) => {
          const idx = fromKeys.indexOf(key);
          return idx === -1 ? 0 : vals[idx];
        });
        if (!hasSignal(aligned)) continue;
        projected[k] = aligned;
        projectedSource[k] = item.header;
      }
      mergeFound(found, source, projected, projectedSource);
    }
  }
  const primary = axis;
  if (!primary) {
    throw new Error("No reporting periods were found in it. FinLens needs a statement table with year columns such as FY23, 2023-24 or 31 March 2026 — the CSV template always works.");
  }
  const units = detectUnits(rows, primary.index);
  const scale = { factor: units.factor };
  const scaled = (arr) => arr.map((v) => v * scale.factor);

  const revenueSeries = pickRevenue(found);
  if (!revenueSeries) {
    throw new Error("The year columns are there, but no income line could be matched, so the layout is one FinLens cannot follow. The CSV template always works.");
  }

  const rev = scaled(revenueSeries);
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
      : (estimated.push("cogs"), rev.map(() => 0));

  let operatingProfit;
  if (found.operatingProfit) operatingProfit = scaled(found.operatingProfit);
  else if (found.pbt && found.interest) operatingProfit = scaled(found.pbt).map((v, i) => v + Math.abs(scaled(found.interest)[i]));
  else if (found.pbt) operatingProfit = scaled(found.pbt);
  else operatingProfit = take("operatingProfit", (r) => r * 0.12);

  let netProfit;
  if (found.netProfit) netProfit = scaled(found.netProfit);
  else if (found.pbt && found.tax) netProfit = scaled(found.pbt).map((v, i) => v - Math.abs(scaled(found.tax)[i]));
  else if (found.pbt) netProfit = scaled(found.pbt);
  else netProfit = take("netProfit", (r) => r * 0.08);

  const interest = found.interest ? scaled(found.interest).map((v) => Math.abs(v)) : take("interest", () => 0);
  const cash = take("cash", (r) => r * 0.08);
  const receivables = found.receivables ? scaled(found.receivables) : take("receivables", () => 0);
  const inventory = found.inventory ? scaled(found.inventory) : take("inventory", () => 0);
  const currentAssets = found.currentAssets ? scaled(found.currentAssets) : (estimated.push("currentAssets"), rev.map((_, i) => cash[i] + receivables[i] + inventory[i]));
  const totalAssets = found.totalAssets ? scaled(found.totalAssets) : (estimated.push("totalAssets"), currentAssets.map((v) => v * 2));
  const currentLiabilities = found.currentLiabilities ? scaled(found.currentLiabilities) : (estimated.push("currentLiabilities"), currentAssets.map((v) => v * 0.6));
  const totalDebt = found.totalDebt ? scaled(found.totalDebt) : take("totalDebt", () => 0);
  const equity = found.equity ? scaled(found.equity) : (estimated.push("equity"), totalAssets.map((v) => v * 0.5));

  const operating = found.operating ? scaled(found.operating) : (estimated.push("operating"), netProfit.map((v) => v));
  const investing = found.investing ? scaled(found.investing) : (estimated.push("investing"), rev.map(() => 0));
  const financing = found.financing ? scaled(found.financing) : (estimated.push("financing"), rev.map(() => 0));
  const capex = found.capex ? scaled(found.capex).map((v) => Math.abs(v)) : (estimated.push("capex"), investing.map((v) => Math.abs(v)));

  const extracted = FIELDS.filter((f) => found[f.key]).length;
  const blob = rows.slice(0, 120).map((r) => r.text).join(" ").toLowerCase();
  let filing = "PDF";
  if (/form\s*10-?k|item\s*8|united states securities/.test(blob)) filing = "SEC 10-K";
  else if (/regulation\s*33|financial results for the quarter|bse limited|national stock exchange/.test(blob)) filing = "BSE/NSE results";
  else if (/statement of profit and loss|standalone balance sheet|consolidated balance sheet/.test(blob)) filing = "Indian annual report";
  const kindNote = primary.kinds && primary.kinds[0] === "quarter" ? " · comparable quarter columns" : "";
  const fuzzyNote = fuzzyMin < 0.85 ? " · fuzzy label recovery" : "";
  const note = estimated.length
    ? `Extracted from ${filing}${kindNote}${fuzzyNote} · ${extracted} lines read, ${estimated.length} estimated`
    : `Extracted from ${filing}${kindNote}${fuzzyNote} · ${extracted} lines read`;

  return {
    name: guessName(rows, fileName.replace(/\.pdf$/i, "")),
    ticker: "N/A",
    industry: guessIndustry(rows),
    currency: units.currency,
    unit: units.unit,
    periods: primary.labels.map(displayPeriod),
    source: note,
    estimatedFields: estimated,
    parseMeta: { extracted, estimated: estimated.length, fuzzyMin },
    income: { revenue: rev, cogs, operatingProfit, netProfit, interest },
    balance: { cash, receivables, inventory, currentAssets, totalAssets, currentLiabilities, totalDebt, equity },
    cashflow: { operating, investing, financing, capex }
  };
}

function balanceIdentityWeak(company) {
  const i = company.periods.length - 1;
  const assets = company.balance.totalAssets[i];
  const equity = company.balance.equity[i];
  const currentLiab = company.balance.currentLiabilities[i];
  const debt = company.balance.totalDebt[i];
  if (!assets || !isFinite(assets) || Math.abs(assets) < 1) return false;
  if (company.estimatedFields.includes("totalAssets") || company.estimatedFields.includes("equity")) return false;
  const rhs = (equity || 0) + (currentLiab || 0) + (debt || 0);
  if (!rhs) return false;
  return Math.abs(assets - rhs) / Math.abs(assets) > 0.55;
}

async function parsePdfFile(file, onProgress) {
  // Tier 1: fast text (+ anchor page filter). Tier 2: OCR inside pdfRows for sparse pages.
  const { rows, scanned, pageFilter, anchors } = await pdfRows(file, onProgress);
  if (typeof window !== "undefined") {
    window.__finlensRows = rows;
    window.__finlensScanned = scanned;
  }
  if (!rows.length) {
    throw new Error("There is no readable text in it, even after reading the pages as pictures. Try a clearer scan, or use the CSV template.");
  }

  let company;
  try {
    company = parsePdfRows(rows, file.name, { fuzzyMin: 0.85 });
  } catch (err) {
    // Tier 3-lite: looser fuzzy taxonomy (no external LLM in the browser build)
    try {
      company = parsePdfRows(rows, file.name, { fuzzyMin: 0.78 });
    } catch (err2) {
      if (scanned) {
        throw new Error("The pictures were read, but no statement table with year columns could be picked out. A clearer scan or the CSV template will be more reliable.");
      }
      throw err;
    }
  }

  const extracted = (company.parseMeta && company.parseMeta.extracted) || 0;
  const estimated = (company.estimatedFields || []).length;
  const denom = extracted + estimated;
  if (denom > 0 && estimated / denom > 0.3) {
    try {
      const retry = parsePdfRows(rows, file.name, { fuzzyMin: 0.78 });
      const retryEst = (retry.estimatedFields || []).length;
      if (retryEst < estimated) company = retry;
    } catch (err) { /* keep first */ }
  }

  if (balanceIdentityWeak(company)) {
    company.source += " · balance check weak — prefer CSV if figures look off";
  }
  if (pageFilter) company.source += ` · focused ${pageFilter} statement pages`;

  if (scanned) {
    company.source = String(company.source || "").replace(
      /Extracted from [^.·]+/,
      "Extracted from a scanned PDF · OCR can misread figures"
    );
  }
  if (typeof window !== "undefined") window.__finlensLast = company;
  if (company.periods.length < 2) {
    throw new Error("Only one reporting period was found. FinLens needs at least two so it can compare years.");
  }
  return company;
}
