import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { nanoid } from "nanoid";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, "data");
const DATA_FILE = path.join(DATA_DIR, "analyses.json");

function ensureFile() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DATA_FILE)) fs.writeFileSync(DATA_FILE, "[]", "utf8");
}

function readAll() {
  ensureFile();
  try {
    return JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
  } catch {
    return [];
  }
}

function writeAll(rows) {
  ensureFile();
  fs.writeFileSync(DATA_FILE, JSON.stringify(rows, null, 2), "utf8");
}

export const FileStore = {
  async list(limit = 40) {
    return readAll()
      .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))
      .slice(0, limit)
      .map(summary);
  },

  async get(id) {
    return readAll().find((row) => row.id === id) || null;
  },

  async save(payload) {
    const rows = readAll();
    const now = new Date().toISOString();
    const id = payload.id || nanoid(10);
    const existing = rows.findIndex((row) => row.id === id);
    const doc = {
      id,
      createdAt: existing >= 0 ? rows[existing].createdAt : now,
      updatedAt: now,
      name: payload.name || "Untitled company",
      ticker: payload.ticker || "N/A",
      industry: payload.industry || "General",
      periods: payload.periods || [],
      source: payload.source || "",
      score: payload.score || null,
      company: payload.company,
      notes: payload.notes || ""
    };
    if (existing >= 0) rows[existing] = doc;
    else rows.unshift(doc);
    writeAll(rows.slice(0, 200));
    return doc;
  },

  async remove(id) {
    const rows = readAll();
    const next = rows.filter((row) => row.id !== id);
    if (next.length === rows.length) return false;
    writeAll(next);
    return true;
  }
};

function summary(row) {
  return {
    id: row.id,
    name: row.name,
    ticker: row.ticker,
    industry: row.industry,
    periods: row.periods,
    source: row.source,
    score: row.score,
    updatedAt: row.updatedAt,
    createdAt: row.createdAt
  };
}
