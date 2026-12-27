# Running CAFA-6 on a new device

## What to copy
Copy the whole `CAFA` folder. The backend reads files from `cafa v4/artifacts/`
(`cafa6_v4_core_model.joblib`, `submission_v4_preview.tsv`, `diamond_full_query.fasta`),
so `cafa v4` must stay next to `cafa6-backend`.

Do **not** copy `venv`, `venv_old` or `node_modules`; they only work on the machine that made them.
Copy `cafa6-backend/.env` too if you want the same MongoDB/secrets (or make one from `.env.example`).

## Needs
- Python **3.12**
- Node.js **22 LTS** (Vite 8 needs Node 20.19+ or 22.12+)
- About 4 GB free disk and internet the first time (ESM2-650M is ~2.5 GB, downloaded once)

## 1. Backend (Windows PowerShell)
```powershell
cd CAFA\cafa6-backend
python -m venv venv
.\venv\Scripts\python.exe -m pip install torch==2.16.0 --index-url https://download.pytorch.org/whl/cpu
.\venv\Scripts\python.exe -m pip install -r requirements.txt
```

## 2. One-time model self-check (recommended before the demo)
```powershell
.\venv\Scripts\python.exe check_model.py
```
It downloads ESM2 the first time, then prints `RESULT: PASS` when the trained head loads, the
GO terms map correctly (1200 BP / 700 MF / 500 CC), and its predictions agree with the V4
ensemble scores for the bundled proteins.

## 3. Start the backend
```powershell
.\venv\Scripts\python.exe app.py
```
Runs on http://127.0.0.1:5000.
- MongoDB Atlas only accepts IPs on its Network Access list. If the new device's IP is not
  allowed, the backend waits ~20 s, then uses the local `db/*.json` files instead (works fine).
- `CAFA6_PRELOAD=1` in `.env` loads the model at startup so the first prediction is fast.
- `ADMIN_EMAIL=<email>` in `.env` gives that registered account admin rights at startup.

## 4. Frontend (second terminal)
```powershell
cd CAFA\cafa6-frontend
npm ci
npm run dev
```
Open http://localhost:5173. If the backend is on another machine, create `.env` from
`.env.example` with `VITE_API_URL=http://<backend-ip>:5000/api`, and add the frontend address to
`CORS_ORIGINS` in the backend `.env`.

## What to check in the app
1. Register / log in, submit a sequence (or click the example). The first one is slower.
2. The dashboard banner says **"Predicted by the trained ESM2 neural head."**
   - "composition heuristics (...)" = the model could not run; the reason is in brackets.
   - "Old result from before the model fix" = a job saved before the fix; submit it again.
3. "Share of Predicted Terms" shows count, average and top confidence per ontology.
   BP having the most terms is normal (it is the largest part of Gene Ontology).
4. The Evaluation page shows validation wFmax: mean 0.494, MF 0.564, BP 0.388, CC 0.531.

## Prediction sources (`inference_mode`)
| Mode | Meaning |
|---|---|
| `esm2_head` | Trained ESM2 head on a real ESM2-650M embedding |
| `precomputed_v4` | Exact match to a protein in the V4 submission preview (V4 ensemble scores) |
| `homology_transfer` | Terms borrowed from a similar preview protein (3-mer Jaccard >= 0.30) |
| `composition_fallback` | Model could not run; heuristic guesses, not predictions |

Thresholds per ontology (from validation): MF 0.30, BP 0.23, CC 0.31.
The Evaluation numbers are for the full V4 pipeline on the grouped holdout; the web app
runs the ESM2 head (one part of that pipeline) plus the precomputed V4 scores.
