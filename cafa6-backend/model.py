import os
import re
import json
import hashlib
import threading
import numpy as np
from pathlib import Path

from models.model import TORCH_AVAILABLE, numpy_fallback_predict, ESMHeadModel, EXCLUDED_GO_IDS

if TORCH_AVAILABLE:
    import torch


# Aspect mappings
ASPECT_MAP = {
    "F": "Molecular Function",
    "P": "Biological Process",
    "C": "Cellular Component",
    "MF": "Molecular Function",
    "BP": "Biological Process",
    "CC": "Cellular Component"
}

# Rich dictionary of standard Gene Ontology term names
GO_NAMES = {
    "GO:0005524": "ATP binding",
    "GO:0004672": "protein kinase activity",
    "GO:0004713": "protein tyrosine kinase activity",
    "GO:0006468": "protein phosphorylation",
    "GO:0016020": "membrane",
    "GO:0005634": "nucleus",
    "GO:0005737": "cytoplasm",
    "GO:0005886": "plasma membrane",
    "GO:0003674": "molecular function",
    "GO:0008150": "biological process",
    "GO:0005575": "cellular component",
    "GO:0005488": "binding",
    "GO:0003824": "catalytic activity",
    "GO:0009987": "cellular process",
    "GO:0065007": "biological regulation",
    "GO:0006355": "regulation of transcription, DNA-templated",
    "GO:0006351": "transcription, DNA-templated",
    "GO:0003677": "DNA binding",
    "GO:0003723": "RNA binding",
    "GO:0005515": "protein binding",
    "GO:0008270": "zinc ion binding",
    "GO:0046872": "metal ion binding",
    "GO:0000166": "nucleotide binding",
    "GO:0016740": "transferase activity",
    "GO:0016787": "hydrolase activity",
    "GO:0007165": "signal transduction",
    "GO:0050896": "response to stimulus",
    "GO:0006950": "response to stress",
    "GO:0005654": "nucleoplasm",
    "GO:0005739": "mitochondrion",
    "GO:0005829": "cytosol",
    "GO:0005783": "endoplasmic reticulum",
    "GO:0005794": "Golgi apparatus",
    "GO:0005615": "extracellular space",
    "GO:0016301": "kinase activity",
    "GO:0007049": "cell cycle",
    "GO:0006915": "apoptotic process",
    "GO:0008283": "cell population proliferation",
    "GO:0030154": "cell differentiation",
    "GO:0009889": "regulation of biosynthetic process",
    "GO:0010468": "regulation of gene expression",
    "GO:0010556": "regulation of macromolecule biosynthetic process",
    "GO:0019219": "regulation of nucleobase-containing compound metabolic process",
    "GO:0019220": "regulation of phosphate metabolic process",
    "GO:0019222": "regulation of metabolic process",
    "GO:0031399": "regulation of protein modification process",
    "GO:0032502": "developmental process",
    "GO:0044237": "cellular metabolic process",
    "GO:0044238": "primary metabolic process",
    "GO:0044260": "cellular macromolecule metabolic process",
    "GO:0044267": "cellular protein metabolic process",
    "GO:0071704": "organic substance metabolic process",
    "GO:0016021": "integral component of membrane",
    "GO:0031224": "intrinsic component of membrane",
    "GO:0043226": "organelle",
    "GO:0043227": "membrane-bounded organelle",
    "GO:0043229": "intracellular organelle",
    "GO:0043231": "intracellular membrane-bounded organelle",
    "GO:0005622": "intracellular anatomical structure",
    "GO:0005623": "cell",
    "GO:0044464": "cell part",
    "GO:0044424": "intracellular part",
    "GO:0044444": "cytoplasmic part",
    "GO:0044446": "intracellular organelle part",
    "GO:0003676": "nucleic acid binding",
    "GO:0005102": "signaling receptor binding",
    "GO:0019899": "enzyme binding",
    "GO:0019901": "protein kinase binding",
    "GO:0000287": "magnesium ion binding",
    "GO:0005509": "calcium ion binding",
    "GO:0043167": "ion binding",
    "GO:0043169": "cation binding",
    "GO:0043565": "sequence-specific DNA binding",
    "GO:0003700": "DNA-binding transcription factor activity",
    "GO:0001071": "nucleic acid binding transcription factor activity",
    "GO:0000981": "sequence-specific DNA binding RNA polymerase II transcription factor activity",
    "GO:0004871": "signal transducer activity",
    "GO:0004872": "receptor activity",
    "GO:0005215": "transporter activity",
    "GO:0022857": "transmembrane transporter activity",
    "GO:0005506": "iron ion binding",
    "GO:0008083": "growth factor activity",
    "GO:0005125": "cytokine activity",
    "GO:0004714": "transmembrane receptor protein tyrosine kinase activity",
    "GO:0004715": "non-receptor tyrosine protein kinase activity",
    "GO:0004716": "receptor signaling protein tyrosine kinase activity",
    "GO:0018108": "peptidyl-tyrosine phosphorylation",
    "GO:0018212": "peptidyl-tyrosine modification",
    "GO:0006464": "cellular protein modification process",
    "GO:0036211": "protein modification process",
    "GO:0006796": "phosphate-containing compound metabolic process",
    "GO:0006793": "phosphorus metabolic process",
    "GO:0008284": "positive regulation of cell population proliferation",
    "GO:0042127": "regulation of cell population proliferation",
    "GO:0007166": "cell surface receptor signaling pathway",
    "GO:0007167": "enzyme-linked receptor protein signaling pathway",
    "GO:0007169": "transmembrane receptor protein tyrosine kinase signaling pathway",
    "GO:0008285": "negative regulation of cell population proliferation",
    "GO:0010604": "positive regulation of macromolecule metabolic process",
    "GO:0010605": "negative regulation of macromolecule metabolic process",
    "GO:0010628": "regulation of gene expression, epigenetic",
    "GO:0051173": "positive regulation of nitrogen compound metabolic process",
    "GO:0051252": "regulation of RNA metabolic process",
    "GO:0051254": "positive regulation of RNA metabolic process",
    "GO:0045893": "positive regulation of transcription, DNA-templated",
    "GO:0045892": "negative regulation of transcription, DNA-templated",
    "GO:0000002": "mitochondrial genome maintenance",
    "GO:0000030": "mannosyltransferase activity",
    "GO:0000038": "very long-chain fatty acid metabolic process",
    "GO:0000041": "transition metal ion transport",
    "GO:0000049": "tRNA binding",
    "GO:0000109": "nucleotide-excision repair complex",
    "GO:0000118": "histone deacetylase complex",
    "GO:0000131": "incipient cellular bud site",
    "GO:0000149": "SNARE binding",
    "GO:0000151": "ubiquitin ligase complex",
    "GO:0110165": "cellular anatomical entity"
}


# Per-ontology decision thresholds. These are the Fmax-optimal thresholds from the
# grouped validation in training_report_v4.json (F=0.30, P=0.23, C=0.31). A single
# fixed 0.50-0.75 cutoff hides most correct MF/CC terms.
PER_ASPECT_THRESHOLDS = {
    "Molecular Function": 0.30,
    "Biological Process": 0.23,
    "Cellular Component": 0.31,
}
FALLBACK_THRESHOLD = 0.30

# The head was trained on ESM2-650M (esm2_t33_650M_UR50D) mean-pooled embeddings.
ESM_MODEL_NAME = os.environ.get("CAFA6_ESM_MODEL", "facebook/esm2_t33_650M_UR50D")
ESM_MAX_RESIDUES = int(os.environ.get("CAFA6_ESM_MAX_RESIDUES", "1022"))

# 3-mer Jaccard similarity below this is what unrelated proteins share by chance,
# so annotation transfer from the preview set is only used above it.
MIN_HOMOLOGY_SIMILARITY = 0.30

MODE_MESSAGES = {
    "esm2_head": "Predicted by the trained ESM2 neural head.",
    "precomputed_v4": "Exact match to a protein in the V4 submission; V4 ensemble scores shown.",
    "homology_transfer": "Annotations transferred from a similar protein in the V4 submission.",
    "composition_fallback": (
        "Trained model unavailable. These are amino-acid composition heuristics, "
        "not model predictions."
    ),
}


def describe_mode(mode: str) -> str:
    parts = [MODE_MESSAGES.get(p, p) for p in (mode or "").split("+") if p]
    return " ".join(parts)


def threshold_for(namespace: str, threshold: float | None) -> float:
    if threshold is not None:
        return float(threshold)
    return PER_ASPECT_THRESHOLDS.get(namespace, FALLBACK_THRESHOLD)


class ESM2Embedder:
    """Lazily loads ESM2-650M and returns mean-pooled per-residue embeddings (1280-d)."""

    def __init__(self, model_name: str = ESM_MODEL_NAME):
        self.model_name = model_name
        self.tokenizer = None
        self.model = None
        self.error = None
        self._tried = False
        self._lock = threading.Lock()

    def _ensure(self):
        if self._tried:
            return
        with self._lock:
            if not self._tried:
                self._load()
                self._tried = True

    def _load(self):
        if not TORCH_AVAILABLE:
            self.error = "PyTorch is not installed."
            return
        try:
            from transformers import AutoTokenizer, EsmModel
            print(f"Loading ESM2 encoder {self.model_name} (first run downloads ~2.5 GB)...")
            self.tokenizer = AutoTokenizer.from_pretrained(self.model_name)
            self.model = EsmModel.from_pretrained(self.model_name, add_pooling_layer=False)
            self.model.eval()
            print("ESM2 encoder loaded.")
        except Exception as e:
            self.error = f"Could not load ESM2 encoder {self.model_name}: {e}"
            self.tokenizer = None
            self.model = None
            print(self.error)

    def available(self) -> bool:
        self._ensure()
        return self.model is not None

    def embed(self, sequence: str) -> np.ndarray | None:
        self._ensure()
        if self.model is None:
            return None
        seq = sequence[:ESM_MAX_RESIDUES]
        with torch.no_grad():
            tokens = self.tokenizer(seq, return_tensors="pt", add_special_tokens=True)
            hidden = self.model(**tokens).last_hidden_state[0]
            residues = hidden[1:-1]  # drop <cls> and <eos>, mean over residues
            if residues.shape[0] == 0:
                residues = hidden
            return residues.mean(dim=0).cpu().numpy().astype(np.float32)


class CAFAPredictor:
    """
    Inference engine for the CAFA-6 web app.

    Sources, in order:
      1. Exact match to a protein in the V4 preview submission (real ensemble scores).
      2. Annotation transfer from a clearly similar preview protein.
      3. The trained ESM2 head, run on a real ESM2-650M embedding of the sequence.
    If none of these can run, the composition heuristic is used and labelled as such.
    """

    def __init__(self, backend_root: Path | str | None = None):
        self.backend_root = Path(backend_root) if backend_root is not None else Path(__file__).resolve().parent
        self.project_root = self.backend_root.parent
        self.weights_path = self._find_weights_file()

        self.head_go_terms: list[str] = []
        self.candidate_terms: list[str] = []
        self.term_aspect: dict = {}
        self.go_metadata: dict = {}
        self.preview_predictions: dict = {}
        self.preview_sequences: dict = {}
        self._preview_kmers: dict = {}
        self._seq_hash_to_id: dict = {}

        self.torch_model = None
        self.head_input_dim = 1280
        self.head_error = None
        self.embedder = ESM2Embedder()
        self._loaded = False
        try:
            self.load()
        except Exception as e:
            self.head_error = f"Predictor load failed: {e}"
            print(self.head_error)
            self._loaded = True

    def _find_weights_file(self) -> Path | None:
        candidates = [
            self.backend_root / "models" / "cafa6_v2_esm_head.pth",
            self.backend_root / "models" / "cafa6_v2_esm_head.pt",
            self.project_root / "cafa v4" / "artifacts" / "models" / "cafa6_v2_esm_head.pth",
            self.project_root / "cafa v4" / "artifacts" / "models" / "cafa6_v2_esm_head.pt",
        ]
        for candidate in candidates:
            if candidate.exists():
                print(f"Found CAFA weights at: {candidate.resolve()}")
                return candidate
        print("Could not find cafa6_v2_esm_head.pth; searched:\n" +
              "\n".join(f"  - {p.resolve()}" for p in candidates))
        return None

    def load(self):
        if self._loaded:
            return

        bundle_path = self.project_root / "cafa v4" / "artifacts" / "models" / "cafa6_v4_core_model.joblib"
        if bundle_path.exists():
            import joblib
            bundle = joblib.load(bundle_path)
            self.candidate_terms = list(bundle.get("candidate_terms", []))
            self.term_aspect = dict(bundle.get("term_aspect", {}))

        self._load_go_metadata()
        self._load_head()
        self._load_preview()
        self._loaded = True

    def _load_head(self):
        """Load the trained head exactly as it was saved by torch.save in the notebook."""
        if self.weights_path is None:
            self.head_error = "Trained head weights not found."
            return
        if not TORCH_AVAILABLE:
            self.head_error = "PyTorch is not installed."
            return
        try:
            try:
                checkpoint = torch.load(self.weights_path, map_location="cpu", weights_only=False)
            except TypeError:  # older torch without weights_only
                checkpoint = torch.load(self.weights_path, map_location="cpu")
            state = checkpoint.get("state_dict", checkpoint) if isinstance(checkpoint, dict) else checkpoint
            input_dim = int(checkpoint.get("input_dim", 1280))
            hidden_dim = int(checkpoint.get("hidden_dim", 512))
            output_dim = int(state["network.4.weight"].shape[0])
            dropout = float(checkpoint.get("dropout", 0.25))

            model = ESMHeadModel(input_dim, hidden_dim, output_dim, dropout)
            model.load_state_dict(state)
            model.eval()

            columns = np.asarray(checkpoint.get("output_columns"), dtype=np.int64).ravel()
            if len(columns) != output_dim:
                raise ValueError(f"output_columns has {len(columns)} entries, head has {output_dim} outputs.")
            if not self.candidate_terms or columns.max() >= len(self.candidate_terms):
                raise ValueError(
                    "Cannot map head outputs to GO terms: candidate_terms from "
                    "cafa6_v4_core_model.joblib are missing or too short."
                )
            self.head_go_terms = [self.candidate_terms[i] for i in columns]
            self.head_input_dim = input_dim
            self.torch_model = model
            print(f"Trained ESM2 head loaded: {input_dim} -> {hidden_dim} -> {output_dim} GO terms.")
        except Exception as e:
            self.torch_model = None
            self.head_go_terms = []
            self.head_error = f"Could not load trained head: {e}"
            print(self.head_error)

    def _load_preview(self):
        preview_tsv = self.project_root / "cafa v4" / "artifacts" / "predictions" / "submission_v4_preview.tsv"
        if preview_tsv.exists():
            with preview_tsv.open("r", encoding="utf-8") as f:
                for line in f:
                    parts = line.strip().split("\t")
                    if len(parts) == 3:
                        pid, go, score = parts[0], parts[1], float(parts[2])
                        self.preview_predictions.setdefault(pid, []).append((go, score))

        query_fasta = self.project_root / "cafa v4" / "artifacts" / "diamond" / "diamond_full_query.fasta"
        if not query_fasta.exists():
            return
        wanted = set(self.preview_predictions.keys())

        def store(pid, chunks):
            if pid in wanted:
                seq = "".join(chunks)
                self.preview_sequences[pid] = seq
                self._preview_kmers[pid] = self._kmers(seq)
                self._seq_hash_to_id[hashlib.sha256(seq.encode("ascii")).hexdigest()] = pid

        curr_id, chunks = None, []
        with query_fasta.open("r", encoding="utf-8") as f:
            for line in f:
                if line.startswith(">"):
                    store(curr_id, chunks)
                    curr_id = line[1:].strip().split()[0]
                    chunks = []
                elif curr_id in wanted:
                    chunks.append(line.strip().upper())
        store(curr_id, chunks)

    def _load_go_metadata(self):
        ns_map = {
            "molecular_function": "Molecular Function",
            "biological_process": "Biological Process",
            "cellular_component": "Cellular Component",
            **ASPECT_MAP,
        }
        json_path = self.backend_root / "data" / "go_terms.json"
        if json_path.exists():
            try:
                raw = json.loads(json_path.read_text(encoding="utf-8"))
                if isinstance(raw, dict):
                    for go_id, info in raw.items():
                        if isinstance(info, dict):
                            name = info.get("name") or info.get("term_name")
                            ns = ns_map.get(info.get("namespace"), info.get("namespace"))
                            if name:
                                self.go_metadata[go_id] = {"name": name, "namespace": ns}
                        elif isinstance(info, str) and info:
                            self.go_metadata[go_id] = {"name": info, "namespace": None}
            except Exception as e:
                print(f"Warning: could not load {json_path}: {e}")

    def _resolve_go_info(self, go_code: str) -> tuple[str, str]:
        meta = self.go_metadata.get(go_code, {})
        namespace = (
            ASPECT_MAP.get(self.term_aspect.get(go_code))
            or meta.get("namespace")
            or "Unknown"
        )
        term_name = meta.get("name") or GO_NAMES.get(go_code) or f"Gene Ontology term {go_code}"
        return term_name, namespace

    @staticmethod
    def _kmers(seq: str, k: int = 3) -> set:
        return {seq[i:i + k] for i in range(max(0, len(seq) - k + 1))}

    def _nearest_preview(self, sequence: str) -> tuple[str | None, float]:
        query = self._kmers(sequence)
        if not query or not self._preview_kmers:
            return None, 0.0
        best_id, best_sim = None, 0.0
        for pid, cand in self._preview_kmers.items():
            union = len(query | cand)
            sim = len(query & cand) / union if union else 0.0
            if sim > best_sim:
                best_id, best_sim = pid, sim
        return best_id, best_sim

    @staticmethod
    def _parse_fasta(fasta_string: str, sequence_name: str) -> tuple[str, str]:
        protein_id = sequence_name
        seq_parts = []
        for line in (fasta_string or "").strip().splitlines():
            line = line.strip()
            if not line:
                continue
            if line.startswith(">"):
                tokens = line[1:].split()
                if tokens:
                    first = tokens[0]
                    parts = first.split("|")
                    protein_id = parts[1] if "|" in first and len(parts) > 1 else first
            else:
                seq_parts.append(line)
        clean_seq = "".join(re.findall(r"[A-Z]", "".join(seq_parts).upper()))
        return protein_id, clean_seq

    def _run_head(self, clean_seq: str) -> np.ndarray | None:
        if self.torch_model is None or not clean_seq:
            return None
        embedding = self.embedder.embed(clean_seq)
        if embedding is None:
            return None
        if embedding.shape[-1] != self.head_input_dim:
            print(f"ESM embedding has {embedding.shape[-1]} dims, head expects {self.head_input_dim}.")
            return None
        with torch.no_grad():
            x = torch.from_numpy(embedding).float().unsqueeze(0)
            return self.torch_model(x).squeeze(0).cpu().numpy()

    def predict_with_info(
        self,
        fasta_string: str,
        sequence_name: str = "",
        threshold: float | None = None,
        max_terms: int = 500,
    ) -> tuple[list[dict], dict]:
        """
        Returns (terms, info). threshold=None applies the per-ontology thresholds;
        a number applies that single cutoff to every ontology.
        """
        self.load()
        protein_id, clean_seq = self._parse_fasta(fasta_string, sequence_name)
        scores: dict[str, float] = {}
        sources: list[str] = []
        info = {"matched_protein_id": None, "similarity": None}

        def merge(go_code, score):
            scores[go_code] = max(scores.get(go_code, 0.0), float(score))

        matched_id = next((c for c in (protein_id, sequence_name) if c in self.preview_predictions), None)
        if not matched_id and clean_seq:
            matched_id = self._seq_hash_to_id.get(hashlib.sha256(clean_seq.encode("ascii")).hexdigest())
        if matched_id:
            for go_code, score in self.preview_predictions[matched_id]:
                merge(go_code, score)
            sources.append("precomputed_v4")
            info["matched_protein_id"] = matched_id
            info["similarity"] = 1.0
        else:
            best_id, similarity = self._nearest_preview(clean_seq)
            if best_id and similarity >= MIN_HOMOLOGY_SIMILARITY:
                factor = similarity ** 0.5
                for go_code, score in self.preview_predictions[best_id]:
                    merge(go_code, score * factor)
                sources.append("homology_transfer")
                info["matched_protein_id"] = best_id
                info["similarity"] = round(float(similarity), 4)

        try:
            probs = self._run_head(clean_seq)
        except Exception as e:
            print(f"ESM2 head inference failed: {e}")
            probs = None
        if probs is not None:
            for go_code, prob in zip(self.head_go_terms, probs):
                merge(go_code, prob)
            sources.append("esm2_head")

        if not sources:
            reason = self.head_error or self.embedder.error or "trained model unavailable"
            terms = numpy_fallback_predict(
                fasta_string, sequence_name=sequence_name,
                threshold=threshold if threshold is not None else 0.0,
            )[:max_terms]
            info.update(inference_mode="composition_fallback",
                        message=f"{MODE_MESSAGES['composition_fallback']} ({reason})")
            return terms, info

        terms = []
        for go_code, conf in scores.items():
            if go_code in EXCLUDED_GO_IDS:
                continue
            term_name, namespace = self._resolve_go_info(go_code)
            if conf >= threshold_for(namespace, threshold):
                terms.append({
                    "go_id": go_code,
                    "term_name": term_name,
                    "namespace": namespace,
                    "confidence": round(float(conf), 4),
                })
        terms.sort(key=lambda t: t["confidence"], reverse=True)

        mode = "+".join(sources)
        info.update(inference_mode=mode, message=describe_mode(mode))
        return terms[:max_terms], info

    def predict(self, fasta_string, sequence_name="", threshold=None, max_terms=500) -> list[dict]:
        return self.predict_with_info(fasta_string, sequence_name, threshold, max_terms)[0]


class CompositionPredictor:
    """Used only when PyTorch is not installed. Its output is a heuristic, not a model."""

    def predict_with_info(self, fasta_string, sequence_name="", threshold=None, max_terms=500):
        terms = numpy_fallback_predict(
            fasta_string, sequence_name=sequence_name,
            threshold=threshold if threshold is not None else 0.0,
        )[:max_terms]
        return terms, {
            "inference_mode": "composition_fallback",
            "message": f"{MODE_MESSAGES['composition_fallback']} (PyTorch is not installed)",
            "matched_protein_id": None,
            "similarity": None,
        }

    def predict(self, fasta_string, sequence_name="", threshold=None, max_terms=500):
        return self.predict_with_info(fasta_string, sequence_name, threshold, max_terms)[0]


_predictor = None
_predictor_lock = threading.Lock()


def get_predictor():
    global _predictor
    if _predictor is None:
        with _predictor_lock:
            if _predictor is None:
                try:
                    _predictor = CAFAPredictor() if TORCH_AVAILABLE else CompositionPredictor()
                except Exception as e:
                    print(f"Using composition fallback: {e}")
                    _predictor = CompositionPredictor()
    return _predictor


def warm_up_in_background():
    """Load the head and ESM2 encoder on a background thread so the first request is fast."""
    def _run():
        predictor = get_predictor()
        embedder = getattr(predictor, "embedder", None)
        if embedder is not None:
            embedder.available()
    threading.Thread(target=_run, name="cafa6-warmup", daemon=True).start()
