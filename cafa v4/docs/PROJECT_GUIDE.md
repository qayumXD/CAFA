# HelixScope project guide

## What this project does

HelixScope is a browser application for predicting Gene Ontology (GO) functions for protein sequences. A researcher submits a FASTA sequence, the server validates it, looks up the supplied CAFA-6 V4 evidence, and displays ranked Molecular Function (MF), Biological Process (BP), and Cellular Component (CC) terms.

## How a prediction works

1. The browser sends a pasted or uploaded FASTA file to the Flask API.
2. The FASTA service checks the header, sequence characters, length, and IUPAC amino-acid rules.
3. The V4 model service checks the optional local lookup index first, then the bundled preview data.
4. Recognized CAFA proteins receive their supplied V4 scores. A novel sequence receives a clearly labelled exploratory 3-mer similarity transfer from the preview set.
5. Scores at or above the configured confidence threshold are stored with the user, sequence, model version, and GO aspect.
6. The browser renders the result, lets the researcher filter by MF/BP/CC and score, and provides TSV/JSON export.

## What happens when the project starts

`start.ps1` creates the virtual environment, installs dependencies, creates `.env` from `.env.example` if needed, and starts `run.py`. Flask then:

- creates the SQLite database in `data/cafa_app.db` (or connects to MySQL when `DATABASE_URL` is set);
- creates the tables for users, sequences, predictions, GO terms, model versions, and audit events;
- registers the supplied V2/V3/V4 artifacts from `artifacts/`;
- keeps V4 as the active runtime adapter;
- serves the frontend and JSON API at `http://127.0.0.1:5000`.

## Which folders matter

- `app/` is the source code. `app/api/` contains endpoints, `app/services/` contains FASTA/model logic, and `app/templates/` plus `app/static/` contain the frontend.
- `artifacts/models/` contains model files and support bundles.
- `artifacts/predictions/` contains the supplied V4 prediction tables.
- `artifacts/diamond/` contains offline sequence-search files. These are only needed when building the full lookup index.
- `artifacts/reports/` supplies the Evaluation screen.
- `data/` is generated runtime state. It can be backed up and recreated.
- `docs/` contains the requirements documents and this guide.

## Typical user journey

1. Log in or register as a researcher.
2. Open **New prediction** and click **Load example** or upload/paste FASTA.
3. Review the ranked GO terms and confidence scores.
4. Filter by MF, BP, or CC; adjust the minimum score; export the result if needed.
5. Open **History** to search previous submissions.
6. Open **Evaluation** to view supplied model evidence and download JSON/CSV comparisons.

Administrators also have **Administration**, where they can review users, audit events, model availability, reload metadata, and build the optional full lookup index.

## Exactly what to upload

Upload a UTF-8 plain-text file ending in `.fasta`, `.fa`, `.faa`, or `.txt`. The file may contain one record or a batch of up to 25 records. Each sequence must be at least 10 and at most 10,000 amino-acid residues, with no spaces inside the sequence.

```fasta
>protein_id optional description
MTEYKLVVVGAGGVGKSALTIQLIQNHFVDEYDPTIEDSYRKQ
```

Headers begin with `>` and the first word becomes the protein identifier. Standard amino-acid letters and the accepted IUPAC ambiguity symbols are allowed. DNA-only files, unsupported characters, and binary/non-UTF-8 files are rejected. A ready-to-test file is included at `app/static/examples/prediction_example.fasta` and can also be downloaded from **New prediction**.

## Optional full index

The application works immediately with the preview files. For fast lookup across the complete supplied submission, run:

```powershell
.\.venv\Scripts\python.exe -m flask --app run.py build-artifact-index --min-score 0.70
```

The generated `data/artifact_index.sqlite3` is a local cache. It does not modify the original files in `artifacts/`.
