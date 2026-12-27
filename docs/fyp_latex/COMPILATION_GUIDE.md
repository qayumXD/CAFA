# HelixScope (CAFA-6) FYP Thesis — Compilation Guide

This directory follows the exact COMSATS University Islamabad, Vehari Campus FYP dissertation layout established in the Quantum Virtual Machine (`docs/fyp_latex/`) project.

## 1. Fill in Submission Metadata
Edit **`metadata.tex`** before final submission to replace:
- `\studentOneName` / `\studentOneReg`
- `\studentTwoName` / `\studentTwoReg`
- `\supervisorName` / `\supervisorDesignation`
- `\sessionTerm`
- `\repoURL`

These macros propagate automatically into `title.tex`, `acknowledgement.tex`, `certificate.tex`, `plagiarism.tex`, and `ch_9_appendix_source_code.tex`.

## 2. Attach Turnitin Reports (Optional / Final Submission)
Place screenshots in `Appendix/Plagiarism_Report_SS.png` and `Appendix/AI_Report_SS.png`, then uncomment the `\begin{figure}` blocks in `ch_8_plagiarismreport.tex` and `ch_8.1_AI_report.tex`.

## 3. Compile Locally
- **Linux / macOS:** `chmod +x compile.sh && ./compile.sh`
- **Windows (PowerShell):** `.\compile.ps1`
- **Overleaf:** Upload the `docs/fyp_latex/` folder (plus copy the 3 source files listed in Appendix C if compiling outside the repo tree).

## 4. Regenerating Figures & UI Renderings
All charts and UI renderings under `Figures/` are reproducible via two scripts:
- `python3 scripts/generate_figures.py` — regenerates all 300-DPI scientific plots (`v3_fusion_loss_curves.png`, `go_vocabulary_breakdown.png`, `v2_vs_v4_metrics.png`, `v4_component_contributions.png`, `preview_score_distribution.png`, `esm2_head_architecture.png`, and `terminal_verification.png`) directly from repository artifacts.
- `python3 scripts/render_ui_screens.py` — regenerates the six static HelixScope UI renderings (`ui_login.png`, `ui_overview.png`, `ui_submit.png`, `ui_results_dashboard.png`, `ui_evaluation.png`, `ui_admin.png`) using headless Google Chrome and real Tailwind tokens/data (zero `node_modules` install required).

## 5. Structure
- Front matter: `title.tex`, `dedication.tex`, `acknowledgement.tex`, `certificate.tex`, `plagiarism.tex`, `executive_summary.tex`, `abbreviations.tex`
- Chapters: `ch_1_introduction.tex` through `ch_7_conclusion.tex`
- References: `ref.bib` with `IEEEtran.bst`
- Appendices: `ch_8_plagiarismreport.tex`, `ch_8.1_AI_report.tex`, `ch_9_appendix_source_code.tex`
