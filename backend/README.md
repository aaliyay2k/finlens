# FinLens backend

Express API that saves analyses, re-runs the scoring engine, and answers investment-style chat questions from the open company's numbers.

## Run locally

```bash
cd backend
npm install
cp .env.example .env
npm run dev
```

Open [http://localhost:8788/](http://localhost:8788/) — the backend also serves the FinLens frontend.

## Endpoints

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/api/health` | Service + storage status |
| POST | `/api/analyze` | Score a company JSON body |
| GET | `/api/analyses` | List recent saved analyses |
| GET | `/api/analyses/:id` | Load one analysis (includes company) |
| POST | `/api/analyses` | Save `{ company }` after extract |
| DELETE | `/api/analyses/:id` | Remove a saved analysis |
| POST | `/api/chat` | `{ question, company }` or `{ question, analysisId }` |
| POST | `/api/context` | Compact grounded context for the company |

## Storage

- Default: `backend/data/analyses.json` (no database needed)
- Optional: set `MONGODB_URI` in `.env` for MongoDB Atlas (same idea as The Blooms)

## Deploy (Render)

Connected via `render.yaml` at the repo root, or manually:

1. New **Web Service** → this repo  
2. **Root directory:** `backend`  
3. **Build:** `npm install`  
4. **Start:** `npm start`  
5. Optional env: `MONGODB_URI`, `CORS_ORIGIN`

Public URL: [https://finlens-ffdc.onrender.com](https://finlens-ffdc.onrender.com). Free tier sleeps when idle — first request after sleep can take ~30–60s.
