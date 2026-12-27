# HelixScope - CAFA-6 Protein Function Predictor

HelixScope is a complete Flask web application built around the supplied CAFA-6 artifacts. It implements the researcher and administrator workflows in the SRS/SDD: secure accounts and RBAC, FASTA validation, protein-function prediction, confidence filtering, searchable MF/BP/CC results, history, CAFA-compatible exports, evaluation reporting, model health, model-version cataloging, profile/password management, user administration, full-index controls, and audit logging.

## What is integrated

- `artifacts/models/`: V2, V3, and V4 model/support files.
- `artifacts/predictions/`: the preview and full V4 prediction submissions.
- `artifacts/diamond/`: DIAMOND databases, FASTA files, hits, and the bundled Linux archive.
- `artifacts/reports/`: training reports and the model-comparison chart used by Evaluation.
- `docs/`: the supplied SRS and SDD documents.
- V2, V3, and V4 are registered in the model catalog. V4 is the active adapter; V2/V3 remain available as evaluation metadata and are not silently presented as runtime inference models.

Important scientific boundary: the supplied joblib is an inference-support bundle, not the original ESM/CNN/Transformer encoder and trained heads. For that reason, the app uses exact supplied V4 scores for recognized CAFA test proteins. A novel sequence uses a clearly labeled 3-mer similarity transfer from the bundled preview; it is shown as exploratory and is not presented as original neural-model inference.

## Project layout

The project is intentionally separated so each folder has one job:

```text
cafa v4/
├── app/                    Web application (API, database models, services, UI)
├── artifacts/              Supplied research files used by the application
│   ├── models/             Model/support artifacts
│   ├── predictions/        V4 prediction tables
│   ├── diamond/            Offline sequence-search artifacts
│   └── reports/            Evaluation reports and chart
├── data/                   Local SQLite database and optional lookup index
├── docs/                   SRS, SDD, and project guide
├── tests/                  Automated integration tests
├── run.py                  Flask entry point
├── start.ps1               One-command Windows launcher
└── requirements.txt        Python dependencies
```

Only `artifacts/`, `data/`, and `app/` are used at runtime. The DIAMOND files are retained for the offline/training workflow and are not loaded into memory for every prediction.

## Quick start on Windows

1. Open PowerShell in this folder.
2. Run `Set-ExecutionPolicy -Scope Process Bypass` if local scripts are blocked.
3. Run `./start.ps1`.
4. Open `http://127.0.0.1:5000`.

On first run, `start.ps1` creates `.env` from `.env.example`, installs an isolated virtual environment, initializes the database, and starts the application. The development administrator is:

- Email: `admin@cafa.local`
- Password: `Admin@CAFA6!`

Change the administrator password and `SECRET_KEY` in `.env` before exposing the server to another machine.

To exercise an exact V4 prediction, click **Load example** on New prediction. The example is:

```fasta
>A0A0C5B5G6 CAFA-6 supplied example
MRWQEMGYIFYPRKLR
```

Uploads must be UTF-8 plain text with a `.fasta`, `.fa`, `.faa`, or `.txt` extension. Use one or more FASTA records (maximum 25); each sequence must contain at least 10 and at most 10,000 amino-acid residues. The first header word becomes the protein identifier. A ready-to-test file is included at `app/static/examples/prediction_example.fasta`.

## Full supplied-prediction index

The application starts immediately with the preview subset. To enable fast exact lookup for all supplied CAFA-6 test proteins, stop the server and run:

```powershell
.\.venv\Scripts\python.exe -m flask --app run.py build-artifact-index --min-score 0.70
```

This streams the 176 MB compressed submission and 98 MB query FASTA from `artifacts/predictions/` and `artifacts/diamond/` into `data/artifact_index.sqlite3`. It stores only terms meeting the chosen confidence threshold and sequence hashes, so the original artifacts remain untouched. Runtime and output size depend on disk speed.

## Database configuration

SQLite is the zero-setup default and is suitable for local demonstration and testing. For the SRS/SDD MySQL deployment, start MySQL 8, create a database and user, and set this in `.env`:

```dotenv
DATABASE_URL=mysql+pymysql://cafa_user:strong-password@127.0.0.1:3306/cafa6
```

Then initialize the tables:

```powershell
.\.venv\Scripts\python.exe -m flask --app run.py init-db
```

The ORM schema is MySQL-compatible and includes users, protein sequences, predictions, many-to-many-style prediction terms, model versions, and audit logs. Parameterized ORM queries protect database operations from SQL injection.

## Main API

All protected endpoints use the same secure session as the browser UI and require the returned CSRF token for state-changing requests.

| Method | Endpoint | Purpose |
|---|---|---|
| `POST` | `/api/auth/register` | Create a researcher account |
| `POST` | `/api/auth/login` | Start a session |
| `GET` | `/api/auth/me` | Current user and CSRF token |
| `POST` | `/api/predictions` | Paste/upload FASTA and run prediction |
| `GET` | `/api/predictions` | Search/filter paginated history (`search`, `category`, `min_score`) |
| `GET` | `/api/predictions/{id}` | Prediction detail |
| `GET` | `/api/predictions/{id}/export?format=tsv` | CAFA-style TSV or JSON export |
| `GET` | `/api/evaluation` | Supplied V4 evaluation evidence |
| `GET` | `/api/evaluation/export?format=json` | Download evaluation evidence as JSON |
| `GET` | `/api/evaluation/export?format=csv` | Download model comparison as CSV |
| `GET` | `/api/model/versions` | List V2/V3/V4 artifact availability |
| `PATCH` | `/api/auth/profile` | Update researcher name or password |
| `GET` | `/api/health` | Database and artifact health |
| `GET` | `/api/admin/system` | Admin-only system metrics |
| `GET` | `/api/admin/models` | Admin-only model catalog and artifact status |
| `PATCH` | `/api/admin/users/{id}` | Admin-only user status/role change |
| `POST` | `/api/admin/model/reload` | Reload artifacts without restarting |
| `POST` | `/api/admin/model/index` | Build the optional full supplied-prediction lookup index |

## Tests

```powershell
.\.venv\Scripts\python.exe -m pytest -q
```

The integration tests cover registration/login, CSRF enforcement, IUPAC validation, exact V4 prediction, history search and filters, profile/password updates, evaluation exports, model cataloging, history ownership, export, and administrator authorization.

## Production checklist

- Replace `SECRET_KEY` and the bootstrap administrator password.
- Use MySQL and a production WSGI server such as Waitress or Gunicorn (Linux).
- Terminate TLS/HTTPS at a reverse proxy and set `SESSION_COOKIE_SECURE=1`.
- Build the full supplied-prediction index.
- Back up MySQL and `data/artifact_index.sqlite3`.
- Keep the `artifacts/` folder private; it contains research model data.
- If the original ESM/CNN/Transformer encoder, feature transforms, trained heads, and training code become available, add them as a new adapter in `app/services/model_service.py` and preserve the existing exact V4 path for reproducibility.
