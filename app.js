const STORAGE_KEY = "state-check-entries-v1";
const TODAY_ONLY_KEY = "state-check-today-only-v1";

const form = document.getElementById("stateForm");
const entryIdInput = document.getElementById("entryId");
const formTitle = document.getElementById("formTitle");
const resetFormBtn = document.getElementById("resetFormBtn");
const previewBtn = document.getElementById("previewBtn");
const saveBtn = document.getElementById("saveBtn");
const historyList = document.getElementById("historyList");
const exportBtn = document.getElementById("exportBtn");
const importInput = document.getElementById("importInput");
const clearFiltersBtn = document.getElementById("clearFiltersBtn");
const todayOnlyToggle = document.getElementById("todayOnlyToggle");

const filterDate = document.getElementById("filterDate");
const filterRegulation = document.getElementById("filterRegulation");
const filterEnergy = document.getElementById("filterEnergy");
const filterRecommendation = document.getElementById("filterRecommendation");

const summaryCheckins = document.getElementById("summaryCheckins");
const summaryRegulation = document.getElementById("summaryRegulation");
const summaryClarity = document.getElementById("summaryClarity");
const summaryRecommendation = document.getElementById("summaryRecommendation");

const recommendationBox = document.getElementById("recommendationBox");
const recommendationText = document.getElementById("recommendationText");
const recommendationMeta = document.getElementById("recommendationMeta");

const sliderIds = ["energy", "activation", "regulation", "clarity"];

const presets = {
  postSwim: {
    exercised: "Yes",
    swum: "Yes",
    hydration: "Okay",
    eaten: "Lightly",
    labor: "None",
    energy: 4,
    activation: 2,
    regulation: 4,
    clarity: 4,
    socialCapacity: "Medium",
    bodyNotes: "Post-swim regulation."
  },
  underFueled: {
    eaten: "No",
    hydration: "Low",
    exercised: "No",
    swum: "No",
    labor: "None",
    sleep: "Adequate",
    energy: 2,
    activation: 3,
    regulation: 2,
    clarity: 2,
    socialCapacity: "Low",
    bodyNotes: "Under-fueled. Hungry."
  },
  afterLabor: {
    eaten: "Lightly",
    hydration: "Low",
    exercised: "Partial",
    swum: "No",
    labor: "Heavy",
    sleep: "Adequate",
    energy: 2,
    activation: 3,
    regulation: 2,
    clarity: 3,
    socialCapacity: "Low",
    bodyNotes: "Body loaded from labor."
  },
  beforeConversation: {
    eaten: "Lightly",
    hydration: "Okay",
    exercised: "No",
    swum: "No",
    labor: "None",
    sleep: "Adequate",
    energy: 3,
    activation: 3,
    regulation: 3,
    clarity: 3,
    socialCapacity: "Medium",
    bodyNotes: "Before conversation."
  }
};

init();

function init() {
  bindSliderLabels();
  setDefaultDateTime();
  bindEvents();
  restoreTodayOnlyToggle();
  renderAll();
  registerServiceWorker();
}

function bindEvents() {
  form.addEventListener("submit", onSaveEntry);
  previewBtn.addEventListener("click", updateRecommendationPreview);
  resetFormBtn.addEventListener("click", resetForm);

  sliderIds.forEach((id) => {
    document.getElementById(id).addEventListener("input", updateSliderLabel);
  });

  [
    "checkTime",
    "eaten",
    "hydration",
    "caffeine",
    "exercised",
    "swum",
    "labor",
    "sleep",
    "socialCapacity",
    "bodyNotes"
  ].forEach((id) => {
    const el = document.getElementById(id);
    el.addEventListener("input", updateRecommendationPreview);
    el.addEventListener("change", updateRecommendationPreview);
  });

  document.querySelectorAll('input[name="decisionFilter"]').forEach((checkbox) => {
    checkbox.addEventListener("change", updateRecommendationPreview);
  });

  document.querySelectorAll(".preset-btn").forEach((btn) => {
    btn.addEventListener("click", () => applyPreset(btn.dataset.preset));
  });

  [filterDate, filterRegulation, filterEnergy, filterRecommendation].forEach((el) => {
    el.addEventListener("input", renderHistory);
    el.addEventListener("change", renderHistory);
  });

  clearFiltersBtn.addEventListener("click", clearFilters);
  exportBtn.addEventListener("click", exportEntries);
  importInput.addEventListener("change", importEntries);

  todayOnlyToggle.addEventListener("click", () => {
    const current = todayOnlyToggle.getAttribute("aria-pressed") === "true";
    const next = !current;
    todayOnlyToggle.setAttribute("aria-pressed", String(next));
    todayOnlyToggle.textContent = next ? "Today Only On" : "Today Only";
    localStorage.setItem(TODAY_ONLY_KEY, JSON.stringify(next));
    renderHistory();
  });
}

function bindSliderLabels() {
  sliderIds.forEach((id) => updateSliderLabel({ target: document.getElementById(id) }));
}

function updateSliderLabel(event) {
  const input = event.target;
  const label = document.getElementById(`${input.id}Value`);
  if (label) label.textContent = input.value;
  updateRecommendationPreview();
}

function setDefaultDateTime() {
  const checkTime = document.getElementById("checkTime");
  if (!checkTime.value) {
    checkTime.value = toDatetimeLocalValue(new Date());
  }
}

function toDatetimeLocalValue(date) {
  const offset = date.getTimezoneOffset();
  const local = new Date(date.getTime() - offset * 60000);
  return local.toISOString().slice(0, 16);
}

function getEntries() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
  } catch {
    return [];
  }
}

function saveEntries(entries) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
}

function getFormData() {
  const decisionFilter = Array.from(
    document.querySelectorAll('input[name="decisionFilter"]:checked')
  ).map((el) => el.value);

  return {
    id: entryIdInput.value || crypto.randomUUID(),
    checkTime: document.getElementById("checkTime").value,
    eaten: document.getElementById("eaten").value,
    hydration: document.getElementById("hydration").value,
    caffeine: document.getElementById("caffeine").value,
    exercised: document.getElementById("exercised").value,
    swum: document.getElementById("swum").value,
    labor: document.getElementById("labor").value,
    sleep: document.getElementById("sleep").value,
    energy: Number(document.getElementById("energy").value),
    activation: Number(document.getElementById("activation").value),
    regulation: Number(document.getElementById("regulation").value),
    clarity: Number(document.getElementById("clarity").value),
    socialCapacity: document.getElementById("socialCapacity").value,
    bodyNotes: document.getElementById("bodyNotes").value.trim(),
    decisionFilter,
    createdAt: new Date().toISOString()
  };
}

function analyzeState(entry) {
  let proceedScore = 0;
  let cautionScore = 0;
  let delayScore = 0;
  const actions = [];
  const rationale = [];

  if (entry.eaten === "No") {
    delayScore += 3;
    actions.push("Eat first");
    rationale.push("under-fueled");
  } else if (entry.eaten === "Lightly") {
    cautionScore += 1;
    rationale.push("lightly fueled");
  } else {
    proceedScore += 1;
  }

  if (entry.hydration === "Low") {
    delayScore += 2;
    actions.push("Hydrate first");
    rationale.push("low hydration");
  } else if (entry.hydration === "Okay") {
    cautionScore += 1;
  } else {
    proceedScore += 1;
  }

  if (entry.exercised === "No" && entry.energy <= 2 && entry.labor === "None") {
    cautionScore += 1;
    actions.push("Exercise first");
    rationale.push("movement may help");
  }

  if (entry.swum === "Yes" && entry.regulation >= 4) {
    proceedScore += 1;
    rationale.push("post-swim regulation");
  }

  if (entry.labor === "Moderate") {
    cautionScore += 1;
    rationale.push("body carrying labor load");
  }

  if (entry.labor === "Heavy") {
    delayScore += 2;
    actions.push("Rest / pause");
    rationale.push("body loaded from labor");
  }

  if (entry.sleep === "Under-slept") {
    cautionScore += 2;
    rationale.push("under-slept");
  }

  if (entry.sleep === "Strong") {
    proceedScore += 1;
  }

  if (entry.activation >= 4) {
    delayScore += 2;
    actions.push("Light communication only");
    rationale.push("high activation");
  }

  if (entry.regulation <= 2) {
    delayScore += 2;
    actions.push("Rest / pause");
    rationale.push("low regulation");
  } else if (entry.regulation >= 4) {
    proceedScore += 2;
  } else {
    cautionScore += 1;
  }

  if (entry.clarity <= 2) {
    delayScore += 2;
    actions.push("Not fit for high-stakes decisions");
    rationale.push("low clarity");
  } else if (entry.clarity >= 4) {
    proceedScore += 2;
  }

  if (entry.energy <= 2 && entry.labor !== "Heavy") {
    cautionScore += 1;
    rationale.push("low energy");
  }

  if (entry.socialCapacity === "Low") {
    cautionScore += 1;
    actions.push("Light communication only");
  } else if (entry.socialCapacity === "High") {
    proceedScore += 1;
  }

  if (entry.caffeine === "High" && entry.activation >= 3) {
    cautionScore += 1;
    rationale.push("stimulation may be elevated");
  }

  const notes = entry.bodyNotes.toLowerCase();
  if (notes.includes("hungry") || notes.includes("under-fueled")) {
    delayScore += 2;
    actions.push("Eat first");
  }
  if (notes.includes("overstimulated") || notes.includes("tight chest")) {
    delayScore += 2;
    actions.push("Rest / pause");
    actions.push("Light communication only");
  }
  if (notes.includes("knee") || notes.includes("irritated")) {
    cautionScore += 1;
    rationale.push("body irritation noted");
  }
  if (notes.includes("calm")) {
    proceedScore += 1;
  }

  const userFilters = Array.isArray(entry.decisionFilter) ? entry.decisionFilter : [];
  if (userFilters.includes("Eat first")) delayScore += 1;
  if (userFilters.includes("Hydrate first")) delayScore += 1;
  if (userFilters.includes("Exercise first")) cautionScore += 1;
  if (userFilters.includes("Rest / pause")) delayScore += 1;
  if (userFilters.includes("Good for difficult conversation")) proceedScore += 2;
  if (userFilters.includes("Good for planning")) proceedScore += 1;
  if (userFilters.includes("Good for errands")) proceedScore += 1;
  if (userFilters.includes("Good for creative work")) proceedScore += 1;
  if (userFilters.includes("Not fit for high-stakes decisions")) delayScore += 2;
  if (userFilters.includes("Light communication only")) cautionScore += 2;

  const uniqueActions = [...new Set(actions)];

  let recommendationType = "caution";
  let recommendation = "Pause briefly and make the next move deliberately.";

  if (delayScore >= proceedScore + 2 || delayScore >= 5) {
    recommendationType = "delay";
    if (uniqueActions.includes("Eat first")) {
      recommendation = "Eat before discussing anything serious.";
    } else if (uniqueActions.includes("Hydrate first")) {
      recommendation = "Hydrate and pause before making a decision.";
    } else if (entry.labor === "Heavy") {
      recommendation = "Body appears loaded from labor; favor recovery over intensity.";
    } else if (entry.regulation <= 2 || entry.clarity <= 2) {
      recommendation = "Delay high-stakes decisions and regulate first.";
    } else {
      recommendation = "Not fit for high-stakes decisions right now; regulate first.";
    }
  } else if (proceedScore >= delayScore + 2 && proceedScore >= 4) {
    recommendationType = "proceed";
    if (entry.clarity >= 4 && entry.regulation >= 4) {
      recommendation = "Good state for planning or financial action.";
    } else if (entry.socialCapacity !== "Low" && entry.activation <= 3) {
      recommendation = "You appear regulated enough for communication.";
    } else if (entry.energy >= 4 && entry.clarity >= 4) {
      recommendation = "Good state for creative work or errands.";
    } else {
      recommendation = "You are fit for useful action; proceed deliberately.";
    }
  } else {
    recommendationType = "caution";
    if (entry.eaten !== "Adequately" && entry.exercised === "No") {
      recommendation = "You are under-fueled and under-exercised; delay difficult communication.";
    } else if (uniqueActions.includes("Hydrate first")) {
      recommendation = "Hydrate first, then reassess.";
    } else if (uniqueActions.includes("Exercise first")) {
      recommendation = "Movement may improve state before harder decisions.";
    } else {
      recommendation = "Use caution; stabilize inputs before anything high-stakes.";
    }
  }

  const recommendedActions = buildRecommendedActions(entry, recommendationType, uniqueActions);

  return {
    recommendation,
    recommendationType,
    recommendedActions,
    rationale: [...new Set(rationale)].filter(Boolean),
    scores: { proceedScore, cautionScore, delayScore }
  };
}

function buildRecommendedActions(entry, recommendationType, existingActions) {
  const actions = [...existingActions];

  if (entry.eaten !== "Adequately" && !actions.includes("Eat first")) {
    actions.push("Eat first");
  }

  if (entry.hydration === "Low" && !actions.includes("Hydrate first")) {
    actions.push("Hydrate first");
  }

  if (entry.exercised === "No" && entry.labor === "None" && entry.energy <= 3 && !actions.includes("Exercise first")) {
    actions.push("Exercise first");
  }

  if ((entry.labor === "Heavy" || entry.regulation <= 2) && !actions.includes("Rest / pause")) {
    actions.push("Rest / pause");
  }

  if (recommendationType === "proceed" && entry.clarity >= 4 && !actions.includes("Good for planning")) {
    actions.push("Good for planning");
  }

  if (recommendationType === "proceed" && entry.energy >= 4 && !actions.includes("Good for creative work")) {
    actions.push("Good for creative work");
  }

  if (entry.socialCapacity === "Low" && !actions.includes("Light communication only")) {
    actions.push("Light communication only");
  }

  if ((entry.clarity <= 2 || recommendationType === "delay") && !actions.includes("Not fit for high-stakes decisions")) {
    actions.push("Not fit for high-stakes decisions");
  }

  return [...new Set(actions)];
}

function updateRecommendationPreview() {
  const entry = getFormData();
  const analysis = analyzeState(entry);
  renderRecommendationBox(analysis);
  return analysis;
}

function renderRecommendationBox(analysis) {
  recommendationText.textContent = analysis.recommendation;
  recommendationMeta.textContent = analysis.recommendedActions.length
    ? `Suggested filter: ${analysis.recommendedActions.join(" • ")}`
    : "";
  recommendationBox.classList.remove("status-proceed", "status-caution", "status-delay");
  recommendationBox.classList.add(`status-${analysis.recommendationType}`);
}

function onSaveEntry(event) {
  event.preventDefault();

  const entry = getFormData();
  const analysis = analyzeState(entry);

  const enrichedEntry = {
    ...entry,
    recommendation: analysis.recommendation,
    recommendationType: analysis.recommendationType,
    autoRecommendedActions: analysis.recommendedActions,
    rationale: analysis.rationale,
    updatedAt: new Date().toISOString()
  };

  const entries = getEntries();
  const existingIndex = entries.findIndex((item) => item.id === enrichedEntry.id);

  if (existingIndex >= 0) {
    entries[existingIndex] = { ...entries[existingIndex], ...enrichedEntry };
  } else {
    entries.unshift(enrichedEntry);
  }

  entries.sort((a, b) => new Date(b.checkTime) - new Date(a.checkTime));
  saveEntries(entries);

  resetForm();
  renderAll();
}

function renderAll() {
  updateRecommendationPreview();
  renderSummary();
  renderHistory();
}

function renderSummary() {
  const entries = getEntries();
  const today = formatDateKey(new Date());
  const todayEntries = entries.filter((entry) => formatDateKey(new Date(entry.checkTime)) === today);
  const latest = entries[0];

  summaryCheckins.textContent = String(todayEntries.length);
  summaryRegulation.textContent = latest ? `${latest.regulation}/5` : "—";
  summaryClarity.textContent = latest ? `${latest.clarity}/5` : "—";
  summaryRecommendation.textContent = latest ? latest.recommendation : "No check-ins yet";
}

function renderHistory() {
  const entries = getFilteredEntries();

  if (!entries.length) {
    historyList.innerHTML = `<div class="empty-state">No matching state checks.</div>`;
    return;
  }

  historyList.innerHTML = entries.map(renderEntryCard).join("");

  historyList.querySelectorAll("[data-edit-id]").forEach((btn) => {
    btn.addEventListener("click", () => editEntry(btn.dataset.editId));
  });

  historyList.querySelectorAll("[data-delete-id]").forEach((btn) => {
    btn.addEventListener("click", () => deleteEntry(btn.dataset.deleteId));
  });
}

function renderEntryCard(entry) {
  const date = new Date(entry.checkTime);
  const dateLabel = date.toLocaleDateString([], {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric"
  });
  const timeLabel = date.toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit"
  });

  const pillClass =
    entry.recommendationType === "proceed"
      ? "pill-proceed"
      : entry.recommendationType === "delay"
      ? "pill-delay"
      : "pill-caution";

  return `
    <article class="entry-card">
      <div class="entry-card-top">
        <div>
          <div class="entry-time">${escapeHtml(timeLabel)}</div>
          <div class="entry-date">${escapeHtml(dateLabel)}</div>
        </div>
        <div class="entry-status-pill ${pillClass}">
          ${escapeHtml(formatRecommendationType(entry.recommendationType))}
        </div>
      </div>
      <div class="entry-body">
        <div class="entry-rec">${escapeHtml(entry.recommendation)}</div>

        <div class="entry-grid">
          <div class="entry-metric">
            <span class="entry-metric-label">Inputs</span>
            ${escapeHtml(`${entry.eaten}, ${entry.hydration}, ${entry.sleep}`)}
          </div>
          <div class="entry-metric">
            <span class="entry-metric-label">State</span>
            ${escapeHtml(`E${entry.energy} • A${entry.activation} • R${entry.regulation} • C${entry.clarity}`)}
          </div>
          <div class="entry-metric">
            <span class="entry-metric-label">Movement</span>
            ${escapeHtml(`Exercise: ${entry.exercised} • Swim: ${entry.swum}`)}
          </div>
          <div class="entry-metric">
            <span class="entry-metric-label">Load</span>
            ${escapeHtml(`Labor: ${entry.labor} • Social: ${entry.socialCapacity}`)}
          </div>
        </div>

        ${
          entry.autoRecommendedActions && entry.autoRecommendedActions.length
            ? `<div class="entry-chip-wrap">
                ${entry.autoRecommendedActions
                  .map((item) => `<div class="entry-chip">${escapeHtml(item)}</div>`)
                  .join("")}
              </div>`
            : ""
        }

        ${
          entry.bodyNotes
            ? `<p class="entry-notes">${escapeHtml(entry.bodyNotes)}</p>`
            : ""
        }

        <div class="entry-actions">
          <button class="entry-btn" type="button" data-edit-id="${entry.id}">Edit</button>
          <button class="entry-btn delete" type="button" data-delete-id="${entry.id}">Delete</button>
        </div>
      </div>
    </article>
  `;
}

function getFilteredEntries() {
  let entries = [...getEntries()];
  const todayOnly = todayOnlyToggle.getAttribute("aria-pressed") === "true";

  if (todayOnly) {
    const today = formatDateKey(new Date());
    entries = entries.filter((entry) => formatDateKey(new Date(entry.checkTime)) === today);
  }

  if (filterDate.value) {
    entries = entries.filter((entry) => entry.checkTime.startsWith(filterDate.value));
  }

  if (filterRegulation.value) {
    entries = entries.filter((entry) => String(entry.regulation) === filterRegulation.value);
  }

  if (filterEnergy.value) {
    entries = entries.filter((entry) => String(entry.energy) === filterEnergy.value);
  }

  if (filterRecommendation.value) {
    entries = entries.filter((entry) => entry.recommendationType === filterRecommendation.value);
  }

  return entries.sort((a, b) => new Date(b.checkTime) - new Date(a.checkTime));
}

function editEntry(id) {
  const entry = getEntries().find((item) => item.id === id);
  if (!entry) return;

  formTitle.textContent = "Edit State Check";
  saveBtn.textContent = "Update State Check";

  entryIdInput.value = entry.id;
  document.getElementById("checkTime").value = entry.checkTime;
  document.getElementById("eaten").value = entry.eaten;
  document.getElementById("hydration").value = entry.hydration;
  document.getElementById("caffeine").value = entry.caffeine;
  document.getElementById("exercised").value = entry.exercised;
  document.getElementById("swum").value = entry.swum;
  document.getElementById("labor").value = entry.labor;
  document.getElementById("sleep").value = entry.sleep;
  document.getElementById("energy").value = entry.energy;
  document.getElementById("activation").value = entry.activation;
  document.getElementById("regulation").value = entry.regulation;
  document.getElementById("clarity").value = entry.clarity;
  document.getElementById("socialCapacity").value = entry.socialCapacity;
  document.getElementById("bodyNotes").value = entry.bodyNotes || "";

  document.querySelectorAll('input[name="decisionFilter"]').forEach((checkbox) => {
    checkbox.checked = Array.isArray(entry.decisionFilter)
      ? entry.decisionFilter.includes(checkbox.value)
      : false;
  });

  bindSliderLabels();
  updateRecommendationPreview();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function deleteEntry(id) {
  const confirmed = window.confirm("Delete this state check?");
  if (!confirmed) return;

  const entries = getEntries().filter((item) => item.id !== id);
  saveEntries(entries);
  renderAll();

  if (entryIdInput.value === id) {
    resetForm();
  }
}

function resetForm() {
  form.reset();
  entryIdInput.value = "";
  formTitle.textContent = "Add State Check";
  saveBtn.textContent = "Save State Check";
  setDefaultDateTime();

  document.getElementById("energy").value = 3;
  document.getElementById("activation").value = 3;
  document.getElementById("regulation").value = 3;
  document.getElementById("clarity").value = 3;
  bindSliderLabels();
  updateRecommendationPreview();
}

function applyPreset(presetName) {
  const preset = presets[presetName];
  if (!preset) return;

  Object.entries(preset).forEach(([key, value]) => {
    const el = document.getElementById(key);
    if (!el) return;
    el.value = value;
  });

  bindSliderLabels();
  updateRecommendationPreview();
}

function clearFilters() {
  filterDate.value = "";
  filterRegulation.value = "";
  filterEnergy.value = "";
  filterRecommendation.value = "";
  renderHistory();
}

function exportEntries() {
  const entries = getEntries();
  const payload = {
    app: "State Check",
    version: 1,
    exportedAt: new Date().toISOString(),
    entries
  };

  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: "application/json"
  });

  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const stamp = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `state-check-export-${stamp}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

function importEntries(event) {
  const file = event.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(reader.result);
      const incomingEntries = Array.isArray(data) ? data : data.entries;

      if (!Array.isArray(incomingEntries)) {
        throw new Error("Invalid import format.");
      }

      const existing = getEntries();
      const merged = mergeEntries(existing, incomingEntries);
      saveEntries(merged);
      renderAll();
      alert("Import complete.");
    } catch (error) {
      alert("Import failed. Please use a valid State Check JSON file.");
    } finally {
      importInput.value = "";
    }
  };
  reader.readAsText(file);
}

function mergeEntries(existing, incoming) {
  const map = new Map();

  [...existing, ...incoming].forEach((entry) => {
    if (!entry.id) entry.id = crypto.randomUUID();
    map.set(entry.id, entry);
  });

  return Array.from(map.values()).sort((a, b) => new Date(b.checkTime) - new Date(a.checkTime));
}

function formatDateKey(date) {
  return new Date(date).toISOString().slice(0, 10);
}

function formatRecommendationType(type) {
  if (type === "proceed") return "Proceed";
  if (type === "delay") return "Delay / Regulate";
  return "Caution";
}

function escapeHtml(str = "") {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function restoreTodayOnlyToggle() {
  let todayOnly = false;
  try {
    todayOnly = JSON.parse(localStorage.getItem(TODAY_ONLY_KEY)) || false;
  } catch {
    todayOnly = false;
  }
  todayOnlyToggle.setAttribute("aria-pressed", String(todayOnly));
  todayOnlyToggle.textContent = todayOnly ? "Today Only On" : "Today Only";
}

function registerServiceWorker() {
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./service-worker.js").catch((error) => {
        console.error("Service worker registration failed:", error);
      });
    });
  }
}