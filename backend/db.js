import dotenv from "dotenv";
import mongoose from "mongoose";

dotenv.config();

const AnalysisSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true },
    ticker: { type: String, default: "N/A" },
    industry: { type: String, default: "General" },
    periods: { type: [String], default: [] },
    source: { type: String, default: "" },
    score: { type: mongoose.Schema.Types.Mixed, default: null },
    company: { type: mongoose.Schema.Types.Mixed, required: true },
    notes: { type: String, default: "" }
  },
  { timestamps: { createdAt: "createdAt", updatedAt: "updatedAt" } }
);

export const Analysis = mongoose.models.Analysis || mongoose.model("Analysis", AnalysisSchema);

let connecting = null;

export function isDbReady() {
  return mongoose.connection.readyState === 1;
}

export async function connectDb() {
  const uri = process.env.MONGODB_URI;
  if (!uri) return false;
  if (isDbReady()) return true;
  if (connecting) return connecting;
  connecting = mongoose
    .connect(uri)
    .then(() => true)
    .catch((err) => {
      console.error("MongoDB connection failed:", err.message);
      connecting = null;
      return false;
    });
  return connecting;
}

export const MongoStore = {
  async list(limit = 40) {
    const rows = await Analysis.find({})
      .sort({ updatedAt: -1 })
      .limit(limit)
      .select("-company")
      .lean();
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      ticker: row.ticker,
      industry: row.industry,
      periods: row.periods,
      source: row.source,
      score: row.score,
      updatedAt: row.updatedAt,
      createdAt: row.createdAt
    }));
  },

  async get(id) {
    return Analysis.findOne({ id }).lean();
  },

  async save(payload) {
    const { nanoid } = await import("nanoid");
    const id = payload.id || nanoid(10);
    const doc = await Analysis.findOneAndUpdate(
      { id },
      {
        id,
        name: payload.name || "Untitled company",
        ticker: payload.ticker || "N/A",
        industry: payload.industry || "General",
        periods: payload.periods || [],
        source: payload.source || "",
        score: payload.score || null,
        company: payload.company,
        notes: payload.notes || ""
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    ).lean();
    return doc;
  },

  async remove(id) {
    const res = await Analysis.deleteOne({ id });
    return res.deletedCount > 0;
  }
};
