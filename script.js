// ============================================================================
// Splash Squad: The Diving Coach AI Team
// Static, front-end-only app. All LLM calls happen directly from the browser.
// ============================================================================

// --- LLM endpoint config ------------------------------------------------
// Fixed shared class proxy — every visitor uses this same endpoint/key, no UI needed.
const ENDPOINT = "https://vibe-proxy-gqv4.onrender.com/v1/chat/completions";
const API_KEY = "sk-vibe-summer-2026";
const DEFAULT_MODEL = "class-chat-model";

function buildRequestBody(model, promptText) {
  return {
    model,
    messages: [{ role: "user", content: promptText }],
  };
}

function extractReplyText(data) {
  return data?.choices?.[0]?.message?.content ?? "";
}

async function callLlm(promptText) {
  let response;
  try {
    response = await fetch(ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${API_KEY}`,
      },
      body: JSON.stringify(buildRequestBody(DEFAULT_MODEL, promptText)),
    });
  } catch (networkErr) {
    throw new Error("Network error — couldn't reach the coaching API. Check your connection.");
  }

  if (response.status === 401 || response.status === 403) {
    throw new Error("That API key was rejected. Double-check it in the left panel.");
  }
  if (response.status === 429) {
    throw new Error("Rate limited — the coaching API is busy. Try again in a moment.");
  }
  if (!response.ok) {
    throw new Error(`Coaching API error (status ${response.status}). Please try again.`);
  }

  const data = await response.json();
  const reply = extractReplyText(data);
  if (!reply) {
    throw new Error("The coaching API returned an empty response.");
  }
  return reply;
}

// --- Agent roster ---------------------------------------------------------

const HEAD_COACH = {
  id: "headcoach",
  name: "Head Coach",
  emoji: "🧑‍✈️",
  color: "var(--coach-color)",
  blurb: "Runs the squad, sets the game plan, and delivers the final report.",
};

const WORKER_AGENTS = [
  {
    id: "technique",
    name: "Technique Analyst",
    emoji: "🤸",
    color: "var(--technique-color)",
    blurb: "Breaks your dive down frame-by-frame and spots quick wins.",
    buildPrompt: ({ diveType, skillLevel, userRequest }) =>
      `You are the Technique Analyst on a springboard/platform diving coaching team, "Splash Squad". ` +
      `A ${skillLevel} diver asked for help with a ${diveType} dive: "${userRequest}". ` +
      `Analyze the dive mechanics (approach, hurdle, takeoff, flight position, rotation, entry) ` +
      `and suggest 2-3 concrete, specific technique improvements. Keep it focused and actionable.`,
  },
  {
    id: "scoring",
    name: "Scoring Judge",
    emoji: "🏅",
    color: "var(--scoring-color)",
    blurb: "Thinks in DD and deductions — tells you how the judges see it.",
    buildPrompt: ({ diveType, skillLevel, userRequest }) =>
      `You are the Scoring Judge on the "Splash Squad" diving coaching team. ` +
      `A ${skillLevel} diver is working on a ${diveType} dive: "${userRequest}". ` +
      `Explain how this dive would be scored: mention Degree of Difficulty (DD), the typical ` +
      `execution score range, judges' criteria, and common causes of deductions. ` +
      `Include a short illustrative sample score breakdown (e.g. per-judge scores and a final total).`,
  },
  {
    id: "planner",
    name: "Training Planner",
    emoji: "📋",
    color: "var(--planner-color)",
    blurb: "Turns feedback into drills, reps, and a weekly plan.",
    buildPrompt: ({ diveType, skillLevel, userRequest }, priorOutputs) =>
      `You are the Training Planner on the "Splash Squad" diving coaching team. ` +
      `A ${skillLevel} diver is working on a ${diveType} dive: "${userRequest}". ` +
      `The team's Technique Analyst already gave this feedback:\n"""\n${priorOutputs.technique ?? "(no technique feedback available)"}\n"""\n` +
      `Using that feedback directly, build a short structured practice plan (dryland drills, ` +
      `board/platform reps, conditioning) that targets the specific issues mentioned above.`,
  },
  {
    id: "safety",
    name: "Safety & Rules Advisor",
    emoji: "🛟",
    color: "var(--safety-color)",
    blurb: "Keeps you safe and rule-compliant, FINA/USA Diving style.",
    buildPrompt: ({ diveType, skillLevel, userRequest }) =>
      `You are the Safety & Rules Advisor on the "Splash Squad" diving coaching team. ` +
      `A ${skillLevel} diver is working on a ${diveType} dive: "${userRequest}". ` +
      `Note the relevant safety cues (spotting, board clearance, water depth, warm-up) and any ` +
      `FINA/USA Diving rule considerations for this specific dive.`,
  },
];

// --- Persistent state -------------------------------------------------------

const STORAGE_KEYS = {
  history: "splashSquad_chatHistory",
  toggles: "splashSquad_agentToggles",
  theme: "splashSquad_theme",
};

const state = {
  chatHistory: [],
  toggles: { technique: true, scoring: true, planner: true, safety: true },
  theme: "light",
};

function loadState() {
  try {
    const history = localStorage.getItem(STORAGE_KEYS.history);
    if (history) state.chatHistory = JSON.parse(history);

    const toggles = localStorage.getItem(STORAGE_KEYS.toggles);
    if (toggles) state.toggles = { ...state.toggles, ...JSON.parse(toggles) };

    const theme = localStorage.getItem(STORAGE_KEYS.theme);
    if (theme) state.theme = theme;
  } catch {
    // Corrupt localStorage shouldn't break the app; fall back to defaults.
  }
}

function saveHistory() {
  localStorage.setItem(STORAGE_KEYS.history, JSON.stringify(state.chatHistory));
}
function saveToggles() {
  localStorage.setItem(STORAGE_KEYS.toggles, JSON.stringify(state.toggles));
}
function saveTheme() {
  localStorage.setItem(STORAGE_KEYS.theme, state.theme);
}

// --- DOM references ---------------------------------------------------------

const form = document.getElementById("request-form");
const diveTypeSelect = document.getElementById("dive-type");
const skillLevelSelect = document.getElementById("skill-level");
const userRequestInput = document.getElementById("user-request");
const runBtn = document.getElementById("run-btn");
const chatHistoryEl = document.getElementById("chat-history");
const loadingIndicator = document.getElementById("loading-indicator");
const traceListEl = document.getElementById("trace-list");
const themeToggleBtn = document.getElementById("theme-toggle");
const clearHistoryBtn = document.getElementById("clear-history-btn");
const agentToggleInputs = document.querySelectorAll(".agent-toggle");

// --- Rendering: chat history -------------------------------------------------

function renderChatMessage(message) {
  const div = document.createElement("div");
  div.className = `chat-message ${message.type}`;
  div.textContent = message.text;
  chatHistoryEl.appendChild(div);
}

function renderAllHistory() {
  chatHistoryEl.innerHTML = "";
  state.chatHistory.forEach(renderChatMessage);
  chatHistoryEl.scrollTop = chatHistoryEl.scrollHeight;
}

function addChatMessage(type, text) {
  const message = { type, text, timestamp: Date.now() };
  state.chatHistory.push(message);
  saveHistory();
  renderChatMessage(message);
  chatHistoryEl.scrollTop = chatHistoryEl.scrollHeight;
}

// --- Rendering: live agent trace ---------------------------------------------

let traceOrderCounter = 0;

function createTraceEntry(agent) {
  traceOrderCounter += 1;
  const order = traceOrderCounter;

  const details = document.createElement("details");
  details.className = "trace-entry";
  details.style.setProperty("--agent-color", agent.color);
  details.open = false;

  details.innerHTML = `
    <summary>
      <span>${agent.emoji}</span>
      <span>${agent.name}</span>
      <span class="trace-order">#${order}</span>
      <span class="trace-status queued">queued</span>
    </summary>
    <div class="trace-body">
      <h4>Prompt</h4>
      <pre class="trace-prompt">(waiting…)</pre>
      <h4>Response</h4>
      <pre class="trace-response">(waiting…)</pre>
    </div>
  `;

  traceListEl.appendChild(details);
  traceListEl.scrollTop = traceListEl.scrollHeight;
  return details;
}

function setTraceRunning(entryEl, promptText) {
  const statusEl = entryEl.querySelector(".trace-status");
  statusEl.className = "trace-status running";
  statusEl.innerHTML = `<span class="trace-spinner"></span> running`;
  entryEl.querySelector(".trace-prompt").textContent = promptText;
  entryEl.open = true;
}

function setTraceDone(entryEl, responseText) {
  const statusEl = entryEl.querySelector(".trace-status");
  statusEl.className = "trace-status done";
  statusEl.textContent = "done";
  entryEl.querySelector(".trace-response").textContent = responseText;
}

function setTraceError(entryEl, errorMessage) {
  const statusEl = entryEl.querySelector(".trace-status");
  statusEl.className = "trace-status error";
  statusEl.textContent = "error";
  entryEl.querySelector(".trace-response").textContent = errorMessage;
}

// --- Orchestration ------------------------------------------------------------

function buildFinalReportPrompt(context, outputs, skipped) {
  const sections = WORKER_AGENTS.filter((a) => outputs[a.id]).map(
    (a) => `${a.emoji} ${a.name}:\n"""\n${outputs[a.id]}\n"""`
  );
  const skippedNote = skipped.length
    ? `The following worker agents were turned off by the diver and skipped: ${skipped.join(", ")}.`
    : "";

  return (
    `You are the Head Coach of the "Splash Squad" diving coaching team, orchestrating your worker agents. ` +
    `A ${context.skillLevel} diver asked: "${context.userRequest}" about a ${context.diveType} dive. ` +
    `Your worker agents produced the following reports:\n\n${sections.join("\n\n")}\n\n` +
    `${skippedNote}\n` +
    `Write one combined, encouraging final coaching report for the diver. Use clear headers with ` +
    `emojis for each section you include, synthesize the workers' points (don't just repeat them ` +
    `verbatim), and end with a short motivating summary.`
  );
}

async function runCoachingSession(context) {
  const outputs = {};
  const skipped = [];

  const enabledAgents = WORKER_AGENTS.filter((agent) => state.toggles[agent.id]);
  WORKER_AGENTS.forEach((agent) => {
    if (!state.toggles[agent.id]) skipped.push(agent.name);
  });

  // The Head Coach dynamically plans the run order via an LLM call instead of
  // using a fixed sequence, so the pipeline adapts per request.
  const orderedAgents = await planAgentOrder(context, enabledAgents);

  for (const agent of orderedAgents) {
    const traceEl = createTraceEntry(agent);
    const promptText = agent.buildPrompt(context, outputs);
    setTraceRunning(traceEl, promptText);
    try {
      const reply = await callLlm(promptText);
      outputs[agent.id] = reply;
      setTraceDone(traceEl, reply);
    } catch (err) {
      setTraceError(traceEl, err.message);
      outputs[agent.id] = null;
    }
  }

  const headCoachTraceEl = createTraceEntry(HEAD_COACH);
  const finalPrompt = buildFinalReportPrompt(context, outputs, skipped);
  setTraceRunning(headCoachTraceEl, finalPrompt);

  try {
    const finalReport = await callLlm(finalPrompt);
    setTraceDone(headCoachTraceEl, finalReport);
    addChatMessage("report", `🧑‍✈️ Head Coach's Report\n\n${finalReport}`);
  } catch (err) {
    setTraceError(headCoachTraceEl, err.message);
    addChatMessage("report", `⚠️ The Head Coach couldn't finish the report: ${err.message}`);
  }
}

async function planAgentOrder(context, enabledAgents) {
  if (enabledAgents.length <= 1) return enabledAgents;

  const planTraceEl = createTraceEntry(HEAD_COACH);
  const idOptions = enabledAgents.map((a) => a.id);
  const rosterText = enabledAgents.map((a) => `- ${a.id}: ${a.name} (${a.blurb})`).join("\n");
  const planPrompt =
    `You are the Head Coach of the "Splash Squad" diving coaching team, deciding which of your ` +
    `active worker agents to call and in what order for this specific request.\n` +
    `Diver request: "${context.userRequest}" (${context.skillLevel}, ${context.diveType} dive).\n` +
    `Active worker agents:\n${rosterText}\n` +
    `Reply with ONLY a JSON array of agent ids from [${idOptions.join(", ")}], each included exactly ` +
    `once, ordered the way you'd actually run them for this request. No extra text.`;

  setTraceRunning(planTraceEl, planPrompt);

  try {
    const reply = await callLlm(planPrompt);
    const match = reply.match(/\[[\s\S]*\]/);
    const parsedIds = match ? JSON.parse(match[0]) : null;

    const idToAgent = new Map(enabledAgents.map((a) => [a.id, a]));
    const ordered = Array.isArray(parsedIds)
      ? parsedIds.map((id) => idToAgent.get(id)).filter(Boolean)
      : [];

    // Fall back to the default roster order for any agent the plan missed.
    enabledAgents.forEach((agent) => {
      if (!ordered.includes(agent)) ordered.push(agent);
    });

    setTraceDone(planTraceEl, `Planned order: ${ordered.map((a) => a.name).join(" → ")}`);
    return ordered;
  } catch (err) {
    setTraceError(planTraceEl, `${err.message} — falling back to default order.`);
    return enabledAgents;
  }
}

// --- Event wiring ---------------------------------------------------------

form.addEventListener("submit", async (event) => {
  event.preventDefault();

  const context = {
    diveType: diveTypeSelect.value,
    skillLevel: skillLevelSelect.value,
    userRequest: userRequestInput.value.trim(),
  };

  if (!context.userRequest) return;

  addChatMessage("user", context.userRequest);
  userRequestInput.value = "";

  runBtn.disabled = true;
  loadingIndicator.classList.remove("hidden");

  try {
    await runCoachingSession(context);
  } finally {
    runBtn.disabled = false;
    loadingIndicator.classList.add("hidden");
  }
});

agentToggleInputs.forEach((input) => {
  input.addEventListener("change", () => {
    state.toggles[input.dataset.agent] = input.checked;
    saveToggles();
  });
});

themeToggleBtn.addEventListener("click", () => {
  state.theme = state.theme === "dark" ? "light" : "dark";
  applyTheme();
  saveTheme();
});

clearHistoryBtn.addEventListener("click", () => {
  state.chatHistory = [];
  saveHistory();
  chatHistoryEl.innerHTML = "";
  traceListEl.innerHTML = "";
  traceOrderCounter = 0;
});

function applyTheme() {
  document.body.classList.toggle("dark", state.theme === "dark");
  themeToggleBtn.textContent = state.theme === "dark" ? "☀️ Light Mode" : "🌙 Dark Mode";
}

// --- Init ---------------------------------------------------------------

function init() {
  loadState();

  Object.entries(state.toggles).forEach(([agentId, enabled]) => {
    const input = document.querySelector(`.agent-toggle[data-agent="${agentId}"]`);
    if (input) input.checked = enabled;
  });

  applyTheme();
  renderAllHistory();
}

init();
