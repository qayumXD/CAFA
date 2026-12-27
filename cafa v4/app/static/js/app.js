const state = {
  user: null,
  csrf: null,
  currentView: "dashboard",
  currentPrediction: null,
  historyPage: 1,
  historySearch: "",
  historyCategory: "ALL",
  historyMinScore: "",
};

const els = {
  auth: document.getElementById("auth-screen"),
  shell: document.getElementById("app-shell"),
  root: document.getElementById("view-root"),
  title: document.getElementById("page-title"),
  kicker: document.getElementById("page-kicker"),
  toast: document.getElementById("toast-region"),
  sidebar: document.querySelector(".sidebar"),
};

const titles = {
  dashboard: ["Overview", "Research workspace"],
  predict: ["New prediction", "Protein function analysis"],
  history: ["Prediction history", "Saved research"],
  evaluation: ["Model evaluation", "CAFA-6 performance"],
  profile: ["Profile", "Researcher account"],
  admin: ["Administration", "System management"],
};

document.addEventListener("DOMContentLoaded", boot);

async function boot() {
  bindGlobalEvents();
  try {
    const data = await api("/api/auth/me");
    state.user = data.user;
    state.csrf = data.csrf_token;
    showApplication();
  } catch (error) {
    showAuthentication();
  }
}

function bindGlobalEvents() {
  document.querySelectorAll("[data-auth-tab]").forEach((button) => {
    button.addEventListener("click", () => switchAuthTab(button.dataset.authTab));
  });
  document.getElementById("login-form").addEventListener("submit", handleLogin);
  document.getElementById("register-form").addEventListener("submit", handleRegister);
  document.getElementById("logout-button").addEventListener("click", handleLogout);
  document.getElementById("mobile-menu").addEventListener("click", () => els.sidebar.classList.toggle("open"));
  document.addEventListener("click", (event) => {
    const viewButton = event.target.closest("[data-view]");
    if (viewButton && !viewButton.disabled && state.user) {
      navigate(viewButton.dataset.view);
    }
  });
}

function switchAuthTab(tab) {
  document.querySelectorAll("[data-auth-tab]").forEach((button) => button.classList.toggle("active", button.dataset.authTab === tab));
  document.getElementById("login-form").classList.toggle("hidden", tab !== "login");
  document.getElementById("register-form").classList.toggle("hidden", tab !== "register");
  document.getElementById("auth-title").textContent = tab === "login" ? "Welcome back" : "Join the workspace";
  document.getElementById("auth-subtitle").textContent = tab === "login" ? "Sign in to continue your protein analysis." : "Create a secure researcher account.";
}

async function handleLogin(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const button = form.querySelector("button[type=submit]");
  setBusy(button, true, "Signing in…");
  try {
    const values = Object.fromEntries(new FormData(form));
    values.remember = form.elements.remember.checked;
    const data = await api("/api/auth/login", { method: "POST", body: values });
    state.user = data.user;
    state.csrf = data.csrf_token;
    showApplication();
    notify(`Welcome back, ${state.user.full_name.split(" ")[0]}.`);
  } catch (error) {
    notify(error.message, "error");
  } finally {
    setBusy(button, false);
  }
}

async function handleRegister(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const button = form.querySelector("button[type=submit]");
  setBusy(button, true, "Creating account…");
  try {
    const values = Object.fromEntries(new FormData(form));
    const data = await api("/api/auth/register", { method: "POST", body: values });
    state.user = data.user;
    state.csrf = data.csrf_token;
    showApplication();
    notify("Researcher account created.");
  } catch (error) {
    notify(error.message, "error");
  } finally {
    setBusy(button, false);
  }
}

async function handleLogout() {
  try {
    await api("/api/auth/logout", { method: "POST" });
  } catch (error) {
    // Clear the local session even when the server session has already expired.
  }
  state.user = null;
  state.csrf = null;
  showAuthentication();
}

function showAuthentication() {
  els.shell.classList.add("hidden");
  els.auth.classList.remove("hidden");
}

function showApplication() {
  els.auth.classList.add("hidden");
  els.shell.classList.remove("hidden");
  document.getElementById("profile-name").textContent = state.user.full_name;
  document.getElementById("profile-role").textContent = state.user.role;
  document.getElementById("profile-initials").textContent = initials(state.user.full_name);
  document.querySelectorAll(".admin-only").forEach((node) => node.classList.toggle("hidden", state.user.role !== "admin"));
  navigate("dashboard");
  checkHealth();
}

async function checkHealth() {
  const pill = document.getElementById("api-health");
  try {
    const data = await api("/api/health");
    const ready = data.status === "healthy";
    pill.classList.toggle("degraded", !ready);
    pill.innerHTML = `<i></i>${ready ? "System online" : "System degraded"}`;
  } catch (error) {
    pill.classList.add("degraded");
    pill.innerHTML = "<i></i>Needs attention";
  }
}

function navigate(view) {
  if (view === "admin" && state.user.role !== "admin") return;
  state.currentView = view;
  state.currentPrediction = null;
  document.querySelectorAll(".nav-item").forEach((button) => button.classList.toggle("active", button.dataset.view === view));
  els.sidebar.classList.remove("open");
  const [title, kicker] = titles[view] || titles.dashboard;
  els.title.textContent = title;
  els.kicker.textContent = kicker;
  showLoader();
  const renderers = { dashboard: renderDashboard, predict: renderPredict, history: renderHistory, evaluation: renderEvaluation, profile: renderProfile, admin: renderAdmin };
  Promise.resolve(renderers[view]()).catch((error) => renderError(error));
}

async function renderDashboard() {
  const data = await api("/api/dashboard/stats");
  const model = data.model;
  document.getElementById("sidebar-model-status").textContent = model.ready ? `${formatNumber(model.candidate_go_terms)} GO terms ready` : "Artifacts need attention";
  const latest = data.latest.length
    ? data.latest.map((item) => recentRow(item)).join("")
    : `<div class="empty-mini">No saved analyses yet. Your latest predictions will appear here.</div>`;
  els.root.innerHTML = `
    <section class="hero">
      <div class="hero-copy">
        <span class="eyebrow light">CAFA-6 functional annotation</span>
        <h2>Welcome, ${escapeHtml(state.user.full_name.split(" ")[0])}. What will you discover today?</h2>
        <p>Submit raw amino-acid sequences, inspect high-confidence Gene Ontology assignments, and keep every analysis reproducible.</p>
        <div class="hero-actions"><button class="button primary" data-view="predict">Start a prediction</button><button class="button secondary" data-view="evaluation">View model evidence</button></div>
      </div>
      <div class="hero-model"><small>Active model</small><strong>V4 ensemble</strong><div class="model-meter"><i></i></div><span>0.4942 local weighted F-max</span></div>
    </section>
    <section class="metrics-grid">
      ${metricCard("Saved sequences", formatNumber(data.sequences), "Validated IUPAC inputs", "⌬")}
      ${metricCard("Predictions", formatNumber(data.predictions), "Completed model runs", "↯")}
      ${metricCard("Mean confidence", percent(data.average_confidence), "Across saved results", "◉")}
      ${metricCard("GO vocabulary", formatNumber(model.candidate_go_terms), "Terms in V4 bundle", "⌘")}
    </section>
    <section class="quick-start card">
      <div class="quick-start-head"><div><span class="eyebrow">A simple workflow</span><h3>From sequence to insight</h3><p>Three small steps take you from a FASTA file to a shareable research result.</p></div><span class="quick-start-badge">Ready when you are</span></div>
      <div class="quick-start-grid">
        <button class="quick-step" data-view="predict"><span class="quick-step-number">01</span><span><strong>Upload FASTA</strong><small>Paste a sequence or choose a .fasta file.</small></span><b>→</b></button>
        <button class="quick-step" data-view="history"><span class="quick-step-number">02</span><span><strong>Review predictions</strong><small>Filter GO terms by aspect and confidence.</small></span><b>→</b></button>
        <button class="quick-step" data-view="evaluation"><span class="quick-step-number">03</span><span><strong>Export evidence</strong><small>Download results and model comparisons.</small></span><b>→</b></button>
      </div>
    </section>
    <section class="two-column">
      <article class="card"><div class="card-header"><div><h3>Recent analyses</h3><p>Your latest validated protein submissions.</p></div><button class="text-button" data-view="history">View all →</button></div><div class="recent-list">${latest}</div></article>
      <article class="card"><div class="card-header"><div><h3>Model performance</h3><p>Weighted F-max by ontology aspect.</p></div></div>
        <div class="aspect-list">
          ${aspectBar("Molecular function", .5635, "")}
          ${aspectBar("Cellular component", .5311, "blue")}
          ${aspectBar("Biological process", .3880, "amber")}
        </div>
        <div class="notice warn" style="margin-top:22px">The score is a local grouped-holdout proxy. External superiority claims require predictions on identical validation IDs.</div>
      </article>
    </section>`;
  bindRecentRows();
}

function renderPredict() {
  els.root.innerHTML = `
    <div class="section-intro prediction-intro"><div><span class="eyebrow">Online computation engine</span><h2>Predict protein function</h2><p>Start with a protein sequence. HelixScope validates the FASTA, finds the supplied V4 evidence, and returns ranked Gene Ontology terms you can filter and export.</p><div class="helper-pills"><span>Up to 25 records</span><span>10,000 residues each</span><span>UTF-8 text</span></div></div><span class="workspace-chip"><i></i> V4 adapter ready</span></div>
    <section class="prediction-layout">
      <article class="card prediction-card">
        <div class="card-header"><div><span class="card-label">Input 01</span><h3>Sequence input</h3><p>Paste one or more records, or upload a FASTA file from your computer.</p></div><div class="input-mode-tabs"><button class="active" data-input-mode="paste">Paste</button><button data-input-mode="upload">Upload</button></div></div>
        <form id="prediction-form">
          <div id="paste-panel" class="input-panel"><label>FASTA or amino-acid sequence<textarea id="fasta-input" name="fasta" spellcheck="false" placeholder=">protein_id optional description&#10;MTEYKLVVVGAGGVGKSALTIQLIQNHFVDEYDPTIEDSYRKQ..."></textarea></label><div class="input-hint-row"><span>Use a header beginning with <code>&gt;</code> for an exact protein match.</span><strong id="input-stats">0 residues</strong></div></div>
          <div id="upload-panel" class="hidden input-panel"><label id="drop-zone" class="drop-zone"><input id="fasta-file" type="file" accept=".fasta,.fa,.faa,.txt,text/plain"><span class="upload-content"><span class="upload-icon">↑</span><strong id="file-label">Drop your FASTA file here</strong><p>or click to browse from this computer</p><span class="upload-help">.fasta · .fa · .faa · .txt &nbsp;|&nbsp; maximum 10 MB</span><span id="file-meta" class="file-meta">Nothing selected yet</span></span></label></div>
          <div class="form-row">
            <label class="threshold-control"><span class="threshold-head"><span>Confidence threshold</span><output id="threshold-output">0.70</output></span><input id="threshold" name="threshold" type="range" min="0.05" max="1" step="0.01" value="0.70"><small>Only annotations at or above this score are saved.</small></label>
            <div class="prediction-actions"><button id="sample-button" class="button secondary" type="button">Load example</button><button class="button primary" type="submit">Run prediction <b>→</b></button></div>
          </div>
        </form>
      </article>
      <aside class="card format-card">
        <div class="card-header"><div><span class="card-label">Accepted input</span><h3>What should I upload?</h3><p>A plain-text FASTA file containing one or more protein records.</p></div><span class="format-check">✓</span></div>
        <div class="format-block"><div class="format-block-head"><span>Minimal FASTA structure</span><span>.fasta</span></div><pre>&gt;protein_id optional description
MTEYKLVVVGAGGVGKSALTIQLIQNHFVDEYDPTIEDSYRKQ</pre></div>
        <div class="validity-grid"><div class="validity-item good"><b>✓</b><span><strong>Use</strong><small>A, C, D… amino-acid letters and valid IUPAC ambiguity codes.</small></span></div><div class="validity-item bad"><b>×</b><span><strong>Avoid</strong><small>DNA-only files, spaces inside sequences, or unsupported symbols.</small></span></div></div>
        <a class="download-link" href="/static/examples/prediction_example.fasta" download>Download a ready-to-test example <b>→</b></a>
        <div class="notice" style="margin-top:16px">Exact CAFA proteins use their supplied V4 scores. New sequences are labeled as exploratory similarity transfer.</div>
      </aside>
    </section>`;
  bindPredictionForm();
}

function bindPredictionForm() {
  let inputMode = "paste";
  document.querySelectorAll("[data-input-mode]").forEach((button) => button.addEventListener("click", () => {
    inputMode = button.dataset.inputMode;
    document.querySelectorAll("[data-input-mode]").forEach((item) => item.classList.toggle("active", item === button));
    document.getElementById("paste-panel").classList.toggle("hidden", inputMode !== "paste");
    document.getElementById("upload-panel").classList.toggle("hidden", inputMode !== "upload");
  }));
  const threshold = document.getElementById("threshold");
  threshold.addEventListener("input", () => document.getElementById("threshold-output").textContent = Number(threshold.value).toFixed(2));
  const pasteInput = document.getElementById("fasta-input");
  pasteInput.addEventListener("input", () => updateInputStats(pasteInput.value));
  document.getElementById("sample-button").addEventListener("click", () => {
    inputMode = "paste";
    document.querySelector('[data-input-mode="paste"]').click();
    pasteInput.value = ">A0A0C5B5G6 CAFA-6 supplied example\nMRWQEMGYIFYPRKLR";
    updateInputStats(pasteInput.value);
  });
  const fileInput = document.getElementById("fasta-file");
  const dropZone = document.getElementById("drop-zone");
  fileInput.addEventListener("change", () => updateFileSummary(fileInput.files[0]));
  ["dragenter", "dragover"].forEach((name) => dropZone.addEventListener(name, (event) => { event.preventDefault(); dropZone.classList.add("dragging"); }));
  ["dragleave", "drop"].forEach((name) => dropZone.addEventListener(name, (event) => { event.preventDefault(); dropZone.classList.remove("dragging"); }));
  dropZone.addEventListener("drop", (event) => {
    if (event.dataTransfer.files.length) {
      fileInput.files = event.dataTransfer.files;
      updateFileSummary(fileInput.files[0]);
    }
  });
  document.getElementById("prediction-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const button = event.currentTarget.querySelector("button[type=submit]");
    setBusy(button, true, "Running V4 inference…");
    try {
      let data;
      if (inputMode === "upload") {
        if (!fileInput.files[0]) throw new Error("Choose a FASTA file first.");
        const formData = new FormData();
        formData.append("file", fileInput.files[0]);
        formData.append("threshold", threshold.value);
        data = await api("/api/predictions", { method: "POST", body: formData });
      } else {
        data = await api("/api/predictions", { method: "POST", body: { fasta: document.getElementById("fasta-input").value, threshold: Number(threshold.value) } });
      }
      notify(`${data.count} prediction${data.count === 1 ? "" : "s"} completed.`);
      showPrediction(data.predictions[0], data.predictions.length > 1 ? data.predictions : null);
    } catch (error) {
      notify(error.message, "error");
    } finally {
      setBusy(button, false);
    }
  });
  updateInputStats("");
}

function updateInputStats(text) {
  const source = String(text || "");
  const records = (source.match(/^\s*>/gm) || []).length || (source.trim() ? 1 : 0);
  const residues = source.split(/\r?\n/).filter((line) => !line.trim().startsWith(">"))
    .join("").replace(/\s+/g, "").length;
  const target = document.getElementById("input-stats");
  if (target) target.textContent = `${records} record${records === 1 ? "" : "s"} · ${formatNumber(residues)} residues`;
}

async function updateFileSummary(file) {
  const label = document.getElementById("file-label");
  const meta = document.getElementById("file-meta");
  if (!file) {
    label.textContent = "Drop your FASTA file here";
    meta.textContent = "Nothing selected yet";
    return;
  }
  label.textContent = file.name;
  meta.textContent = `${formatBytes(file.size)} · reading sequence count…`;
  try {
    const text = await file.text();
    const records = (text.match(/^\s*>/gm) || []).length || 1;
    const residues = text.split(/\r?\n/).filter((line) => !line.trim().startsWith(">"))
      .join("").replace(/\s+/g, "").length;
    meta.textContent = `${formatBytes(file.size)} · ${records} record${records === 1 ? "" : "s"} · ${formatNumber(residues)} residues`;
    updateInputStats(text);
  } catch (error) {
    meta.textContent = `${formatBytes(file.size)} · ready to upload`;
  }
}

function showPrediction(prediction, batch = null) {
  state.currentPrediction = prediction;
  els.title.textContent = "Prediction result";
  els.kicker.textContent = "Functional annotation";
  const modeLabel = prediction.inference_mode === "v4_exact" ? "Exact V4 match" : "Exploratory transfer";
  const modeClass = prediction.inference_mode === "v4_exact" ? "" : "exploratory";
  const batchNote = batch ? `<div class="notice" style="margin-bottom:18px">This FASTA contained ${batch.length} sequences. All results were saved; the first is shown here.</div>` : "";
  els.root.innerHTML = `${batchNote}
    <section class="result-hero">
      <div><span class="eyebrow light">${escapeHtml(modeLabel)}</span><h2>${escapeHtml(prediction.protein_id)}</h2><p>${formatNumber(prediction.sequence_length)} residues · ${prediction.terms_count} high-confidence terms · ${prediction.execution_ms} ms</p></div>
      <div class="confidence-ring" style="--score:${prediction.confidence_score * 360}deg"><span>${percent(prediction.confidence_score)}</span></div>
    </section>
    <section class="result-grid">
      <article class="card">
        <div class="card-header"><div><h3>Gene Ontology predictions</h3><p>Filter by ontology aspect or search by GO identifier.</p></div><span class="badge ${modeClass}">${escapeHtml(modeLabel)}</span></div>
        <div class="term-toolbar"><div class="search-field"><span>⌕</span><input id="term-search" type="search" placeholder="Search GO terms"></div><div class="category-tabs"><button class="active" data-category="ALL">All</button><button data-category="MF">MF</button><button data-category="BP">BP</button><button data-category="CC">CC</button></div></div>
        <div id="term-list"></div>
      </article>
      <aside class="card">
        <div class="card-header"><div><h3>Run details</h3><p>Reproducibility metadata.</p></div></div>
        <div class="meta-list">
          ${metaRow("Model", prediction.model_version)}${metaRow("Mode", humanizeMode(prediction.inference_mode))}${metaRow("Matched protein", prediction.matched_protein_id || "None")}${metaRow("Similarity", prediction.similarity == null ? "—" : percent(prediction.similarity))}${metaRow("Threshold", Number(prediction.confidence_threshold).toFixed(2))}${metaRow("IUPAC check", prediction.sequence.iupac_status)}${metaRow("Sequence SHA-256", prediction.sequence.sequence_hash.slice(0, 12) + "…")}
        </div>
        <div class="notice ${prediction.inference_mode === "v4_exact" ? "" : "warn"}" style="margin-top:15px">${escapeHtml(prediction.message)}</div>
        <div class="result-actions"><button id="export-tsv" class="button primary">Export CAFA TSV</button><button id="export-json" class="button secondary">Export JSON</button><button class="button secondary" data-view="history">Open history</button></div>
      </aside>
    </section>`;
  let category = "ALL";
  let search = "";
  const update = () => renderTermList(prediction.terms.filter((term) => (category === "ALL" || term.category === category) && (`${term.go_code} ${term.function_name}`).toLowerCase().includes(search)));
  document.querySelectorAll("[data-category]").forEach((button) => button.addEventListener("click", () => {
    category = button.dataset.category;
    document.querySelectorAll("[data-category]").forEach((item) => item.classList.toggle("active", item === button));
    update();
  }));
  document.getElementById("term-search").addEventListener("input", (event) => { search = event.target.value.trim().toLowerCase(); update(); });
  document.getElementById("export-tsv").addEventListener("click", () => downloadExport(prediction.id, "tsv"));
  document.getElementById("export-json").addEventListener("click", () => downloadExport(prediction.id, "json"));
  update();
}

function renderTermList(terms) {
  const container = document.getElementById("term-list");
  if (!terms.length) {
    container.innerHTML = `<div class="empty-state" style="min-height:230px"><div class="empty-icon">∅</div><h3>No terms at this threshold</h3><p>Try a lower confidence threshold in a new run, or use an exact CAFA protein identifier.</p></div>`;
    return;
  }
  container.innerHTML = `<div class="term-list">${terms.map((term) => `<div class="term-row"><span class="term-rank">#${term.rank}</span><span class="go-code">${escapeHtml(term.go_code)}</span><span class="term-name" title="${escapeHtml(term.function_name)}"><span class="badge">${term.category}</span>&nbsp; ${escapeHtml(term.function_name)}</span><span class="score-bar"><i style="width:${Math.max(2, term.score * 100)}%"></i><span>${term.score.toFixed(3)}</span></span></div>`).join("")}</div>`;
}

async function renderHistory(page = state.historyPage) {
  state.historyPage = page;
  const query = new URLSearchParams({ page, per_page: 15, search: state.historySearch });
  if (state.historyCategory !== "ALL") query.set("category", state.historyCategory);
  if (state.historyMinScore !== "") query.set("min_score", state.historyMinScore);
  const data = await api(`/api/predictions?${query}`);
  els.root.innerHTML = `
    <div class="section-intro"><div><span class="eyebrow">Reproducible archive</span><h2>Prediction history</h2><p>Search, inspect, export, or remove saved protein analyses.</p></div></div>
    <article class="card">
      <div class="toolbar secondary-toolbar"><label class="toolbar-select"><span>Aspect</span><select id="history-category"><option value="ALL" ${state.historyCategory === "ALL" ? "selected" : ""}>All aspects</option><option value="MF" ${state.historyCategory === "MF" ? "selected" : ""}>Molecular function</option><option value="BP" ${state.historyCategory === "BP" ? "selected" : ""}>Biological process</option><option value="CC" ${state.historyCategory === "CC" ? "selected" : ""}>Cellular component</option></select></label><label class="toolbar-select"><span>Minimum score</span><input id="history-min-score" type="number" min="0" max="1" step="0.05" value="${escapeHtml(state.historyMinScore)}" placeholder="0.70"></label></div>
      <div class="toolbar"><div class="search-field"><span>⌕</span><input id="history-search" type="search" value="${escapeHtml(state.historySearch)}" placeholder="Search protein identifier or inference mode"></div><button class="button primary" data-view="predict">New prediction</button></div>
      <div style="overflow:auto"><table class="data-table"><thead><tr><th>Protein</th><th>Confidence</th><th>GO terms</th><th>Mode</th><th>Created</th><th></th></tr></thead><tbody>${data.items.length ? data.items.map(historyRow).join("") : '<tr><td colspan="6"><div class="empty-mini">No analyses match these filters.</div></td></tr>'}</tbody></table></div>
      <div class="pagination"><button id="prev-page" class="icon-button" ${data.page <= 1 ? "disabled" : ""}>←</button><span>Page ${data.page} of ${Math.max(1, data.pages)} · ${formatNumber(data.total)} results</span><button id="next-page" class="icon-button" ${data.page >= data.pages ? "disabled" : ""}>→</button></div>
    </article>`;
  let timer;
  document.getElementById("history-search").addEventListener("input", (event) => {
    clearTimeout(timer);
    timer = setTimeout(() => { state.historySearch = event.target.value.trim(); renderHistory(1); }, 350);
  });
  document.getElementById("history-category").addEventListener("change", (event) => { state.historyCategory = event.target.value; renderHistory(1); });
  document.getElementById("history-min-score").addEventListener("change", (event) => {
    const value = event.target.value.trim();
    if (value !== "" && (!Number.isFinite(Number(value)) || Number(value) < 0 || Number(value) > 1)) {
      notify("Minimum score must be between 0 and 1.", "error");
      event.target.value = state.historyMinScore;
      return;
    }
    state.historyMinScore = value;
    renderHistory(1);
  });
  document.getElementById("prev-page").addEventListener("click", () => data.page > 1 && renderHistory(data.page - 1));
  document.getElementById("next-page").addEventListener("click", () => data.page < data.pages && renderHistory(data.page + 1));
  document.querySelectorAll("[data-prediction-id]").forEach((row) => row.addEventListener("click", (event) => {
    if (!event.target.closest("button")) openPrediction(Number(row.dataset.predictionId));
  }));
  document.querySelectorAll("[data-delete-id]").forEach((button) => button.addEventListener("click", async (event) => {
    event.stopPropagation();
    if (!confirm("Delete this saved prediction? This cannot be undone.")) return;
    try { await api(`/api/predictions/${button.dataset.deleteId}`, { method: "DELETE" }); notify("Prediction deleted."); renderHistory(data.page); } catch (error) { notify(error.message, "error"); }
  }));
}

async function openPrediction(id) {
  showLoader();
  try { showPrediction(await api(`/api/predictions/${id}`)); } catch (error) { renderError(error); }
}

async function renderEvaluation() {
  const data = await api("/api/evaluation");
  const comparisons = data.comparison || [];
  const perAspect = data.per_aspect || {};
  els.root.innerHTML = `
    <div class="section-intro"><div><span class="eyebrow">Validated evidence</span><h2>V4 model evaluation</h2><p>Performance from the supplied grouped holdout. The dashboard preserves the report's scientific caveats and does not present it as an external benchmark.</p></div><div style="display:flex;gap:9px"><button id="export-evaluation-json" class="button secondary compact">Export JSON</button><button id="export-evaluation-csv" class="button secondary compact">Export CSV</button></div></div>
    <section class="card evaluation-hero">
      <div><div class="card-header"><div><h3>V4 DIAMOND + GO graph</h3><p>${formatNumber(data.train_proteins)} training proteins · ${formatNumber(data.test_proteins)} test proteins · ${formatNumber(data.candidate_go_terms)} candidate GO terms</p></div></div>
        <div class="aspect-metrics">${aspectMetric("Molecular function", perAspect.F)}${aspectMetric("Biological process", perAspect.P)}${aspectMetric("Cellular component", perAspect.C)}</div>
      </div>
      <div class="evaluation-score"><span>Mean weighted F-max</span><strong>${Number(data.proxy_wFmax || 0).toFixed(4)}</strong><div class="model-meter"><i style="width:${(data.proxy_wFmax || 0) * 100}%"></i></div><span>${data.target_reached ? "Target reached" : `Shortfall to 0.50: ${Number(data.shortfall_to_target || 0).toFixed(4)}`}</span></div>
    </section>
    <section class="two-column" style="margin-top:20px">
      <article class="card"><div class="card-header"><div><h3>Model comparison</h3><p>Mean local weighted F-max across supplied versions.</p></div></div><div class="comparison-chart">${comparisons.map(comparisonRow).join("")}</div><img class="comparison-image" src="/artifacts/model_comparison_v4.png" alt="Model comparison chart from supplied training report"></article>
      <aside class="card"><div class="card-header"><div><h3>Scientific interpretation</h3><p>Boundaries on the supplied evidence.</p></div></div><div class="notice warn">${escapeHtml(data.claim_rule || "Use results only on the documented validation design.")}</div><div class="notice" style="margin-top:12px">${escapeHtml(data.caveat || "External systems need identical validation IDs for comparison.")}</div><div class="meta-list" style="margin-top:16px">${metaRow("Target", Number(data.target || .5).toFixed(2))}${metaRow("Data mode", data.data_mode || "Not reported")}${metaRow("V4 components", "V3 + DIAMOND + GO graph")}</div></aside>
    </section>`;
  document.getElementById("export-evaluation-json").addEventListener("click", () => downloadFile("/api/evaluation/export?format=json", "cafa6_v4_evaluation.json"));
  document.getElementById("export-evaluation-csv").addEventListener("click", () => downloadFile("/api/evaluation/export?format=csv", "cafa6_v4_evaluation.csv"));
}

async function renderProfile() {
  const data = await api("/api/auth/me");
  state.user = data.user;
  state.csrf = data.csrf_token;
  els.root.innerHTML = `
    <div class="section-intro"><div><span class="eyebrow">Account settings</span><h2>Your research profile</h2><p>Keep your contact details current and rotate your password without leaving the analysis workspace.</p></div></div>
    <section class="two-column">
      <article class="card"><div class="card-header"><div><h3>Profile details</h3><p>These details appear in the audit trail.</p></div></div>
        <form id="profile-form" class="auth-form">
          <label>Full name<input id="profile-full-name" type="text" value="${escapeHtml(data.user.full_name)}" minlength="2" maxlength="100" required></label>
          <label>Email address<input type="email" value="${escapeHtml(data.user.email)}" disabled></label>
          <label>Role<input type="text" value="${escapeHtml(data.user.role)}" disabled></label>
          <button class="button primary" type="submit">Save profile</button>
        </form>
      </article>
      <article class="card"><div class="card-header"><div><h3>Change password</h3><p>Use at least 10 characters with an uppercase letter and a number.</p></div></div>
        <form id="password-form" class="auth-form">
          <label>Current password<input id="current-password" type="password" autocomplete="current-password" required></label>
          <label>New password<input id="new-password" type="password" autocomplete="new-password" minlength="10" required></label>
          <button class="button secondary" type="submit">Update password</button>
        </form>
      </article>
    </section>`;
  document.getElementById("profile-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const button = event.currentTarget.querySelector("button[type=submit]");
    setBusy(button, true, "Saving…");
    try {
      const result = await api("/api/auth/profile", { method: "PATCH", body: { full_name: document.getElementById("profile-full-name").value } });
      state.user = result.user;
      document.getElementById("profile-name").textContent = state.user.full_name;
      document.getElementById("profile-initials").textContent = initials(state.user.full_name);
      notify("Profile updated.");
    } catch (error) { notify(error.message, "error"); }
    finally { setBusy(button, false); }
  });
  document.getElementById("password-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const button = event.currentTarget.querySelector("button[type=submit]");
    setBusy(button, true, "Updating…");
    try {
      await api("/api/auth/profile", { method: "PATCH", body: { full_name: state.user.full_name, current_password: document.getElementById("current-password").value, new_password: document.getElementById("new-password").value } });
      event.currentTarget.reset();
      notify("Password updated.");
    } catch (error) { notify(error.message, "error"); }
    finally { setBusy(button, false); }
  });
}

async function renderAdmin() {
  if (state.user.role !== "admin") return navigate("dashboard");
  const [system, usersData, auditData] = await Promise.all([api("/api/admin/system"), api("/api/admin/users"), api("/api/admin/audit?limit=40")]);
  const model = system.model;
  els.root.innerHTML = `
    <div class="section-intro"><div><span class="eyebrow">RBAC protected</span><h2>System administration</h2><p>Manage researcher access, inspect artifacts, reload model metadata, and review the inference audit trail.</p></div><div style="display:flex;gap:9px"><button id="reload-model" class="button secondary">Reload V4 artifacts</button><button id="build-index" class="button primary">Build full lookup index</button></div></div>
    <section class="admin-grid">${metricCard("Users", system.counts.users, `${system.counts.active_users} active`, "◎")}${metricCard("Sequences", system.counts.sequences, "Validated inputs", "⌬")}${metricCard("Predictions", system.counts.predictions, "Stored analyses", "↯")}${metricCard("Audit events", system.counts.audit_events, "Recorded actions", "◷")}${metricCard("GO terms", model.candidate_go_terms, "In core bundle", "⌘")}</section>
    <section class="card" style="margin-bottom:20px"><div class="card-header"><div><h3>Supplied model generations</h3><p>V2 and V3 artifacts are retained for evaluation; V4 is the active inference adapter.</p></div></div><div style="overflow:auto"><table class="data-table"><thead><tr><th>Version</th><th>Artifact</th><th>Report</th><th>Status</th><th>Runtime</th></tr></thead><tbody>${(model.available_models || []).map(modelRow).join("")}</tbody></table></div></section>
    <section class="admin-columns">
      <article class="card"><div class="card-header"><div><h3>User access</h3><p>Researcher and administrator roles.</p></div></div><div style="overflow:auto"><table class="data-table"><thead><tr><th>User</th><th>Role</th><th>Status</th><th>Joined</th><th></th></tr></thead><tbody>${usersData.users.map(userRow).join("")}</tbody></table></div></article>
      <aside class="card"><div class="card-header"><div><h3>Artifact health</h3><p>Files used by the V4 adapter.</p></div><span class="badge ${model.ready ? "" : "exploratory"}">${model.ready ? "Ready" : "Degraded"}</span></div><div class="artifact-list">${Object.entries(model.files).map(artifactRow).join("")}</div><div class="notice ${model.full_index.ready ? "" : "warn"}" style="margin-top:14px">${model.full_index.ready ? `Full lookup index ready for ${formatNumber(model.full_index.proteins)} proteins.` : "The full 224k-protein index is optional. Run the documented build-artifact-index command to enable fast lookup beyond the bundled preview."}</div></aside>
    </section>
    <section class="card" style="margin-top:20px"><div class="card-header"><div><h3>Recent audit trail</h3><p>Authentication, prediction, and administration events.</p></div></div><div class="audit-list">${auditData.events.map(auditRow).join("") || '<div class="empty-mini">No audit events.</div>'}</div></section>`;
  document.getElementById("reload-model").addEventListener("click", async (event) => {
    const button = event.currentTarget; setBusy(button, true, "Reloading…");
    try { await api("/api/admin/model/reload", { method: "POST" }); notify("V4 artifacts reloaded."); renderAdmin(); } catch (error) { notify(error.message, "error"); setBusy(button, false); }
  });
  document.getElementById("build-index").addEventListener("click", async (event) => {
    const button = event.currentTarget; setBusy(button, true, "Indexing…");
    try {
      const result = await api("/api/admin/model/index", { method: "POST", body: { min_score: 0.70 } });
      notify(`Indexed ${formatNumber(result.summary.proteins)} proteins.`);
      renderAdmin();
    } catch (error) { notify(error.message, "error"); setBusy(button, false); }
  });
  document.querySelectorAll("[data-user-toggle]").forEach((button) => button.addEventListener("click", async () => {
    const active = button.dataset.active === "true";
    try { await api(`/api/admin/users/${button.dataset.userToggle}`, { method: "PATCH", body: { status: !active } }); notify(`Account ${active ? "deactivated" : "activated"}.`); renderAdmin(); } catch (error) { notify(error.message, "error"); }
  }));
}

async function downloadExport(id, format) {
  const path = `/api/predictions/${id}/export?format=${encodeURIComponent(format)}`;
  await downloadFile(path, `prediction.${format}`);
}

async function downloadFile(path, fallbackName) {
  try {
    const response = await fetch(path, { credentials: "same-origin", headers: state.csrf ? { "X-CSRF-Token": state.csrf } : {} });
    if (!response.ok) throw new Error("The export could not be generated.");
    const blob = await response.blob();
    const disposition = response.headers.get("Content-Disposition") || "";
    const name = disposition.match(/filename="([^"]+)"/)?.[1] || fallbackName;
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a"); link.href = url; link.download = name; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    notify("Export ready.");
  } catch (error) { notify(error.message, "error"); }
}

async function api(path, options = {}) {
  const init = { method: options.method || "GET", headers: { Accept: "application/json" }, credentials: "same-origin" };
  if (state.csrf && !["GET", "HEAD"].includes(init.method)) init.headers["X-CSRF-Token"] = state.csrf;
  if (options.body instanceof FormData) init.body = options.body;
  else if (options.body !== undefined) { init.headers["Content-Type"] = "application/json"; init.body = JSON.stringify(options.body); }
  const response = await fetch(path, init);
  let data = {};
  try { data = await response.json(); } catch (error) { data = {}; }
  if (!response.ok) {
    if (response.status === 401 && state.user) { state.user = null; showAuthentication(); }
    throw new Error(data.error || `Request failed (${response.status}).`);
  }
  return data;
}

function showLoader() { els.root.innerHTML = '<div class="page-loader"><span></span><p>Loading workspace…</p></div>'; }
function renderError(error) { els.root.innerHTML = `<article class="card"><div class="empty-state"><div class="empty-icon">!</div><h3>Could not load this view</h3><p>${escapeHtml(error.message)}</p><button class="button secondary" data-view="${state.currentView}">Try again</button></div></article>`; }
function notify(message, type = "success") { const node = document.createElement("div"); node.className = `toast ${type}`; node.textContent = message; els.toast.append(node); setTimeout(() => node.remove(), 4800); }
function setBusy(button, busy, label = "Working…") { if (!button) return; if (busy) { button.dataset.original = button.innerHTML; button.textContent = label; button.disabled = true; } else { button.innerHTML = button.dataset.original || button.innerHTML; button.disabled = false; } }
function escapeHtml(value) { return String(value ?? "").replace(/[&<>'"]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" }[char])); }
function initials(name) { return name.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase(); }
function formatNumber(value) { return Number(value || 0).toLocaleString(); }
function formatBytes(value) { const size = Number(value || 0); if (size < 1024) return `${size} B`; if (size < 1048576) return `${(size / 1024).toFixed(1)} KB`; return `${(size / 1048576).toFixed(1)} MB`; }
function percent(value) { return `${(Number(value || 0) * 100).toFixed(1)}%`; }
function formatDate(value) { return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(value)); }
function humanizeMode(mode) { return mode === "v4_exact" ? "Exact V4" : "Similarity transfer"; }

function metricCard(label, value, foot, icon) { return `<article class="metric-card"><div class="metric-top"><span>${escapeHtml(label)}</span><span class="metric-icon">${icon}</span></div><div class="metric-value">${escapeHtml(value)}</div><div class="metric-foot">${escapeHtml(foot)}</div></article>`; }
function aspectBar(label, value, style) { return `<div><div class="aspect-head"><span>${label}</span><strong>${value.toFixed(4)}</strong></div><div class="bar-track ${style}"><i style="width:${value * 100}%"></i></div></div>`; }
function recentRow(item) { const exploratory = item.inference_mode !== "v4_exact"; return `<button class="recent-row text-button" data-open-prediction="${item.id}" style="width:100%;text-align:left;color:inherit;background:none"><span class="protein-cell"><strong>${escapeHtml(item.protein_id)}</strong><small>${formatNumber(item.sequence_length)} residues</small></span><span class="score">${percent(item.confidence_score)}</span><span class="badge ${exploratory ? "exploratory" : ""}">${exploratory ? "Transfer" : "Exact"}</span><span>${formatDate(item.generated_at)}</span></button>`; }
function bindRecentRows() { document.querySelectorAll("[data-open-prediction]").forEach((row) => row.addEventListener("click", () => openPrediction(Number(row.dataset.openPrediction)))); }
function guideStep(number, title, text) { return `<div class="guide-step"><b>${number}</b><div><strong>${title}</strong><p>${text}</p></div></div>`; }
function metaRow(label, value) { return `<div class="meta-row"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></div>`; }
function historyRow(item) { const exploratory = item.inference_mode !== "v4_exact"; return `<tr data-prediction-id="${item.id}"><td><span class="protein-cell"><strong>${escapeHtml(item.protein_id)}</strong><small>${formatNumber(item.sequence_length)} residues</small></span></td><td class="score">${percent(item.confidence_score)}</td><td>${formatNumber(item.terms_count)}</td><td><span class="badge ${exploratory ? "exploratory" : ""}">${exploratory ? "Transfer" : "Exact"}</span></td><td>${formatDate(item.generated_at)}</td><td><div class="table-actions"><button class="icon-button" title="Delete" data-delete-id="${item.id}">×</button></div></td></tr>`; }
function aspectMetric(label, data = {}) { return `<div class="aspect-card"><h4>${label}</h4><strong>${Number(data.fmax || 0).toFixed(4)}</strong><p>Precision ${Number(data.precision || 0).toFixed(3)} · Recall ${Number(data.recall || 0).toFixed(3)} · threshold ${Number(data.threshold || 0).toFixed(2)}</p></div>`; }
function comparisonRow(row) { const value = Number(row["Mean wFmax"] || 0); return `<div class="comparison-row"><span>${escapeHtml(row.Model)}</span><div class="bar-track"><i style="width:${value * 100}%"></i></div><strong>${value.toFixed(3)}</strong></div>`; }
function userRow(user) { const active = Boolean(user.status); return `<tr><td><span class="protein-cell"><strong>${escapeHtml(user.full_name)}</strong><small>${escapeHtml(user.email)}</small></span></td><td><span class="badge">${escapeHtml(user.role)}</span></td><td><span class="user-status ${active ? "" : "inactive"}"><i></i>${active ? "Active" : "Inactive"}</span></td><td>${formatDate(user.created_at)}</td><td><button class="button secondary compact" data-user-toggle="${user.id}" data-active="${active}">${active ? "Deactivate" : "Activate"}</button></td></tr>`; }
function modelRow(model) { const ready = model.artifact_present && model.report_present; return `<tr><td><span class="badge">${escapeHtml(model.version)}${model.active ? " · active" : ""}</span></td><td><span class="protein-cell"><strong>${escapeHtml(model.artifact)}</strong><small>${model.artifact_size_mb} MB</small></span></td><td>${escapeHtml(model.report)}</td><td><span class="user-status ${ready ? "" : "inactive"}"><i></i>${ready ? "Available" : "Missing"}</span></td><td>${model.inference_ready ? "Enabled" : "Metadata only"}</td></tr>`; }
function artifactRow([key, file]) { return `<div class="artifact-row"><div><strong>${escapeHtml(key.replaceAll("_", " "))}</strong><small>${escapeHtml(file.name)}</small></div><span class="badge ${file.present ? "" : "exploratory"}">${file.present ? `${file.size_mb} MB` : "Missing"}</span></div>`; }
function auditRow(event) { return `<div class="audit-row"><strong>${escapeHtml(event.user)} · ${escapeHtml(event.action)}</strong><p>${escapeHtml(event.entity_type || "System")} ${escapeHtml(event.entity_id || "")}</p><time>${formatDate(event.created_at)}</time></div>`; }
