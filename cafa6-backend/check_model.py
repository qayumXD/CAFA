"""
One-time self-check for the CAFA-6 backend model. Run from cafa6-backend:

    .\\venv\\Scripts\\python.exe check_model.py

It verifies that:
  1. the trained ESM2 head and the V4 bundle load, and the head's GO terms map correctly;
  2. the ESM2-650M encoder loads (first run downloads ~2.5 GB);
  3. the head, run on real ESM2 embeddings, agrees with the V4 ensemble scores shipped in
     submission_v4_preview.tsv for the same proteins.

If the embeddings were computed differently from training, agreement drops to near zero,
so a reasonable agreement here means the integration is producing real predictions.
"""
import collections
import sys
import time

from model import CAFAPredictor, PER_ASPECT_THRESHOLDS, ASPECT_MAP

AGREEMENT_OK = 0.20  # mean F1 between head terms and V4 terms; wrong embeddings give ~0


def main() -> int:
    ok = True
    t = time.time()
    p = CAFAPredictor()
    print(f"[1] Predictor loaded in {time.time() - t:.1f}s")
    print(f"    head terms: {len(p.head_go_terms)}, candidate terms: {len(p.candidate_terms)}")
    mix = collections.Counter(p.term_aspect.get(g) for g in p.head_go_terms)
    print(f"    head ontology mix: {dict(mix)} (expected P=1200, F=700, C=500)")
    if p.torch_model is None or len(p.head_go_terms) != 2400:
        print(f"    FAIL: trained head not loaded: {p.head_error}")
        return 1
    if (mix.get("P"), mix.get("F"), mix.get("C")) != (1200, 700, 500):
        print("    FAIL: head GO-term mapping does not match the notebook configuration")
        ok = False

    t = time.time()
    if not p.embedder.available():
        print(f"[2] FAIL: ESM2 encoder not available: {p.embedder.error}")
        return 1
    print(f"[2] ESM2 encoder ready in {time.time() - t:.1f}s")

    print("[3] Head vs V4 ensemble on bundled proteins")
    scores = collections.defaultdict(list)
    for pid, seq in p.preview_sequences.items():
        probs = p._run_head(seq)
        if probs is None:
            continue
        head = {}
        for go, prob in zip(p.head_go_terms, probs):
            ns = ASPECT_MAP.get(p.term_aspect.get(go))
            if ns and prob >= PER_ASPECT_THRESHOLDS[ns]:
                head.setdefault(ns, set()).add(go)
        head_terms = set(p.head_go_terms)
        v4 = {}
        for go, score in p.preview_predictions.get(pid, []):
            ns = ASPECT_MAP.get(p.term_aspect.get(go))
            # Compare only on terms the head can output.
            if ns and go in head_terms and score >= PER_ASPECT_THRESHOLDS[ns]:
                v4.setdefault(ns, set()).add(go)
        for ns in PER_ASPECT_THRESHOLDS:
            a, b = head.get(ns, set()), v4.get(ns, set())
            if not b:
                continue
            tp = len(a & b)
            prec = tp / len(a) if a else 0.0
            rec = tp / len(b)
            f1 = 2 * prec * rec / (prec + rec) if prec + rec else 0.0
            scores[ns].append(f1)

    if not scores:
        print("    WARN: no bundled proteins to compare against")
    means = []
    for ns, vals in scores.items():
        m = sum(vals) / len(vals)
        means.append(m)
        print(f"    {ns}: mean F1 agreement {m:.3f} over {len(vals)} proteins")
    if means:
        overall = sum(means) / len(means)
        verdict = "OK" if overall >= AGREEMENT_OK else "WARN (embeddings may differ from training)"
        print(f"    overall agreement {overall:.3f}: {verdict}")
        ok = ok and overall >= AGREEMENT_OK

    print("\nRESULT:", "PASS" if ok else "CHECK THE WARNINGS ABOVE")
    return 0 if ok else 2


if __name__ == "__main__":
    sys.exit(main())
