#!/usr/bin/env python3
"""Render pixel-faithful HelixScope UI mockups using headless Google Chrome.

Mirrors the exact Tailwind design tokens, layout geometry, typography, and real
CAFA-6 preview / evaluation data from cafa6-frontend/ without installing
node_modules (protecting constrained disk space). Outputs 1280x780 PNGs into
docs/fyp_latex/Figures/.
"""
from __future__ import annotations

import json
import subprocess
import tempfile
from collections import Counter
from pathlib import Path

SCRIPT_DIR = Path(__file__).resolve().parent
LATEX_DIR = SCRIPT_DIR.parent
REPO_ROOT = LATEX_DIR.parents[1]
FIG_DIR = LATEX_DIR / "Figures"
FIG_DIR.mkdir(parents=True, exist_ok=True)

REPORT_V4 = REPO_ROOT / "cafa v4" / "artifacts" / "reports" / "training_report_v4.json"
PREVIEW_TSV = REPO_ROOT / "cafa v4" / "artifacts" / "predictions" / "submission_v4_preview.tsv"
GO_TERMS_JSON = REPO_ROOT / "cafa6-backend" / "data" / "go_terms.json"

BASE_CSS = """
* { box-sizing: border-box; margin: 0; padding: 0; }
body {
  width: 1280px; height: 780px; overflow: hidden;
  font-family: 'Inter', 'DejaVu Sans', system-ui, -apple-system, sans-serif;
  background: #EFF4F4; color: #0B2533;
  -webkit-font-smoothing: antialiased;
}
.serif { font-family: 'Georgia', 'Liberation Serif', serif; }
.mono { font-family: 'DejaVu Sans Mono', 'JetBrains Mono', monospace; }
.hero-grad {
  background: radial-gradient(circle at 82% 24%, rgba(20,130,128,.36) 0%, transparent 52%),
              linear-gradient(135deg, #071D2A 0%, #0A2F3F 48%, #0E5C5F 100%);
}
.shell { display: flex; width: 1280px; height: 780px; }
.sidebar {
  width: 248px; background: #0A1F2E; color: #8FA7B3;
  display: flex; flex-direction: column; flex-shrink: 0;
}
.brand { display: flex; align-items: center; gap: 12px; padding: 24px 20px 20px; }
.logo-sq {
  width: 38px; height: 38px; border-radius: 11px;
  background: linear-gradient(135deg, #2DD4BF, #0E8B7C);
  display: flex; align-items: center; justify-content: center;
  box-shadow: 0 6px 16px rgba(45,212,191,.28); color: #fff; font-weight: 800; font-size: 16px;
}
.brand strong { display: block; color: #fff; font-size: 17px; letter-spacing: -0.02em; }
.brand small { display: block; color: #6D8896; font-size: 9px; letter-spacing: .2em; font-weight: 700; margin-top: 2px; }
.nav { flex: 1; padding: 8px 12px; display: flex; flex-direction: column; gap: 5px; }
.nav-item {
  display: flex; align-items: center; gap: 11px; padding: 11px 14px; border-radius: 11px;
  font-size: 13px; font-weight: 500; position: relative;
}
.nav-item.active { background: #0F3B42; color: #fff; font-weight: 600; }
.nav-item.active::before {
  content: ''; position: absolute; left: 0; top: 0; bottom: 0; width: 3px;
  background: #2DD4BF; border-radius: 2px;
}
.nav-dot { width: 16px; height: 16px; border-radius: 4px; background: rgba(255,255,255,.12); display:inline-block; }
.nav-item.active .nav-dot { background: #5EEAD4; }
.profile-box {
  margin: 12px; padding: 11px 12px; border-radius: 14px;
  background: rgba(255,255,255,.04); border: 1px solid rgba(255,255,255,.07);
  display: flex; align-items: center; gap: 10px;
}
.avatar {
  width: 34px; height: 34px; border-radius: 10px; background: #2DD4BF; color: #0A1F2E;
  font-weight: 800; font-size: 11px; display: flex; align-items: center; justify-content: center;
}
.main { flex: 1; display: flex; flex-direction: column; min-width: 0; }
.topbar {
  height: 70px; flex-shrink: 0; background: #fff; border-bottom: 1px solid #E1E9EA;
  padding: 0 32px; display: flex; align-items: center; justify-content: space-between;
}
.eyebrow { font-size: 10px; font-weight: 700; letter-spacing: .18em; color: #0F766E; text-transform: uppercase; }
.eyebrow-dark { font-size: 10px; font-weight: 700; letter-spacing: .18em; color: #5EEAD4; text-transform: uppercase; }
.btn-primary {
  background: #0E8B7C; color: #fff; border-radius: 13px; padding: 10px 18px;
  font-size: 12.5px; font-weight: 600; box-shadow: 0 8px 18px rgba(14,139,124,.22); display: inline-flex; align-items: center; gap: 6px;
}
.btn-outline {
  background: #fff; color: #0B2533; border: 1px solid #DCE5E6; border-radius: 12px;
  padding: 8px 14px; font-size: 12px; font-weight: 600;
}
.content { flex: 1; padding: 24px 32px; display: flex; flex-direction: column; gap: 18px; }
.card {
  background: #fff; border: 1px solid #E1E9EA; border-radius: 20px;
  box-shadow: 0 8px 24px rgba(11,37,51,.05);
}
.pill {
  display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px;
  border-radius: 999px; font-size: 11px; font-weight: 600; border: 1px solid;
}
.pill-mf { background: #DDF3EE; color: #0F766E; border-color: #B5E8DD; }
.pill-bp { background: #FEF6E6; color: #8A5A0B; border-color: #F2DFB5; }
.pill-cc { background: #EBF2FE; color: #2F6FDB; border-color: #C9DCFA; }
.pill-dark { background: rgba(15,59,66,.1); color: #0F3B42; border-color: rgba(15,59,66,.2); }
.pill-ok { background: #DDF3EE; color: #0F9F6E; border-color: #B5E8DD; }
table { width: 100%; border-collapse: collapse; }
th {
  background: #F3F7F7; color: #5B6F7A; font-size: 10px; letter-spacing: .12em;
  text-transform: uppercase; font-weight: 700; text-align: left; padding: 10px 16px;
  border-bottom: 1px solid #E1E9EA;
}
td { padding: 10px 16px; border-bottom: 1px solid #EEF3F3; font-size: 12px; }
.bar-track { background: #E3ECEC; border-radius: 999px; height: 6px; overflow: hidden; }
.bar-fill { height: 6px; border-radius: 999px; }
"""


def wrap_shell(active: str, eyebrow: str, title: str, content_html: str, is_admin: bool = False) -> str:
    items = [
        ("overview", "Overview"),
        ("submit", "New prediction"),
        ("history", "History"),
        ("evaluation", "Evaluation"),
    ]
    if is_admin:
        items.append(("admin", "Administration"))
    nav_html = "".join(
        f'<div class="nav-item {"active" if k == active else ""}"><span class="nav-dot"></span><span>{lbl}</span></div>'
        for k, lbl in items
    )
    role_lbl = "Admin" if is_admin else "Researcher"
    initials = "AD" if is_admin else "RS"
    user_lbl = "System Administrator" if is_admin else "Researcher Account"
    return f"""<!doctype html><html><head><meta charset="utf-8"><style>{BASE_CSS}</style></head>
<body><div class="shell">
  <aside class="sidebar">
    <div class="brand"><div class="logo-sq">H</div><div><strong>HelixScope</strong><small>CAFA-6 PREDICTOR</small></div></div>
    <nav class="nav">{nav_html}</nav>
    <div class="profile-box">
      <div class="avatar">{initials}</div>
      <div style="min-width:0"><div style="color:#fff;font-size:12px;font-weight:600">{user_lbl}</div><div style="color:#8FA7B3;font-size:10.5px">{role_lbl}</div></div>
    </div>
  </aside>
  <main class="main">
    <header class="topbar">
      <div><div class="eyebrow">{eyebrow}</div><div class="serif" style="font-size:23px;font-weight:600;margin-top:2px">{title}</div></div>
      <div class="btn-primary">New prediction</div>
    </header>
    <div class="content">{content_html}</div>
  </main>
</div></body></html>"""


def page_login() -> str:
    return f"""<!doctype html><html><head><meta charset="utf-8"><style>{BASE_CSS}</style></head>
<body><div style="display:grid;grid-template-columns:1fr 1fr;width:1280px;height:780px;background:#fff">
  <div class="hero-grad" style="padding:46px 52px;color:#fff;display:flex;flex-direction:column;justify-content:space-between;position:relative;overflow:hidden">
    <div style="position:absolute;width:420px;height:420px;border-radius:50%;border:1px solid rgba(255,255,255,.07);bottom:-190px;left:-60px"></div>
    <div style="position:absolute;width:360px;height:360px;border-radius:50%;border:1px solid rgba(94,234,212,.09);top:-130px;right:-110px"></div>
    <div style="display:flex;align-items:center;gap:12px;position:relative">
      <div class="logo-sq">H</div><div><strong style="font-size:18px;display:block">HelixScope</strong><small style="font-size:9px;letter-spacing:.2em;color:#8FA7B3;font-weight:700">CAFA-6 PREDICTOR</small></div>
    </div>
    <div style="position:relative;max-width:460px">
      <div class="eyebrow-dark" style="margin-bottom:14px">AI-ASSISTED FUNCTIONAL ANNOTATION</div>
      <h1 class="serif" style="font-size:44px;line-height:1.08;font-weight:500">Turn protein sequences into research-ready insight.</h1>
      <p style="color:#B7CDD4;font-size:14px;line-height:1.6;margin-top:18px">Validate FASTA data, explore Gene Ontology predictions, compare model performance, and preserve a reproducible history in one focused workspace.</p>
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:22px;margin-top:36px">
        <div><div style="font-size:22px;font-weight:700">3</div><div style="font-size:9.5px;letter-spacing:.15em;color:#8FA7B3;margin-top:3px">GO ONTOLOGIES</div></div>
        <div><div style="font-size:22px;font-weight:700">IUPAC</div><div style="font-size:9.5px;letter-spacing:.15em;color:#8FA7B3;margin-top:3px">VALIDATED INPUT</div></div>
        <div><div style="font-size:22px;font-weight:700">JWT</div><div style="font-size:9.5px;letter-spacing:.15em;color:#8FA7B3;margin-top:3px">SECURED ACCESS</div></div>
      </div>
    </div>
    <div style="font-size:11.5px;color:#7D9BA6;position:relative">Final Year Project &middot; COMSATS University Islamabad, Vehari Campus</div>
  </div>
  <div style="display:flex;align-items:center;justify-content:center;padding:56px">
    <div style="width:390px">
      <div class="eyebrow">SECURE RESEARCH WORKSPACE</div>
      <h2 class="serif" style="font-size:32px;font-weight:500;margin-top:8px">Welcome back</h2>
      <p style="color:#5B6F7A;font-size:13.5px;margin-top:6px">Sign in to continue your protein analysis.</p>
      <div style="display:grid;grid-template-columns:1fr 1fr;padding:4px;background:#EFF4F4;border:1px solid #E1E9EA;border-radius:12px;margin:26px 0 22px">
        <div style="background:#fff;border-radius:8px;padding:9px;text-align:center;font-size:13px;font-weight:600;box-shadow:0 1px 3px rgba(0,0,0,.06)">Sign in</div>
        <div style="padding:9px;text-align:center;font-size:13px;color:#5B6F7A;font-weight:500">Create account</div>
      </div>
      <div style="margin-bottom:16px">
        <div style="font-size:11.5px;font-weight:600;margin-bottom:6px">Username or Email</div>
        <div style="height:44px;border:1px solid #DCE5E6;border-radius:11px;padding:0 14px;display:flex;align-items:center;color:#0B2533;font-size:13px">researcher@example.com</div>
      </div>
      <div style="margin-bottom:22px">
        <div style="display:flex;justify-content:space-between;font-size:11.5px;margin-bottom:6px"><span style="font-weight:600">Password</span><span style="color:#0E8B7C;font-weight:500">Forgot password?</span></div>
        <div style="height:44px;border:1px solid #DCE5E6;border-radius:11px;padding:0 14px;display:flex;align-items:center;color:#8FA7B3;font-size:16px;letter-spacing:3px">&bull;&bull;&bull;&bull;&bull;&bull;&bull;&bull;&bull;&bull;</div>
      </div>
      <div class="btn-primary" style="width:100%;height:46px;justify-content:space-between;padding:0 20px;font-size:14px"><span>Sign In</span><span>&rarr;</span></div>
    </div>
  </div>
</div></body></html>"""


def page_overview() -> str:
    content = """
    <div class="hero-grad" style="border-radius:20px;padding:28px 34px;color:#fff;position:relative;overflow:hidden">
      <div style="position:absolute;width:240px;height:240px;border-radius:50%;border:1px solid rgba(255,255,255,.08);right:-60px;top:-70px"></div>
      <div class="eyebrow-dark">CAFA-6 FUNCTIONAL ANNOTATION</div>
      <div class="serif" style="font-size:31px;font-weight:500;margin-top:8px;max-width:650px;line-height:1.15">Welcome, Researcher. What will you discover today?</div>
      <p style="color:#B7CDD4;font-size:13.5px;margin-top:10px;max-width:560px">Submit raw amino-acid sequences, inspect Gene Ontology assignments, and keep every analysis reproducible.</p>
      <div style="display:flex;gap:12px;margin-top:20px">
        <div class="btn-primary">Start a prediction &rarr;</div>
        <div style="padding:10px 18px;border-radius:13px;border:1px solid rgba(255,255,255,.22);background:rgba(255,255,255,.07);font-size:12.5px;font-weight:600">View model evidence</div>
      </div>
    </div>
    <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:16px">
      <div class="card" style="padding:18px 20px"><div style="font-size:10px;font-weight:700;letter-spacing:.14em;color:#5B6F7A">SAVED SEQUENCES</div><div class="mono" style="font-size:28px;font-weight:700;margin-top:10px">17</div><div style="font-size:11px;color:#5B6F7A;margin-top:4px">Preview proteins bundled</div></div>
      <div class="card" style="padding:18px 20px"><div style="font-size:10px;font-weight:700;letter-spacing:.14em;color:#5B6F7A">CANDIDATE TERMS</div><div class="mono" style="font-size:28px;font-weight:700;margin-top:10px">40,122</div><div style="font-size:11px;color:#5B6F7A;margin-top:4px">V4 ontology vocabulary</div></div>
      <div class="card" style="padding:18px 20px"><div style="font-size:10px;font-weight:700;letter-spacing:.14em;color:#5B6F7A">LIVE HEAD TERMS</div><div class="mono" style="font-size:28px;font-weight:700;margin-top:10px">2,400</div><div style="font-size:11px;color:#5B6F7A;margin-top:4px">1200 BP / 700 MF / 500 CC</div></div>
      <div class="card" style="padding:18px 20px"><div style="font-size:10px;font-weight:700;letter-spacing:.14em;color:#5B6F7A">VALIDATION WFMAX</div><div class="mono" style="font-size:28px;font-weight:700;margin-top:10px;color:#0E8B7C">0.494</div><div style="font-size:11px;color:#5B6F7A;margin-top:4px">V4 model, grouped holdout</div></div>
    </div>
    <div class="card" style="padding:20px 24px">
      <div class="eyebrow">A SIMPLE WORKFLOW</div>
      <div class="serif" style="font-size:20px;font-weight:500;margin-top:4px">From sequence to insight</div>
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:14px;margin-top:14px">
        <div style="border:1px solid #E1E9EA;border-radius:14px;padding:14px 16px;background:#FAFDFD;display:flex;gap:12px;align-items:flex-start"><span class="mono" style="background:#DDF3EE;color:#0E8B7C;font-size:11px;font-weight:700;padding:4px 8px;border-radius:7px">01</span><div><div style="font-size:13px;font-weight:600">Upload FASTA</div><div style="font-size:11.5px;color:#5B6F7A;margin-top:3px">Paste a sequence or load an example</div></div></div>
        <div style="border:1px solid #E1E9EA;border-radius:14px;padding:14px 16px;background:#FAFDFD;display:flex;gap:12px;align-items:flex-start"><span class="mono" style="background:#DDF3EE;color:#0E8B7C;font-size:11px;font-weight:700;padding:4px 8px;border-radius:7px">02</span><div><div style="font-size:13px;font-weight:600">Review predictions</div><div style="font-size:11.5px;color:#5B6F7A;margin-top:3px">Filter GO terms by aspect &amp; confidence</div></div></div>
        <div style="border:1px solid #E1E9EA;border-radius:14px;padding:14px 16px;background:#FAFDFD;display:flex;gap:12px;align-items:flex-start"><span class="mono" style="background:#DDF3EE;color:#0E8B7C;font-size:11px;font-weight:700;padding:4px 8px;border-radius:7px">03</span><div><div style="font-size:13px;font-weight:600">Export evidence</div><div style="font-size:11.5px;color:#5B6F7A;margin-top:3px">Download CSV, TSV, and evaluation data</div></div></div>
      </div>
    </div>
    <div class="card" style="padding:18px 24px">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px"><div class="serif" style="font-size:19px;font-weight:500">Recent analyses (sample preview IDs)</div><div style="color:#0E8B7C;font-size:12px;font-weight:600">View all &rarr;</div></div>
      <div style="display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px solid #EEF3F3;font-size:12.5px"><div><strong>A0A0C5B5G6</strong> <span class="mono" style="color:#5B6F7A;font-size:11px">&nbsp;16 residues &middot; precomputed_v4</span></div><span class="pill pill-ok">Completed</span></div>
      <div style="display:flex;justify-content:space-between;padding:8px 0;font-size:12.5px"><div><strong>sp|P00519|ABL1_HUMAN</strong> <span class="mono" style="color:#5B6F7A;font-size:11px">&nbsp;Tyrosine-protein kinase ABL1</span></div><span class="pill pill-ok">Example</span></div>
    </div>"""
    return wrap_shell("overview", "RESEARCH WORKSPACE", "Overview", content)


def page_submit() -> str:
    content = """
    <div>
      <div class="eyebrow">PROTEIN ANNOTATION INPUT</div>
      <div class="serif" style="font-size:28px;font-weight:500;margin-top:4px">Submit Sequence</div>
      <div style="font-size:13px;color:#5B6F7A;margin-top:4px">Enter a protein sequence in FASTA format for Gene Ontology function prediction.</div>
    </div>
    <div class="card" style="padding:26px 30px;display:flex;flex-direction:column;gap:18px">
      <div>
        <div style="font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;margin-bottom:7px">Sequence Name (Optional)</div>
        <div style="height:44px;border:1px solid #DCE5E6;border-radius:11px;padding:0 14px;display:flex;align-items:center;font-size:13px;color:#0B2533">ABL1_HUMAN (Tyrosine-protein kinase)</div>
      </div>
      <div>
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
          <div style="font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase">FASTA Input</div>
          <span class="pill pill-mf" style="padding:5px 12px">&#10024; Load Example</span>
        </div>
        <div class="mono" style="border:1.5px solid #0F9F6E;background:#F8FAFA;border-radius:13px;padding:16px 18px;font-size:12px;line-height:1.65;color:#0B2533;height:260px;overflow:hidden">
          &gt;sp|P00519|ABL1_HUMAN Tyrosine-protein kinase ABL1<br>
          MLEICLKLVGCKSKKGLSSSSSCYLEEALQRPVASDFEPQGLSEAARWNSKENLLAGPSE<br>
          NDPNLFVALYDFVASGDNTLSITKGEKLRVLGYNHNGEWCEAQTKNGQGWVPSNYITPVN<br>
          SLEKHSWYHGPVSRNAAEYLLSSGINGSFLVRESESSPGQRSISLRYEGRVYHYRINTAS<br>
          DGKLYVSSESRFNTLAELVHHHSTVADGLITTLHYPAPKRNKPTVYGVSPNYDKWEMERT<br>
          DITMKHKLGGGQYGEVYEGVWKKYSLTVAVKTLKEDTMEVEEFLKEAAVMKEIKHPNLVQ<br>
          LLGVCTREPPFYIITEFMTYGNLLDYLRECNRQEVNAVVLLYMATQISSAMEYLEKKNFI<br>
          HRDLAARNCLVGENHLVKVADFGLSRLMTGDTYTAHAGAKFPIKWTAPESLAYNKFSIKS<br>
          DVWAFGVLLWEIATYGMSPYPGIDLSQVYELLEKDYRMERPEGCPEKVYELMRACWQWNP
        </div>
        <div style="margin-top:9px;color:#0F9F6E;font-size:12.5px;font-weight:600">&#10003; Valid FASTA format containing standard amino acids.</div>
      </div>
      <div style="display:flex;justify-content:flex-end"><div class="btn-primary" style="padding:12px 26px;font-size:13.5px">Run Prediction &rarr;</div></div>
    </div>"""
    return wrap_shell("submit", "NEW ANALYSIS", "New prediction", content)


def page_results(preview_path: Path, go_data: dict) -> str:
    rows = []
    with preview_path.open("r", encoding="utf-8") as f:
        for line in f:
            p = line.rstrip("\n").split("\t")
            if len(p) == 3 and p[0] == "A0A0C5B5G6":
                go_id, sc = p[1], float(p[2])
                if go_id in {"GO:0005575", "GO:0008150", "GO:0003674", "GO:0044237", "GO:0009987"}:
                    continue
                meta = go_data.get(go_id, {})
                ns = meta.get("namespace", "Biological Process")
                code = "MF" if "Molecular" in ns else ("CC" if "Cellular" in ns else "BP")
                rows.append((go_id, code, meta.get("name", go_id), sc))
    rows.sort(key=lambda x: -x[3])
    avg_pct = 100.0 * sum(r[3] for r in rows) / max(1, len(rows))
    ns_counts = Counter(r[1] for r in rows)
    total = len(rows)

    top8 = rows[:8]
    colors = ["#0E8B7C", "#109686", "#14A392", "#1BAE9C", "#24BAA8", "#2DD4BF", "#2F6FDB", "#2F6FDB"]
    bar_html = "".join(
        f'<div style="display:flex;flex-direction:column;align-items:center;flex:1;gap:5px;justify-content:flex-end;height:148px">'
        f'<div class="mono" style="font-size:9px;color:#5B6F7A">{r[3]*100:.0f}%</div>'
        f'<div style="width:72%;height:{max(12, int(r[3]*112))}px;background:{colors[i]};border-radius:5px 5px 0 0"></div>'
        f'<div class="mono" style="font-size:8.2px;color:#5B6F7A">{r[0][3:]}</div></div>'
        for i, r in enumerate(top8)
    )
    table_rows = "".join(
        f'<tr><td class="mono" style="color:#2F6FDB;font-weight:600">{r[0]}</td>'
        f'<td><span class="pill pill-{r[1].lower()}">{r[1]}</span></td>'
        f'<td>{r[2] if len(r[2]) <= 50 else r[2][:47] + "..."}</td>'
        f'<td><div style="display:flex;align-items:center;gap:8px"><div class="bar-track" style="width:88px"><div class="bar-fill" style="width:{r[3]*100:.1f}%;background:#0E8B7C"></div></div><span class="mono" style="font-weight:600">{r[3]*100:.0f}%</span></div></td></tr>'
        for r in rows[:5]
    )
    # SVG ring math
    r_svg = 38
    circ = 2 * 3.14159 * r_svg
    offset = circ * (1 - avg_pct / 100.0)
    mf_pct = round(100 * ns_counts["MF"] / total)
    bp_pct = round(100 * ns_counts["BP"] / total)
    cc_pct = round(100 * ns_counts["CC"] / total)

    content = f"""
    <div class="hero-grad" style="border-radius:20px;padding:22px 28px;color:#fff;display:flex;justify-content:space-between;align-items:center">
      <div>
        <div style="display:flex;gap:10px;align-items:center">
          <span class="pill" style="background:rgba(255,255,255,.12);color:#5EEAD4;border-color:rgba(255,255,255,.18)">&#9679; Completed</span>
          <span class="mono" style="font-size:11px;color:#B7CDD4">inference_mode: <strong style="color:#fff">precomputed_v4</strong></span>
        </div>
        <div class="serif" style="font-size:28px;font-weight:500;margin-top:8px">A0A0C5B5G6 (Preview Protein)</div>
        <div style="font-size:12px;color:#B7CDD4;margin-top:4px">{total} Gene Ontology terms shown &middot; Exact match to a protein in the V4 submission; V4 ensemble scores shown.</div>
      </div>
      <div style="position:relative;width:96px;height:96px">
        <svg width="96" height="96" style="transform:rotate(-90deg)">
          <circle cx="48" cy="48" r="{r_svg}" fill="none" stroke="rgba(255,255,255,.16)" stroke-width="7"/>
          <circle cx="48" cy="48" r="{r_svg}" fill="none" stroke="#5EEAD4" stroke-width="7" stroke-linecap="round"
                  stroke-dasharray="{circ:.1f}" stroke-dashoffset="{offset:.1f}"/>
        </svg>
        <div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center">
          <span class="mono" style="font-size:16px;font-weight:700">{avg_pct:.1f}%</span>
          <span style="font-size:8px;letter-spacing:.12em;color:#B7CDD4">AVG SCORE</span>
        </div>
      </div>
    </div>
    <div style="display:grid;grid-template-columns:1.85fr 1fr;gap:16px">
      <div class="card" style="padding:18px 22px">
        <div class="eyebrow">CONFIDENCE DISTRIBUTION</div>
        <div class="serif" style="font-size:18px;font-weight:500;margin:3px 0 8px">Top Predicted Functions (A0A0C5B5G6)</div>
        <div style="display:flex;align-items:flex-end;gap:8px;padding-top:8px;border-bottom:1px solid #E1E9EA">{bar_html}</div>
      </div>
      <div class="card" style="padding:18px 22px;display:flex;flex-direction:column;justify-content:space-between">
        <div>
          <div class="eyebrow">ASPECT BREAKDOWN</div>
          <div class="serif" style="font-size:18px;font-weight:500;margin:3px 0 12px">Share of Predicted Terms</div>
          <div style="margin-bottom:10px"><div style="display:flex;justify-content:space-between;font-size:11.5px;margin-bottom:4px"><strong>Molecular Function</strong><span class="mono">{ns_counts['MF']} &middot; {mf_pct}%</span></div><div class="bar-track"><div class="bar-fill" style="width:{mf_pct}%;background:#0E8B7C"></div></div></div>
          <div style="margin-bottom:10px"><div style="display:flex;justify-content:space-between;font-size:11.5px;margin-bottom:4px"><strong>Biological Process</strong><span class="mono">{ns_counts['BP']} &middot; {bp_pct}%</span></div><div class="bar-track"><div class="bar-fill" style="width:{bp_pct}%;background:#D99A3D"></div></div></div>
          <div><div style="display:flex;justify-content:space-between;font-size:11.5px;margin-bottom:4px"><strong>Cellular Component</strong><span class="mono">{ns_counts['CC']} &middot; {cc_pct}%</span></div><div class="bar-track"><div class="bar-fill" style="width:{cc_pct}%;background:#2F6FDB"></div></div></div>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;margin-top:12px"><span class="mono" style="font-size:11px;color:#5B6F7A">Total: {total} terms</span><span class="btn-outline">Export CSV</span></div>
      </div>
    </div>
    <div class="card" style="overflow:hidden">
      <div style="padding:12px 20px;display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #E1E9EA">
        <div class="serif" style="font-size:17px;font-weight:500">Detailed GO Terms</div>
        <div style="display:flex;gap:6px"><span style="background:#0E8B7C;color:#fff;font-size:11px;font-weight:600;padding:5px 11px;border-radius:8px">All</span><span class="btn-outline" style="padding:4px 10px;font-size:11px">MF</span><span class="btn-outline" style="padding:4px 10px;font-size:11px">BP</span><span class="btn-outline" style="padding:4px 10px;font-size:11px">CC</span></div>
      </div>
      <table><thead><tr><th>GO ID</th><th>Aspect</th><th>Term Name</th><th>Confidence</th></tr></thead><tbody>{table_rows}</tbody></table>
    </div>"""
    return wrap_shell("dashboard", "FUNCTIONAL ANNOTATION", "Prediction result", content)


def page_evaluation(v4: dict) -> str:
    vm = v4["v4"]
    mf, bp, cc = vm["per_aspect"]["F"], vm["per_aspect"]["P"], vm["per_aspect"]["C"]
    comp = list(reversed(v4["comparison"]))
    # SVG grouped bar
    def bars_for(row, label):
        vals = [("MF", row["MF wFmax"], "#0E8B7C"), ("BP", row["BP wFmax"], "#D99A3D"), ("CC", row["CC wFmax"], "#2F6FDB")]
        inner = "".join(
            f'<div style="display:flex;flex-direction:column;align-items:center;gap:3px;justify-content:flex-end;height:165px">'
            f'<span class="mono" style="font-size:8.5px;color:#5B6F7A">{v:.3f}</span>'
            f'<div style="width:26px;height:{int(v*210)}px;background:{c};border-radius:4px 4px 0 0"></div></div>'
            for _, v, c in vals
        )
        return f'<div style="display:flex;flex-direction:column;align-items:center;flex:1"><div style="display:flex;gap:5px;align-items:flex-end;border-bottom:1px solid #E1E9EA;padding:0 12px">{inner}</div><div style="font-size:10.5px;color:#5B6F7A;margin-top:6px;text-align:center">{label}</div></div>'

    comp_html = "".join(bars_for(r, r["Model"].replace(" export-equivalent", " (exp-eq)")) for r in comp)

    content = f"""
    <div>
      <div class="eyebrow">VALIDATED EVIDENCE</div>
      <div class="serif" style="font-size:28px;font-weight:500;margin-top:3px">Model Evaluation</div>
      <div style="font-size:12.5px;color:#5B6F7A;margin-top:3px">V4 DIAMOND + GO graph: weighted Fmax (proxy wFmax, grouped holdout) on 4,000 held-out proteins (trained on 82,404). Source: <span class="mono">training_report_v4.json</span></div>
    </div>
    <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:16px">
      <div class="hero-grad" style="border-radius:20px;padding:22px 24px;color:#fff">
        <div class="eyebrow-dark">MEAN WFMAX</div>
        <div class="mono" style="font-size:36px;font-weight:700;margin-top:10px">{vm["proxy_wFmax"]:.3f}</div>
        <div style="background:rgba(255,255,255,.16);height:6px;border-radius:999px;margin-top:12px"><div style="background:#2DD4BF;height:6px;border-radius:999px;width:{vm['proxy_wFmax']*100:.1f}%"></div></div>
        <div style="font-size:11px;color:#B7CDD4;margin-top:7px">Target 0.50 (shortfall 0.0058)</div>
      </div>
      <div class="card" style="padding:22px 24px"><div style="font-size:10px;font-weight:700;letter-spacing:.14em;color:#5B6F7A">TRAIN PROTEINS</div><div class="mono" style="font-size:32px;font-weight:700;margin-top:12px">82,404</div><div style="font-size:11.5px;color:#5B6F7A;margin-top:6px">224,309 test proteins (100% covered)</div></div>
      <div class="card" style="padding:22px 24px"><div style="font-size:10px;font-weight:700;letter-spacing:.14em;color:#5B6F7A">CANDIDATE GO TERMS</div><div class="mono" style="font-size:32px;font-weight:700;margin-top:12px">40,122</div><div style="font-size:11.5px;color:#5B6F7A;margin-top:6px">5,000 terms in GO co-occurrence graph</div></div>
    </div>
    <div class="card" style="padding:20px 24px">
      <div class="eyebrow">PER ONTOLOGY</div>
      <div class="serif" style="font-size:20px;font-weight:500;margin:3px 0 12px">Fmax, Precision and Recall</div>
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:14px">
        <div style="background:#F8FAFA;border:1px solid #E1E9EA;border-radius:14px;padding:14px 16px"><div style="font-size:10px;font-weight:700;color:#5B6F7A;letter-spacing:.12em">MOLECULAR FUNCTION (MF)</div><div class="mono" style="font-size:26px;font-weight:700;color:#0E8B7C;margin-top:4px">{mf['fmax']:.3f}</div><div class="bar-track" style="margin:8px 0"><div class="bar-fill" style="width:{mf['fmax']*100:.1f}%;background:#0E8B7C"></div></div><div class="mono" style="font-size:10.5px;color:#5B6F7A">P {mf['precision']:.3f} &middot; R {mf['recall']:.3f} &middot; thr {mf['threshold']:.2f}</div></div>
        <div style="background:#F8FAFA;border:1px solid #E1E9EA;border-radius:14px;padding:14px 16px"><div style="font-size:10px;font-weight:700;color:#5B6F7A;letter-spacing:.12em">BIOLOGICAL PROCESS (BP)</div><div class="mono" style="font-size:26px;font-weight:700;color:#8A5A0B;margin-top:4px">{bp['fmax']:.3f}</div><div class="bar-track" style="margin:8px 0"><div class="bar-fill" style="width:{bp['fmax']*100:.1f}%;background:#D99A3D"></div></div><div class="mono" style="font-size:10.5px;color:#5B6F7A">P {bp['precision']:.3f} &middot; R {bp['recall']:.3f} &middot; thr {bp['threshold']:.2f}</div></div>
        <div style="background:#F8FAFA;border:1px solid #E1E9EA;border-radius:14px;padding:14px 16px"><div style="font-size:10px;font-weight:700;color:#5B6F7A;letter-spacing:.12em">CELLULAR COMPONENT (CC)</div><div class="mono" style="font-size:26px;font-weight:700;color:#2F6FDB;margin-top:4px">{cc['fmax']:.3f}</div><div class="bar-track" style="margin:8px 0"><div class="bar-fill" style="width:{cc['fmax']*100:.1f}%;background:#2F6FDB"></div></div><div class="mono" style="font-size:10.5px;color:#5B6F7A">P {cc['precision']:.3f} &middot; R {cc['recall']:.3f} &middot; thr {cc['threshold']:.2f}</div></div>
      </div>
    </div>
    <div class="card" style="padding:18px 24px">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px"><div><div class="eyebrow">MODEL VERSIONS</div><div class="serif" style="font-size:19px;font-weight:500">wFmax by Version and Ontology</div></div>
      <div style="display:flex;gap:12px;font-size:11px"><span style="color:#0E8B7C;font-weight:700">&#9632; MF</span><span style="color:#D99A3D;font-weight:700">&#9632; BP</span><span style="color:#2F6FDB;font-weight:700">&#9632; CC</span></div></div>
      <div style="display:flex;gap:12px;align-items:flex-end;margin-top:6px">{comp_html}</div>
    </div>"""
    return wrap_shell("evaluation", "CAFA-6 PERFORMANCE", "Model evaluation", content)


def page_admin() -> str:
    content = """
    <div style="display:flex;justify-content:space-between;align-items:flex-end">
      <div><div class="eyebrow">RBAC PROTECTED</div><div class="serif" style="font-size:28px;font-weight:500;margin-top:4px">Admin Dashboard</div><div style="font-size:12.5px;color:#5B6F7A;margin-top:3px">Manage users and monitor system performance.</div></div>
      <div class="btn-outline">&#8635; Refresh</div>
    </div>
    <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:16px">
      <div class="card" style="padding:18px 20px"><div style="font-size:10px;font-weight:700;letter-spacing:.14em;color:#5B6F7A">TOTAL USERS</div><div class="mono" style="font-size:28px;font-weight:700;margin-top:10px">&mdash;</div><div style="font-size:10.5px;color:#5B6F7A;margin-top:4px">Populated from DB at runtime</div></div>
      <div class="card" style="padding:18px 20px"><div style="font-size:10px;font-weight:700;letter-spacing:.14em;color:#5B6F7A">TOTAL SUBMISSIONS</div><div class="mono" style="font-size:28px;font-weight:700;margin-top:10px">&mdash;</div><div style="font-size:10.5px;color:#5B6F7A;margin-top:4px">MongoDB / JSON store</div></div>
      <div class="card" style="padding:18px 20px"><div style="font-size:10px;font-weight:700;letter-spacing:.14em;color:#5B6F7A">SYSTEM STATUS</div><div style="font-size:19px;font-weight:700;color:#0F9F6E;margin-top:12px">&#9679; Operational</div></div>
      <div class="card" style="padding:18px 20px"><div style="font-size:10px;font-weight:700;letter-spacing:.14em;color:#5B6F7A">MODEL VERSION</div><div class="mono" style="font-size:14px;font-weight:700;margin-top:12px">CAFA-6 V4 (ESM2)</div></div>
    </div>
    <div class="card" style="overflow:hidden">
      <div style="padding:18px 24px;border-bottom:1px solid #E1E9EA;display:flex;justify-content:space-between;align-items:center">
        <div><div class="eyebrow">USER ACCESS</div><div class="serif" style="font-size:20px;font-weight:500;margin-top:3px">User Management</div><div style="font-size:11.5px;color:#5B6F7A;margin-top:2px">Placeholder schema rows illustrating RBAC role promotion and deletion controls.</div></div>
        <span class="mono" style="background:#F3F7F7;border:1px solid #E1E9EA;padding:5px 12px;border-radius:999px;font-size:11px;font-weight:600">RBAC Active</span>
      </div>
      <table>
        <thead><tr><th>User</th><th>Role</th><th>Submissions</th><th style="text-align:right">Actions</th></tr></thead>
        <tbody>
          <tr><td><strong>[Admin User]</strong> <span class="pill" style="background:#EFF4F4;color:#5B6F7A;border-color:#E1E9EA;padding:2px 7px;font-size:9px">You</span><div class="mono" style="font-size:10.5px;color:#5B6F7A">admin@cafa.local</div></td><td><span class="pill pill-dark">&#9679; Admin</span></td><td><span class="mono" style="background:#F3F7F7;border:1px solid #E1E9EA;padding:3px 9px;border-radius:999px;font-size:11px">N sequences</span></td><td style="text-align:right"><span class="btn-outline" style="padding:5px 10px;font-size:11px">Admin &#9662;</span></td></tr>
          <tr><td><strong>[Researcher Account 1]</strong><div class="mono" style="font-size:10.5px;color:#5B6F7A">researcher1@example.com</div></td><td><span class="pill pill-mf">&#9679; Researcher</span></td><td><span class="mono" style="background:#F3F7F7;border:1px solid #E1E9EA;padding:3px 9px;border-radius:999px;font-size:11px">M sequences</span></td><td style="text-align:right"><span class="btn-outline" style="padding:5px 10px;font-size:11px">Researcher &#9662;</span> &nbsp;<span style="color:#E11D48;font-size:11.5px;font-weight:600">Delete</span></td></tr>
          <tr><td><strong>[Researcher Account 2]</strong><div class="mono" style="font-size:10.5px;color:#5B6F7A">researcher2@example.com</div></td><td><span class="pill pill-mf">&#9679; Researcher</span></td><td><span class="mono" style="background:#F3F7F7;border:1px solid #E1E9EA;padding:3px 9px;border-radius:999px;font-size:11px">K sequences</span></td><td style="text-align:right"><span class="btn-outline" style="padding:5px 10px;font-size:11px">Researcher &#9662;</span> &nbsp;<span style="color:#E11D48;font-size:11.5px;font-weight:600">Delete</span></td></tr>
        </tbody>
      </table>
    </div>
    <div style="background:#FEF6E6;border:1px solid #F2DFB5;border-radius:14px;padding:12px 18px;font-size:11.5px;color:#8A5A0B"><strong>Note:</strong> Self-deletion of the signed-in admin account is disabled in both the UI and backend API (<span class="mono">DELETE /api/admin/users/&lt;id&gt;</span>). Role updates take effect on subsequent JWT issuance unless DB re-validation is enabled.</div>"""
    return wrap_shell("admin", "SYSTEM MANAGEMENT", "Administration", content, is_admin=True)


def render_html(html: str, out_png: Path) -> None:
    with tempfile.NamedTemporaryFile("w", suffix=".html", delete=False, encoding="utf-8") as tf:
        tf.write(html)
        html_path = Path(tf.name)
    try:
        cmd = [
            "google-chrome",
            "--headless=new",
            "--disable-gpu",
            "--no-sandbox",
            "--hide-scrollbars",
            "--window-size=1280,780",
            f"--screenshot={out_png}",
            f"file://{html_path}",
        ]
        subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=30)
    finally:
        html_path.unlink(missing_ok=True)


def main() -> None:
    v4 = json.loads(REPORT_V4.read_text(encoding="utf-8"))
    go_data = json.loads(GO_TERMS_JSON.read_text(encoding="utf-8"))
    pages = {
        "ui_login.png": page_login(),
        "ui_overview.png": page_overview(),
        "ui_submit.png": page_submit(),
        "ui_results_dashboard.png": page_results(PREVIEW_TSV, go_data),
        "ui_evaluation.png": page_evaluation(v4),
        "ui_admin.png": page_admin(),
    }
    for name, html in pages.items():
        out = FIG_DIR / name
        render_html(html, out)
        print(f"Rendered: {name:28s} {out.stat().st_size / 1024:6.1f} KB")


if __name__ == "__main__":
    main()
