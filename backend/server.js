import cors from "cors";
import dotenv from "dotenv";
import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import { answerQuestion, companyContext } from "./chat.js";
import { analyzeCompany } from "./engine.js";
import { connectDb, isDbReady, MongoStore } from "./db.js";
import { FileStore } from "./store.js";

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SITE_ROOT = path.join(__dirname, "..");
const PORT = process.env.PORT || 8788;
const corsOrigin = process.env.CORS_ORIGIN || "*";

const app = express();
app.use(cors({ origin: corsOrigin === "*" ? true : corsOrigin.split(",").map((s) => s.trim()) }));
app.use(express.json({ limit: "4mb" }));

async function store() {
  if (isDbReady()) return MongoStore;
  if (process.env.MONGODB_URI) {
    const ok = await connectDb();
    if (ok) return MongoStore;
  }
  return FileStore;
}

app.get("/api/health", async (_req, res) => {
  res.json({
    ok: true,
    service: "finlens-backend",
    db: isDbReady() ? "mongodb" : "file",
    time: new Date().toISOString()
  });
});

app.post("/api/analyze", (req, res) => {
  try {
    const company = req.body?.company || req.body;
    const mode = req.body?.mode || "investor";
    const report = analyzeCompany(company, mode);
    res.json({
      company: report.company,
      score: report.score,
      briefing: report.briefing,
      flags: report.flags,
      health: report.health,
      trends: report.trends,
      peers: report.peers,
      ratios: report.ratios,
      statements: report.statements
    });
  } catch (err) {
    res.status(400).json({ error: err.message || "Could not analyze that company." });
  }
});

app.get("/api/analyses", async (req, res) => {
  try {
    const db = await store();
    const rows = await db.list(Number(req.query.limit) || 40);
    res.json({ analyses: rows });
  } catch (err) {
    res.status(500).json({ error: err.message || "Could not list analyses." });
  }
});

app.get("/api/analyses/:id", async (req, res) => {
  try {
    const db = await store();
    const row = await db.get(req.params.id);
    if (!row) return res.status(404).json({ error: "Analysis not found." });
    res.json(row);
  } catch (err) {
    res.status(500).json({ error: err.message || "Could not load analysis." });
  }
});

app.post("/api/analyses", async (req, res) => {
  try {
    const company = req.body?.company;
    if (!company || !company.name || !Array.isArray(company.periods)) {
      return res.status(400).json({ error: "Body must include company with name and periods." });
    }
    const mode = req.body?.mode || "investor";
    const report = analyzeCompany(company, mode);
    const db = await store();
    const saved = await db.save({
      id: req.body.id,
      name: company.name,
      ticker: company.ticker,
      industry: company.industry,
      periods: company.periods,
      source: company.source,
      score: {
        total: report.score.total,
        tone: report.score.tone,
        parts: report.score.parts
      },
      company,
      notes: req.body.notes || ""
    });
    res.status(201).json({
      id: saved.id,
      name: saved.name,
      score: saved.score,
      updatedAt: saved.updatedAt,
      createdAt: saved.createdAt
    });
  } catch (err) {
    res.status(400).json({ error: err.message || "Could not save analysis." });
  }
});

app.delete("/api/analyses/:id", async (req, res) => {
  try {
    const db = await store();
    const ok = await db.remove(req.params.id);
    if (!ok) return res.status(404).json({ error: "Analysis not found." });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message || "Could not delete analysis." });
  }
});

app.post("/api/chat", async (req, res) => {
  try {
    const question = req.body?.question || req.body?.q;
    let company = req.body?.company;
    if (!company && req.body?.analysisId) {
      const db = await store();
      const row = await db.get(req.body.analysisId);
      if (!row) return res.status(404).json({ error: "Analysis not found." });
      company = row.company;
    }
    if (!company) return res.status(400).json({ error: "Provide company or analysisId." });
    const result = answerQuestion(company, question, req.body?.mode || "investor");
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message || "Could not answer." });
  }
});

app.post("/api/context", (req, res) => {
  try {
    const company = req.body?.company;
    if (!company) return res.status(400).json({ error: "company is required." });
    res.json(companyContext(company, req.body?.mode || "investor"));
  } catch (err) {
    res.status(400).json({ error: err.message || "Could not build context." });
  }
});

app.use(express.static(SITE_ROOT));
app.get("/", (_req, res) => {
  res.sendFile(path.join(SITE_ROOT, "index.html"));
});

async function start() {
  if (process.env.MONGODB_URI) {
    const ok = await connectDb();
    console.log(ok ? "MongoDB connected" : "MongoDB unavailable — using file store");
  } else {
    console.log("No MONGODB_URI — using file store at backend/data/analyses.json");
  }
  app.listen(PORT, () => {
    console.log(`FinLens backend on http://localhost:${PORT}`);
    console.log(`App:     http://localhost:${PORT}/`);
    console.log(`Health:  http://localhost:${PORT}/api/health`);
  });
}

start();
