from __future__ import annotations

import gzip
import hashlib
import json
import math
import os
import sqlite3
import threading
import time
from collections import defaultdict
from pathlib import Path


ASPECT_NAMES = {"F": "MF", "P": "BP", "C": "CC"}
COMMON_GO_NAMES = {
    "GO:0003674": "molecular function",
    "GO:0005488": "binding",
    "GO:0003824": "catalytic activity",
    "GO:0008150": "biological process",
    "GO:0009987": "cellular process",
    "GO:0065007": "biological regulation",
    "GO:0005575": "cellular component",
    "GO:0110165": "cellular anatomical entity",
    "GO:0005737": "cytoplasm",
    "GO:0005634": "nucleus",
    "GO:0005886": "plasma membrane",
}


class ModelService:
    """Integrates the supplied V4 ontology bundle and precomputed CAFA predictions.

    The joblib contains ontology/graph metadata, not the original ESM model weights.
    Exact test proteins use their supplied V4 predictions. Novel inputs use a clearly
    identified k-mer similarity transfer against the preview proteins.
    """

    def __init__(self, artifact_dir: Path, data_dir: Path):
        self.artifact_dir = artifact_dir
        self.data_dir = data_dir
        self.report: dict = {}
        self.term_aspect: dict[str, str] = {}
        self.candidate_count = 0
        self.graph_shape: tuple[int, int] | None = None
        self.preview_predictions: dict[str, list[tuple[str, float]]] = defaultdict(list)
        self.term_names: dict[str, str] = {}
        self.preview_sequences: dict[str, str] = {}
        self._sequence_hash_to_preview_id: dict[str, str] = {}
        self._loaded = False
        self._preview_sequences_loaded = False
        self._lock = threading.RLock()
        self.last_error: str | None = None

    @property
    def index_path(self) -> Path:
        return self.data_dir / "artifact_index.sqlite3"

    @property
    def models_dir(self) -> Path:
        return self.artifact_dir / "models"

    @property
    def predictions_dir(self) -> Path:
        return self.artifact_dir / "predictions"

    @property
    def diamond_dir(self) -> Path:
        return self.artifact_dir / "diamond"

    @property
    def reports_dir(self) -> Path:
        return self.artifact_dir / "reports"

    def ensure_loaded(self) -> None:
        if self._loaded:
            return
        with self._lock:
            if self._loaded:
                return
            try:
                report_path = self.reports_dir / "training_report_v4.json"
                if report_path.exists():
                    self.report = json.loads(report_path.read_text(encoding="utf-8"))

                self._load_term_names()

                core_path = self.models_dir / "cafa6_v4_core_model.joblib"
                if core_path.exists():
                    import joblib

                    bundle = joblib.load(core_path)
                    self.term_aspect = dict(bundle.get("term_aspect", {}))
                    self.candidate_count = len(bundle.get("candidate_terms", []))
                    graph = bundle.get("cooccurrence_graph")
                    self.graph_shape = tuple(graph.shape) if graph is not None else None

                preview_path = self.predictions_dir / "submission_v4_preview.tsv"
                if preview_path.exists():
                    with preview_path.open("r", encoding="utf-8") as stream:
                        for line in stream:
                            parts = line.rstrip("\n").split("\t")
                            if len(parts) != 3:
                                continue
                            protein_id, go_code, score_text = parts
                            self.preview_predictions[protein_id].append((go_code, float(score_text)))
                self._loaded = True
                self.last_error = None
            except Exception as exc:
                self.last_error = f"{type(exc).__name__}: {exc}"
                self._loaded = True

    def reload(self) -> dict:
        with self._lock:
            self._loaded = False
            self._preview_sequences_loaded = False
            self.report = {}
            self.term_aspect = {}
            self.preview_predictions = defaultdict(list)
            self.term_names = {}
            self.preview_sequences = {}
            self._sequence_hash_to_preview_id = {}
            self.last_error = None
        self.ensure_loaded()
        return self.status()

    def status(self) -> dict:
        self.ensure_loaded()
        required = {
            "core_model": self.models_dir / "cafa6_v4_core_model.joblib",
            "training_report": self.reports_dir / "training_report_v4.json",
            "preview_predictions": self.predictions_dir / "submission_v4_preview.tsv",
            "full_predictions": self.predictions_dir / "submission_v4.tsv.gz",
            "test_sequences": self.diamond_dir / "diamond_full_query.fasta",
            "diamond_database": self.diamond_dir / "diamond_full_reference.dmnd",
        }
        files = {
            key: {
                "present": path.exists(),
                "name": str(path.relative_to(self.artifact_dir)),
                "size_mb": round(path.stat().st_size / 1048576, 2)
                if path.exists()
                else 0,
            }
            for key, path in required.items()
        }
        index_meta = self._index_metadata()
        return {
            "ready": self.last_error is None and bool(self.preview_predictions),
            "version": "V4",
            "artifact_dir": str(self.artifact_dir),
            "files": files,
            "candidate_go_terms": self.candidate_count or self.report.get("candidate_go_terms", 0),
            "graph_shape": self.graph_shape,
            "preview_proteins": len(self.preview_predictions),
            "full_index": index_meta,
            "last_error": self.last_error,
            "supported_modes": ["v4_exact", "v4_similarity_transfer"],
            "available_models": self.available_models(),
        }

    def available_models(self) -> list[dict]:
        """Return supplied model generations without loading optional weights."""
        models = [
            ("V2", self.models_dir / "cafa6_v2_esm_head.pt", self.reports_dir / "training_report_v3.json", False),
            ("V3", self.models_dir / "cafa6_v3_core_model.joblib", self.reports_dir / "training_report_v3.json", False),
            ("V4", self.models_dir / "cafa6_v4_core_model.joblib", self.reports_dir / "training_report_v4.json", True),
        ]
        result = []
        for version, artifact, report, active in models:
            result.append(
                {
                    "version": version,
                    "artifact": str(artifact.relative_to(self.artifact_dir)),
                    "artifact_present": artifact.exists(),
                    "artifact_size_mb": round(artifact.stat().st_size / 1048576, 2)
                    if artifact.exists()
                    else 0,
                    "report": str(report.relative_to(self.artifact_dir)),
                    "report_present": report.exists(),
                    "active": active,
                    "inference_ready": active and self.last_error is None and bool(self.preview_predictions),
                    "note": "Active V4 inference adapter"
                    if active
                    else "Evaluation artifact; no runtime adapter is enabled",
                }
            )
        return result

    def evaluation(self) -> dict:
        self.ensure_loaded()
        v4 = self.report.get("v4", {})
        return {
            "model": "V4 DIAMOND + GO graph",
            "data_mode": self.report.get("data_mode"),
            "train_proteins": self.report.get("train_proteins"),
            "test_proteins": self.report.get("test_proteins"),
            "candidate_go_terms": self.report.get("candidate_go_terms"),
            "proxy_wFmax": v4.get("proxy_wFmax"),
            "per_aspect": v4.get("per_aspect", {}),
            "comparison": self.report.get("comparison", []),
            "weights": v4.get("selected_weights", {}),
            "target": v4.get("target"),
            "target_reached": v4.get("target_reached"),
            "shortfall_to_target": v4.get("shortfall_to_target"),
            "claim_rule": self.report.get("claim_rule"),
            "caveat": self.report.get("external_comparison_caveat"),
            "available_models": self.available_models(),
        }

    def predict(self, sequence: str, protein_id: str, threshold: float, max_terms: int = 100) -> dict:
        started = time.perf_counter()
        self.ensure_loaded()
        if self.last_error:
            raise RuntimeError(f"Model artifacts could not be loaded: {self.last_error}")

        normalized_id = self._normalize_protein_id(protein_id)
        matched_id = None
        raw_terms: list[tuple[str, float]] = []
        inference_mode = "v4_exact"
        similarity = 1.0

        for candidate_id in self._id_candidates(normalized_id):
            raw_terms = self._lookup_index(candidate_id) or self.preview_predictions.get(candidate_id, [])
            if raw_terms:
                matched_id = candidate_id
                break

        if not raw_terms:
            sequence_hash = hashlib.sha256(sequence.encode("ascii")).hexdigest()
            indexed_id = self._lookup_sequence_hash(sequence_hash)
            if indexed_id:
                raw_terms = self._lookup_index(indexed_id) or self.preview_predictions.get(indexed_id, [])
                matched_id = indexed_id

        if not raw_terms:
            self._ensure_preview_sequences()
            preview_id = self._sequence_hash_to_preview_id.get(
                hashlib.sha256(sequence.encode("ascii")).hexdigest()
            )
            if preview_id:
                raw_terms = self.preview_predictions.get(preview_id, [])
                matched_id = preview_id

        if not raw_terms:
            inference_mode = "v4_similarity_transfer"
            matched_id, similarity = self._nearest_preview(sequence)
            if matched_id:
                penalty = max(0.0, min(1.0, similarity)) ** 0.35
                raw_terms = [
                    (go_code, score * penalty)
                    for go_code, score in self.preview_predictions.get(matched_id, [])
                ]

        terms = []
        for go_code, score in sorted(raw_terms, key=lambda item: item[1], reverse=True):
            if score < threshold:
                continue
            aspect = self.term_aspect.get(go_code, "P")
            terms.append(
                {
                    "go_code": go_code,
                    "function_name": self.term_names.get(
                        go_code, COMMON_GO_NAMES.get(go_code, f"Gene Ontology term {go_code}")
                    ),
                    "category": ASPECT_NAMES.get(aspect, aspect),
                    "score": round(float(score), 6),
                }
            )
            if len(terms) >= max_terms:
                break

        if raw_terms and not terms:
            message = (
                f"The best model score was {max(score for _, score in raw_terms):.3f}, "
                f"below the selected {threshold:.2f} confidence threshold."
            )
        elif inference_mode == "v4_similarity_transfer":
            message = (
                "Novel sequence: annotations were transferred from the nearest protein in the "
                "supplied V4 preview using 3-mer similarity. Treat these as exploratory."
            )
        else:
            message = "Exact supplied V4 prediction match."

        return {
            "model_version": "V4",
            "inference_mode": inference_mode,
            "matched_protein_id": matched_id,
            "similarity": round(similarity, 6) if similarity is not None else None,
            "confidence_score": max((term["score"] for term in terms), default=0.0),
            "terms": terms,
            "message": message,
            "execution_ms": max(1, round((time.perf_counter() - started) * 1000)),
        }

    def _load_term_names(self) -> None:
        """Load optional GO labels when a deployment provides an ontology export."""
        candidates = (
            self.data_dir / "go_terms.tsv",
            self.data_dir / "go_terms.csv",
            self.data_dir / "go_terms.json",
            self.reports_dir / "go_terms.tsv",
            self.reports_dir / "go_terms.json",
        )
        for path in candidates:
            if not path.exists():
                continue
            try:
                if path.suffix.lower() == ".json":
                    payload = json.loads(path.read_text(encoding="utf-8"))
                    if isinstance(payload, dict):
                        self.term_names.update(
                            {str(key): str(value) for key, value in payload.items() if value}
                        )
                    elif isinstance(payload, list):
                        for row in payload:
                            if isinstance(row, dict) and row.get("go_code") and row.get("name"):
                                self.term_names[str(row["go_code"])] = str(row["name"])
                else:
                    delimiter = "\t" if path.suffix.lower() == ".tsv" else ","
                    with path.open("r", encoding="utf-8", newline="") as stream:
                        header = [part.strip().lower() for part in stream.readline().split(delimiter)]
                        code_index = next(
                            (header.index(key) for key in ("go_code", "go", "id") if key in header),
                            0,
                        )
                        name_index = next(
                            (header.index(key) for key in ("name", "function_name", "term") if key in header),
                            1,
                        )
                        for line in stream:
                            parts = [part.strip() for part in line.rstrip("\n").split(delimiter)]
                            if len(parts) > max(code_index, name_index) and parts[code_index] and parts[name_index]:
                                self.term_names[parts[code_index]] = parts[name_index]
                if self.term_names:
                    return
            except (OSError, ValueError, IndexError, json.JSONDecodeError):
                continue

    def _ensure_preview_sequences(self) -> None:
        if self._preview_sequences_loaded:
            return
        with self._lock:
            if self._preview_sequences_loaded:
                return
            wanted = set(self.preview_predictions)
            fasta_path = self.diamond_dir / "diamond_full_query.fasta"
            if fasta_path.exists() and wanted:
                current_id = None
                chunks: list[str] = []
                with fasta_path.open("r", encoding="utf-8") as stream:
                    for line in stream:
                        if line.startswith(">"):
                            if current_id in wanted:
                                self._save_preview_sequence(current_id, "".join(chunks))
                            current_id = line[1:].strip().split()[0]
                            chunks = []
                        elif current_id in wanted:
                            chunks.append(line.strip().upper())
                    if current_id in wanted:
                        self._save_preview_sequence(current_id, "".join(chunks))
            self._preview_sequences_loaded = True

    def _save_preview_sequence(self, protein_id: str, sequence: str) -> None:
        if not sequence:
            return
        self.preview_sequences[protein_id] = sequence
        digest = hashlib.sha256(sequence.encode("ascii")).hexdigest()
        self._sequence_hash_to_preview_id[digest] = protein_id

    def _nearest_preview(self, sequence: str) -> tuple[str | None, float]:
        self._ensure_preview_sequences()
        query = self._kmers(sequence, 3)
        if not query:
            return None, 0.0
        best_id = None
        best_score = 0.0
        for protein_id, candidate in self.preview_sequences.items():
            candidate_kmers = self._kmers(candidate, 3)
            union = len(query | candidate_kmers)
            score = len(query & candidate_kmers) / union if union else 0.0
            if score > best_score:
                best_id, best_score = protein_id, score
        return best_id, best_score

    @staticmethod
    def _kmers(sequence: str, size: int) -> set[str]:
        return {sequence[index : index + size] for index in range(max(0, len(sequence) - size + 1))}

    @staticmethod
    def _normalize_protein_id(protein_id: str) -> str:
        return (protein_id or "").strip().split()[0][:120]

    @staticmethod
    def _id_candidates(protein_id: str) -> list[str]:
        candidates = [protein_id]
        if "|" in protein_id:
            candidates.extend(part for part in protein_id.split("|") if part)
        return list(dict.fromkeys(candidate for candidate in candidates if candidate))

    def _connect_index(self) -> sqlite3.Connection | None:
        if not self.index_path.exists():
            return None
        connection = sqlite3.connect(self.index_path, timeout=10)
        connection.row_factory = sqlite3.Row
        return connection

    def _lookup_index(self, protein_id: str) -> list[tuple[str, float]]:
        connection = self._connect_index()
        if connection is None:
            return []
        try:
            rows = connection.execute(
                "SELECT go_code, score FROM artifact_predictions WHERE protein_id = ? ORDER BY score DESC",
                (protein_id,),
            ).fetchall()
            return [(row["go_code"], float(row["score"])) for row in rows]
        finally:
            connection.close()

    def _lookup_sequence_hash(self, sequence_hash: str) -> str | None:
        connection = self._connect_index()
        if connection is None:
            return None
        try:
            row = connection.execute(
                "SELECT protein_id FROM artifact_sequences WHERE sequence_hash = ?", (sequence_hash,)
            ).fetchone()
            return str(row["protein_id"]) if row else None
        except sqlite3.OperationalError:
            return None
        finally:
            connection.close()

    def _index_metadata(self) -> dict:
        connection = self._connect_index()
        if connection is None:
            return {"ready": False, "path": str(self.index_path)}
        try:
            rows = connection.execute("SELECT key, value FROM artifact_metadata").fetchall()
            values = {row["key"]: row["value"] for row in rows}
            return {
                "ready": True,
                "path": str(self.index_path),
                "min_score": float(values.get("min_score", 0)),
                "proteins": int(values.get("proteins", 0)),
                "terms": int(values.get("terms", 0)),
                "sequences": int(values.get("sequences", 0)),
                "built_at": values.get("built_at"),
            }
        except sqlite3.OperationalError:
            return {"ready": False, "path": str(self.index_path), "error": "Index is incomplete."}
        finally:
            connection.close()

    def build_full_index(self, min_score: float = 0.70) -> dict:
        submission_path = self.predictions_dir / "submission_v4.tsv.gz"
        fasta_path = self.diamond_dir / "diamond_full_query.fasta"
        if not submission_path.exists() or not fasta_path.exists():
            raise FileNotFoundError("The full submission and query FASTA artifacts are required.")

        self.data_dir.mkdir(parents=True, exist_ok=True)
        temp_path = self.index_path.with_suffix(".building.sqlite3")
        if temp_path.exists():
            temp_path.unlink()
        connection = sqlite3.connect(temp_path)
        connection.execute("PRAGMA journal_mode=WAL")
        connection.execute("PRAGMA synchronous=NORMAL")
        connection.executescript(
            """
            CREATE TABLE artifact_predictions (
                protein_id TEXT NOT NULL,
                go_code TEXT NOT NULL,
                score REAL NOT NULL,
                PRIMARY KEY (protein_id, go_code)
            );
            CREATE INDEX ix_artifact_protein ON artifact_predictions (protein_id, score DESC);
            CREATE TABLE artifact_sequences (
                sequence_hash TEXT PRIMARY KEY,
                protein_id TEXT NOT NULL,
                sequence_length INTEGER NOT NULL
            );
            CREATE TABLE artifact_metadata (key TEXT PRIMARY KEY, value TEXT NOT NULL);
            """
        )

        term_count = 0
        proteins: set[str] = set()
        batch: list[tuple[str, str, float]] = []
        with gzip.open(submission_path, "rt", encoding="utf-8") as stream:
            for line in stream:
                protein_id, go_code, score_text = line.rstrip("\n").split("\t")
                score = float(score_text)
                if score < min_score:
                    continue
                batch.append((protein_id, go_code, score))
                proteins.add(protein_id)
                if len(batch) >= 25000:
                    connection.executemany("INSERT INTO artifact_predictions VALUES (?, ?, ?)", batch)
                    term_count += len(batch)
                    batch.clear()
            if batch:
                connection.executemany("INSERT INTO artifact_predictions VALUES (?, ?, ?)", batch)
                term_count += len(batch)

        sequence_count = 0
        current_id = None
        chunks: list[str] = []
        sequence_batch: list[tuple[str, str, int]] = []

        def queue_sequence(identifier: str | None, parts: list[str]) -> None:
            nonlocal sequence_count
            if not identifier or not parts:
                return
            sequence = "".join(parts)
            digest = hashlib.sha256(sequence.encode("ascii")).hexdigest()
            sequence_batch.append((digest, identifier, len(sequence)))
            sequence_count += 1
            if len(sequence_batch) >= 10000:
                connection.executemany("INSERT OR IGNORE INTO artifact_sequences VALUES (?, ?, ?)", sequence_batch)
                sequence_batch.clear()

        with fasta_path.open("r", encoding="utf-8") as stream:
            for line in stream:
                if line.startswith(">"):
                    queue_sequence(current_id, chunks)
                    current_id = line[1:].strip().split()[0]
                    chunks = []
                else:
                    chunks.append(line.strip().upper())
            queue_sequence(current_id, chunks)
        if sequence_batch:
            connection.executemany("INSERT OR IGNORE INTO artifact_sequences VALUES (?, ?, ?)", sequence_batch)

        metadata = {
            "min_score": str(min_score),
            "proteins": str(len(proteins)),
            "terms": str(term_count),
            "sequences": str(sequence_count),
            "built_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        }
        connection.executemany("INSERT INTO artifact_metadata VALUES (?, ?)", metadata.items())
        connection.commit()
        connection.close()
        os.replace(temp_path, self.index_path)
        return {key: int(value) for key, value in metadata.items() if key in {"proteins", "terms", "sequences"}}
