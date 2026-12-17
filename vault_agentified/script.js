const STORAGE_KEY = "profile_vault_state_v1";

const DEFAULT_PROFILE = {
  projectName: "",
  tagline: "",
  problemSolution: "",
  location: "",
  teamSummary: "",
  budgetNeeded: "",
  links: "",
  timeline: "",
  impactMetric: "",
  contactEmail: ""
};

const DEFAULT_SHARING = {
  projectName: true,
  tagline: true,
  problemSolution: true,
  location: true,
  teamSummary: true,
  budgetNeeded: false,
  links: true,
  timeline: false,
  impactMetric: false,
  contactEmail: false
};

const SAMPLE_PROFILE = {
  projectName: "Profile Vault & Auto-Mapper",
  tagline: "Local-first profile vault and requirement auto-mapper with human-in-the-loop packet review",
  problemSolution: "Builders and teams repeatedly copy project details, links, and readiness notes across applications. Profile Vault keeps canonical fields in localStorage, flags missing or private fields against target criteria, and prepares reviewable packets.",
  location: "Riga, Latvia",
  teamSummary: "Small team building local-first browser & multi-agent web workflows",
  budgetNeeded: "EUR 5,000 for pilot deployment, testing, and documentation",
  links: "https://github.com/Op3nSynapse/profile-vault-agent",
  timeline: "Q1 local vault & privacy hardening, Q2 municipal pilot, Q3 public release",
  impactMetric: "500+ builders supported & 80% faster grant application preparation",
  contactEmail: "hello@op3nsynapse.example"
};

const SAMPLE_PRESET = {
  targetName: "Baltic Civic Demo Fund",
  requiredFieldsText: "project name, problem and solution, location, budget, repo link, timeline, impact metric",
  notes: "Prepared from local vault sample with human-in-the-loop review."
};

const PRESETS = {
  "civic-grant": {
    targetName: "Baltic Civic Demo Fund",
    requiredFieldsText: "project name, problem and solution, location, budget, repo link, timeline, impact metric",
    notes: "Open Civic Infrastructure Micro-Grant (Demo) requirements."
  },
  "oss-fellowship": {
    targetName: "Open-Source Commons Fellowship",
    requiredFieldsText: "project name, one-line summary, problem and solution, team, repo link, contact email",
    notes: "Focus on reproducible local-first tooling and open standards."
  },
  "pilot-partner": {
    targetName: "Municipal Pilot Partner Brief",
    requiredFieldsText: "project name, location, team, budget, timeline, impact metric",
    notes: "Seeking partner site and baseline evaluation metrics."
  }
};

// Ordered from specific multi-word phrases to single words so "team name" or "project summary"
// never falsely map to projectName.
const FIELD_RULES = [
  { fieldKey: "teamSummary", keywords: ["team name", "team summary", "team", "members", "roles", "organization", "who"] },
  { fieldKey: "tagline", keywords: ["project summary", "one-line summary", "one line summary", "summary", "tagline", "pitch", "overview", "abstract"] },
  { fieldKey: "problemSolution", keywords: ["problem and solution", "problem & solution", "problem", "solution", "description", "approach", "what you build"] },
  { fieldKey: "impactMetric", keywords: ["impact metric", "impact", "metric", "kpi", "outcome", "beneficiaries"] },
  { fieldKey: "timeline", keywords: ["12-month timeline", "timeline", "schedule", "roadmap", "milestones", "duration"] },
  { fieldKey: "budgetNeeded", keywords: ["budget", "funding", "grant amount", "amount", "cost", "eur", "usd"] },
  { fieldKey: "links", keywords: ["repo link", "repository", "link", "url", "repo", "github", "website", "demo", "portfolio"] },
  { fieldKey: "location", keywords: ["location", "region", "country", "city", "jurisdiction"] },
  { fieldKey: "contactEmail", keywords: ["contact email", "email", "contact"] },
  { fieldKey: "projectName", keywords: ["project name", "project title", "title", "initiative", "project"] }
];

function createDefaultState() {
  return {
    profile: { ...DEFAULT_PROFILE },
    sharing: { ...DEFAULT_SHARING },
    targetName: "",
    requiredFieldsText: "",
    notes: "",
    lastMapping: {
      targetName: "",
      mapped: [],
      missing: []
    },
    packets: []
  };
}

function loadState() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultState();
    const parsed = JSON.parse(raw);
    const base = createDefaultState();
    const loaded = {
      ...base,
      ...parsed,
      profile: { ...base.profile, ...(parsed.profile || {}) },
      sharing: { ...base.sharing, ...(parsed.sharing || {}) },
      lastMapping: { ...base.lastMapping, ...(parsed.lastMapping || {}) },
      packets: Array.isArray(parsed.packets) ? parsed.packets : []
    };
    sanitizeStateForPrivacy(loaded);
    return loaded;
  } catch {
    return createDefaultState();
  }
}

let state = loadState();
let pendingModalPayload = null;

function formatDraftSummary(targetName, mapped, missing, extraNote) {
  const mappedLines = mapped.map((m) => `- ${m.requirement}: ${m.value}`);
  const missingLines = missing.map((m) => `- ${m.requirement} [${m.reason}]`);
  return [
    `Target: ${targetName}`,
    mappedLines.length ? `Mapped Fields:\n${mappedLines.join("\n")}` : "Mapped Fields: None",
    missingLines.length ? `Needs Attention:\n${missingLines.join("\n")}` : "Needs Attention: None",
    extraNote ? `Notes / Gap Answers: ${extraNote}` : ""
  ]
    .filter(Boolean)
    .join("\n\n");
}

function sanitizeStateForPrivacy(targetState = state) {
  // 1. Scrub unshared values from lastMapping
  if (targetState.lastMapping && Array.isArray(targetState.lastMapping.mapped)) {
    const stillShared = [];
    const newlyBlocked = [];
    for (const item of targetState.lastMapping.mapped) {
      if (item.fieldKey && !targetState.sharing[item.fieldKey]) {
        newlyBlocked.push({
          requirement: item.requirement,
          reason: `Vault field "${item.fieldKey}" is marked private (not shared)`
        });
      } else {
        stillShared.push(item);
      }
    }
    targetState.lastMapping = {
      ...targetState.lastMapping,
      mapped: stillShared,
      missing: [...(targetState.lastMapping.missing || []), ...newlyBlocked]
    };
  }

  // 2. Scrub unshared values from saved packets
  if (Array.isArray(targetState.packets)) {
    targetState.packets = targetState.packets.map((pkt) => {
      if (!Array.isArray(pkt.mapped)) return pkt;
      const filteredMapped = [];
      const extraMissing = [];
      for (const m of pkt.mapped) {
        if (m.fieldKey && !targetState.sharing[m.fieldKey]) {
          extraMissing.push({
            requirement: m.requirement,
            reason: `Vault field "${m.fieldKey}" was unshared`
          });
        } else {
          filteredMapped.push(m);
        }
      }
      const nextMissing = [...(pkt.missing || []), ...extraMissing];
      return {
        ...pkt,
        mapped: filteredMapped,
        missing: nextMissing,
        mappedCount: filteredMapped.length,
        missingCount: nextMissing.length,
        draftSummary: formatDraftSummary(
          pkt.targetName || "Untitled Packet",
          filteredMapped,
          nextMissing,
          pkt.notes || ""
        )
      };
    });
  }

  // 3. Scrub pending review modal payload if open
  if (pendingModalPayload) {
    pendingModalPayload = {
      ...pendingModalPayload,
      mapped: (pendingModalPayload.mapped || []).filter(
        (m) => !m.fieldKey || Boolean(targetState.sharing[m.fieldKey])
      )
    };
  }
}

function persistState() {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    setStatus("Changes could not be saved. Check browser storage before reloading.");
    throw new Error("Vault storage unavailable.");
  }
}

function computeDigest(inputText) {
  let hash = 2166136261;
  const str = String(inputText || "");
  for (let i = 0; i < str.length; i += 1) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `fnv1a-${(hash >>> 0).toString(16).padStart(8, "0")}`;
}

function parseRequirements(text) {
  return String(text || "")
    .split(/[\n,;]+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

export function matchRequirementToField(reqText) {
  const lower = String(reqText || "").toLowerCase().trim();
  if (!lower) return null;
  for (const rule of FIELD_RULES) {
    if (rule.keywords.some((word) => lower.includes(word))) {
      return rule.fieldKey;
    }
  }
  return null;
}

export function computeMapping(targetName, requiredFieldsText, notes) {
  const cleanTarget = String(targetName || state.targetName || "Target Service").trim() || "Target Service";
  const cleanReqText = String(requiredFieldsText ?? state.requiredFieldsText ?? "").trim();
  const cleanNotes = String(notes ?? state.notes ?? "").trim();
  const requirements = parseRequirements(cleanReqText);

  const mapped = [];
  const missing = [];

  for (const req of requirements) {
    const fieldKey = matchRequirementToField(req);
    if (!fieldKey) {
      missing.push({
        requirement: req,
        reason: "No matching vault field yet"
      });
      continue;
    }

    const value = String(state.profile[fieldKey] || "").trim();
    const isShared = Boolean(state.sharing[fieldKey]);

    if (!value) {
      missing.push({
        requirement: req,
        reason: `Vault field "${fieldKey}" is empty`
      });
    } else if (!isShared) {
      missing.push({
        requirement: req,
        reason: `Vault field "${fieldKey}" is marked private (not shared)`
      });
    } else {
      mapped.push({
        requirement: req,
        fieldKey,
        value
      });
    }
  }

  state.targetName = cleanTarget;
  state.requiredFieldsText = cleanReqText;
  state.notes = cleanNotes;
  state.lastMapping = {
    targetName: cleanTarget,
    mapped,
    missing
  };
  persistState();
  renderAll();
  return state.lastMapping;
}

function writeFormFromState() {
  for (const key of Object.keys(DEFAULT_PROFILE)) {
    const input = document.getElementById(key);
    if (input) input.value = state.profile[key] || "";
    const toggle = document.getElementById(`share_${key}`);
    if (toggle) toggle.checked = Boolean(state.sharing[key]);
  }

  const targetEl = document.getElementById("targetName");
  const reqEl = document.getElementById("requiredFieldsInput");
  const notesEl = document.getElementById("notesInput");
  if (targetEl) targetEl.value = state.targetName || "";
  if (reqEl) reqEl.value = state.requiredFieldsText || "";
  if (notesEl) notesEl.value = state.notes || "";
}

function readFormIntoState() {
  for (const key of Object.keys(DEFAULT_PROFILE)) {
    const input = document.getElementById(key);
    if (input) state.profile[key] = input.value.trim();
    const toggle = document.getElementById(`share_${key}`);
    if (toggle) state.sharing[key] = Boolean(toggle.checked);
  }

  const targetEl = document.getElementById("targetName");
  const reqEl = document.getElementById("requiredFieldsInput");
  const notesEl = document.getElementById("notesInput");
  if (targetEl) state.targetName = targetEl.value.trim();
  if (reqEl) state.requiredFieldsText = reqEl.value;
  if (notesEl) state.notes = notesEl.value.trim();
}

function renderHudAndPrivacy() {
  const keys = Object.keys(DEFAULT_PROFILE);
  const sharedCount = keys.filter((k) => Boolean(state.sharing[k])).length;
  const privateCount = keys.length - sharedCount;

  const pill = document.getElementById("vault-privacy-pill");
  if (pill) {
    pill.textContent = `${sharedCount} shared · ${privateCount} private`;
  }

  const hudShared = document.getElementById("hud-shared-count");
  if (hudShared) hudShared.textContent = `${sharedCount} / ${keys.length}`;

  const hudPackets = document.getElementById("hud-packets-count");
  if (hudPackets) hudPackets.textContent = String(state.packets.length);

  const { mapped, missing } = state.lastMapping || { mapped: [], missing: [] };
  const total = mapped.length + missing.length;
  const pct = total > 0 ? Math.round((mapped.length / total) * 100) : 0;

  const hudReadiness = document.getElementById("hud-readiness-pct");
  if (hudReadiness) hudReadiness.textContent = `${pct}%`;

  const bar = document.getElementById("readiness-bar");
  const text = document.getElementById("readiness-text");
  if (bar) bar.style.width = `${pct}%`;
  if (text) {
    text.textContent = total > 0
      ? `${mapped.length} / ${total} mapped (${pct}%)`
      : "0 / 0 mapped (0%)";
  }
}

function renderMapping() {
  const mappedList = document.getElementById("mapped-list");
  const missingList = document.getElementById("missing-list");
  const mappedCountEl = document.getElementById("mapped-count");
  const missingCountEl = document.getElementById("missing-count");
  if (!mappedList || !missingList) return;

  const { mapped, missing } = state.lastMapping || { mapped: [], missing: [] };
  if (mappedCountEl) mappedCountEl.textContent = String(mapped.length);
  if (missingCountEl) missingCountEl.textContent = String(missing.length);

  mappedList.innerHTML = "";
  if (!mapped.length) {
    const li = document.createElement("li");
    li.className = "muted";
    li.textContent = "No shared fields matched yet.";
    mappedList.appendChild(li);
  } else {
    for (const item of mapped) {
      const li = document.createElement("li");
      li.innerHTML = `<strong>${escapeHtml(item.requirement)}</strong> &larr; <code>${escapeHtml(item.fieldKey)}</code>: ${escapeHtml(item.value)}`;
      mappedList.appendChild(li);
    }
  }

  missingList.innerHTML = "";
  if (!missing.length) {
    const li = document.createElement("li");
    li.className = "muted";
    li.textContent = "No missing or blocked requirements.";
    missingList.appendChild(li);
  } else {
    for (const item of missing) {
      const li = document.createElement("li");
      li.innerHTML = `<strong>${escapeHtml(item.requirement)}</strong> <span class="muted">(${escapeHtml(item.reason)})</span>`;
      missingList.appendChild(li);
    }
  }
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function packetToMarkdown(packet) {
  const lines = [
    `# Application Packet: ${packet.targetName || "Untitled Packet"}`,
    "",
    `- **Created:** ${packet.createdAt}`,
    `- **Mapped Fields:** ${packet.mappedCount}`,
    `- **Gaps / Private:** ${packet.missingCount}`,
    packet.digest ? `- **Integrity Seal:** \`${packet.digest}\`` : "",
    "",
    "## Packet Details",
    "",
    packet.draftSummary
  ].filter((line, idx, arr) => !(line === "" && arr[idx - 1] === ""));
  return lines.join("\n");
}

function downloadPacketMarkdown(packet) {
  const md = packetToMarkdown(packet);
  const slug = String(packet.targetName || "packet")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "packet";
  const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${slug}.md`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function renderPackets() {
  const container = document.getElementById("packets-list");
  if (!container) return;

  renderHudAndPrivacy();
  container.innerHTML = "";

  if (!state.packets.length) {
    const p = document.createElement("p");
    p.className = "muted";
    p.textContent = "No packets saved yet.";
    container.appendChild(p);
    return;
  }

  for (const packet of state.packets) {
    const card = document.createElement("article");
    card.className = "packet-card";

    const title = document.createElement("h3");
    title.textContent = packet.targetName || "Untitled Packet";

    const meta = document.createElement("div");
    meta.className = "packet-meta";
    const digest = packet.digest ? ` · Seal: ${packet.digest}` : "";
    meta.textContent = `${packet.createdAt} · Mapped: ${packet.mappedCount} · Gaps: ${packet.missingCount}${digest}`;

    const summary = document.createElement("p");
    summary.className = "packet-summary";
    summary.textContent = packet.draftSummary;

    const actions = document.createElement("div");
    actions.className = "actions-bar";

    const copyBtn = document.createElement("button");
    copyBtn.type = "button";
    copyBtn.className = "btn btn-ghost btn-sm";
    copyBtn.textContent = "Copy";
    copyBtn.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(packet.draftSummary);
        copyBtn.textContent = "Copied!";
        setStatus(`Copied packet for "${packet.targetName}".`);
        window.setTimeout(() => {
          copyBtn.textContent = "Copy";
        }, 1500);
      } catch {
        setStatus("Clipboard copy blocked by browser.");
      }
    });

    const mdBtn = document.createElement("button");
    mdBtn.type = "button";
    mdBtn.className = "btn btn-ghost btn-sm";
    mdBtn.textContent = "Download .md";
    mdBtn.addEventListener("click", () => {
      downloadPacketMarkdown(packet);
      setStatus(`Downloaded Markdown for "${packet.targetName}".`);
    });

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "btn btn-secondary btn-sm";
    delBtn.textContent = "Remove";
    delBtn.addEventListener("click", () => {
      state.packets = state.packets.filter((p) => p.id !== packet.id);
      persistState();
      renderPackets();
      setStatus(`Removed packet for "${packet.targetName}".`);
    });

    actions.appendChild(copyBtn);
    actions.appendChild(mdBtn);
    actions.appendChild(delBtn);

    card.appendChild(title);
    card.appendChild(meta);
    card.appendChild(summary);
    card.appendChild(actions);
    container.appendChild(card);
  }
}

function renderAll() {
  writeFormFromState();
  renderHudAndPrivacy();
  renderMapping();
  renderPackets();
}

function setStatus(msg) {
  const el = document.getElementById("vault-status");
  if (el) el.textContent = msg;
}

function openPacketModal(targetName, requiredFieldsText, notes) {
  const modal = document.getElementById("packet-confirm-modal");
  const metaEl = document.getElementById("modal-summary-meta");
  const sharedList = document.getElementById("modal-shared-list");
  const gapsList = document.getElementById("modal-gaps-list");
  const gapInput = document.getElementById("modal-gap-answer");

  if (!modal || !sharedList || !gapsList) {
    return commitSavePacket(targetName, requiredFieldsText, notes);
  }

  const mapping = computeMapping(targetName, requiredFieldsText, notes);
  pendingModalPayload = {
    targetName: mapping.targetName,
    requiredFieldsText: state.requiredFieldsText,
    baseNotes: String(notes ?? state.notes ?? "").trim(),
    mapped: mapping.mapped
  };

  if (metaEl) {
    metaEl.innerHTML = `
      <span class="badge badge-neutral">Target: ${escapeHtml(mapping.targetName)}</span>
      <span class="count-pill">${mapping.mapped.length} Shared Mapped</span>
      <span class="count-pill count-warn">${mapping.missing.length} Missing / Private</span>
    `;
  }

  sharedList.innerHTML = "";
  if (!mapping.mapped.length) {
    sharedList.innerHTML = `<li class="muted">No shared fields mapped yet.</li>`;
  } else {
    for (const item of mapping.mapped) {
      const li = document.createElement("li");
      li.innerHTML = `<strong>${escapeHtml(item.fieldKey)}:</strong> ${escapeHtml(item.value)}`;
      sharedList.appendChild(li);
    }
  }

  gapsList.innerHTML = "";
  if (!mapping.missing.length) {
    gapsList.innerHTML = `<li class="muted">All listed requirements are satisfied by shared fields.</li>`;
  } else {
    for (const item of mapping.missing) {
      const li = document.createElement("li");
      li.innerHTML = `<strong>${escapeHtml(item.requirement)}</strong> — <span class="muted">${escapeHtml(item.reason)}</span>`;
      gapsList.appendChild(li);
    }
  }

  if (gapInput) {
    gapInput.value = pendingModalPayload.baseNotes;
  }

  modal.hidden = false;
  if (gapInput) gapInput.focus();
}

function closePacketModal() {
  const modal = document.getElementById("packet-confirm-modal");
  if (modal) modal.hidden = true;
  pendingModalPayload = null;
}

function commitSavePacket(targetName, requiredFieldsText, notes = "") {
  const mapping = computeMapping(
    targetName || state.targetName,
    requiredFieldsText ?? state.requiredFieldsText,
    notes ?? state.notes
  );

  const extraNote = String(notes ?? state.notes ?? "").trim();
  const draftSummary = formatDraftSummary(
    mapping.targetName,
    mapping.mapped,
    mapping.missing,
    extraNote
  );

  const createdAt = new Date().toISOString().replace("T", " ").slice(0, 19);
  const packet = {
    id: `pkt_${Date.now()}`,
    targetName: mapping.targetName,
    createdAt,
    mapped: mapping.mapped,
    missing: mapping.missing,
    notes: extraNote,
    mappedCount: mapping.mapped.length,
    missingCount: mapping.missing.length,
    digest: computeDigest(`${mapping.targetName}|${createdAt}|${draftSummary}`),
    draftSummary
  };

  state.packets = [packet, ...state.packets];
  persistState();
  renderPackets();
  setStatus(`Saved packet for "${packet.targetName}".`);
  return packet;
}

export const App = {
  page: {
    getVaultSnapshot() {
      sanitizeStateForPrivacy(state);
      const sharedProfile = {};
      const privateFields = [];
      for (const key of Object.keys(DEFAULT_PROFILE)) {
        if (state.sharing[key]) {
          sharedProfile[key] = state.profile[key] || "";
        } else {
          privateFields.push(key);
        }
      }
      const partnerLinkEl = document.getElementById("partner-funder-link");
      return {
        sharedProfile,
        privateFields,
        partnerFunderUrl: partnerLinkEl?.href || "http://localhost:8081/",
        targetName: state.targetName,
        requiredFieldsText: state.requiredFieldsText,
        lastMapping: state.lastMapping,
        packetCount: state.packets.length,
        packets: state.packets.map((pkt) => ({
          id: pkt.id,
          targetName: pkt.targetName,
          createdAt: pkt.createdAt,
          mappedCount: pkt.mappedCount,
          missingCount: pkt.missingCount,
          draftSummary: pkt.draftSummary
        }))
      };
    },

    // Agents can update field text, but CANNOT turn sharing on (user-only).
    updateVault(updates = {}) {
      for (const key of Object.keys(DEFAULT_PROFILE)) {
        if (Object.prototype.hasOwnProperty.call(updates, key) && updates[key] !== undefined) {
          state.profile[key] = String(updates[key]).trim();
        }
      }
      sanitizeStateForPrivacy(state);
      persistState();
      renderAll();
      setStatus("Vault updated (sharing toggles remain user-controlled).");
      return this.getVaultSnapshot();
    },

    mapForTarget(targetName, requiredFieldsText, notes = "") {
      return computeMapping(targetName, requiredFieldsText, notes);
    },

    // Requires explicit human confirmation before saving a packet.
    savePacket(targetName, requiredFieldsText, notes = "", options = {}) {
      if (!options.confirmedByUser) {
        openPacketModal(targetName, requiredFieldsText, notes);
        return { pendingConfirmation: true, message: "Opened review modal for user confirmation." };
      }
      return commitSavePacket(targetName, requiredFieldsText, notes);
    },

    // Requires explicit human confirmation before clearing packets.
    clearPackets(options = {}) {
      if (!options.confirmedByUser) {
        const ok = window.confirm("Clear all saved application packets?");
        if (!ok) {
          setStatus("Clear cancelled.");
          return { ok: false, cancelled: true };
        }
      }
      state.packets = [];
      persistState();
      renderPackets();
      setStatus("Cleared saved packets.");
      return { ok: true };
    },
    syncDomToState() {
      if (typeof document === "undefined") return;
      for (const key of Object.keys(DEFAULT_PROFILE)) {
        const input = document.getElementById(key);
        if (input) state.profile[key] = input.value.trim();
        const toggle = document.getElementById(`share_${key}`);
        if (toggle) state.sharing[key] = Boolean(toggle.checked);
      }
      sanitizeStateForPrivacy(state);
      persistState();
    }
  }
};

window.App = App;

document.addEventListener("DOMContentLoaded", () => {
  renderAll();

  for (const key of Object.keys(DEFAULT_PROFILE)) {
    const toggle = document.getElementById(`share_${key}`);
    if (toggle) {
      toggle.addEventListener("change", () => {
        state.sharing[key] = Boolean(toggle.checked);
        sanitizeStateForPrivacy(state);
        persistState();
        renderAll();
        setStatus(`Updated sharing for ${key}.`);
      });
    }

    const fieldInput = document.getElementById(key);
    if (fieldInput) {
      fieldInput.addEventListener("input", () => {
        state.profile[key] = fieldInput.value.trim();
      });
    }
  }

  const profileForm = document.getElementById("profile-form");
  if (profileForm) {
    profileForm.addEventListener("submit", (e) => {
      e.preventDefault();
      readFormIntoState();
      sanitizeStateForPrivacy(state);
      persistState();
      renderAll();
      setStatus("Vault saved locally.");
    });
  }

  const toggleDefaultsBtn = document.getElementById("toggle-share-all-btn");
  if (toggleDefaultsBtn) {
    toggleDefaultsBtn.addEventListener("click", () => {
      const anyShared = Object.keys(DEFAULT_PROFILE).some((k) => Boolean(state.sharing[k]));
      for (const key of Object.keys(DEFAULT_PROFILE)) {
        state.sharing[key] = anyShared ? false : DEFAULT_SHARING[key];
      }
      sanitizeStateForPrivacy(state);
      persistState();
      renderAll();
      setStatus(anyShared ? "All sharing toggles turned off." : "Restored recommended sharing defaults.");
    });
  }

  const sampleBtn = document.getElementById("load-sample-btn");
  if (sampleBtn) {
    sampleBtn.addEventListener("click", () => {
      state.profile = { ...SAMPLE_PROFILE };
      state.sharing = { ...DEFAULT_SHARING };
      sanitizeStateForPrivacy(state);
      persistState();
      computeMapping(SAMPLE_PRESET.targetName, SAMPLE_PRESET.requiredFieldsText, SAMPLE_PRESET.notes);
      setStatus("Custom default sample loaded.");
    });
  }

  const resetBtn = document.getElementById("reset-vault-btn");
  if (resetBtn) {
    resetBtn.addEventListener("click", () => {
      state = createDefaultState();
      persistState();
      renderAll();
      setStatus("Vault reset to defaults.");
    });
  }

  document.querySelectorAll("[data-preset]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const key = btn.getAttribute("data-preset");
      const preset = PRESETS[key];
      if (!preset) return;
      readFormIntoState();
      computeMapping(preset.targetName, preset.requiredFieldsText, preset.notes);
      setStatus(`Loaded preset: ${preset.targetName}`);
    });
  });

  const mapperForm = document.getElementById("mapper-form");
  if (mapperForm) {
    mapperForm.addEventListener("submit", (e) => {
      e.preventDefault();
      readFormIntoState();
      computeMapping(state.targetName, state.requiredFieldsText, state.notes);
      setStatus("Field mapping updated.");
    });
  }

  const savePacketBtn = document.getElementById("save-packet-btn");
  if (savePacketBtn) {
    savePacketBtn.addEventListener("click", () => {
      readFormIntoState();
      openPacketModal(state.targetName, state.requiredFieldsText, state.notes);
    });
  }

  const clearPacketsBtn = document.getElementById("clear-packets-btn");
  if (clearPacketsBtn) {
    clearPacketsBtn.addEventListener("click", () => {
      App.page.clearPackets({ confirmedByUser: false });
    });
  }

  const modalConfirmBtn = document.getElementById("modal-confirm-btn");
  if (modalConfirmBtn) {
    modalConfirmBtn.addEventListener("click", () => {
      if (!pendingModalPayload) return;
      const gapInput = document.getElementById("modal-gap-answer");
      const combinedNotes = gapInput ? gapInput.value.trim() : pendingModalPayload.baseNotes;
      commitSavePacket(
        pendingModalPayload.targetName,
        pendingModalPayload.requiredFieldsText,
        combinedNotes
      );
      closePacketModal();
    });
  }

  const modalCancelBtn = document.getElementById("modal-cancel-btn");
  if (modalCancelBtn) {
    modalCancelBtn.addEventListener("click", () => {
      closePacketModal();
      setStatus("Kept as draft (cancelled).");
    });
  }

  const modalCloseBtn = document.getElementById("modal-close-btn");
  if (modalCloseBtn) {
    modalCloseBtn.addEventListener("click", () => {
      closePacketModal();
      setStatus("Kept as draft (cancelled).");
    });
  }

  const modalEl = document.getElementById("packet-confirm-modal");
  if (modalEl) {
    modalEl.addEventListener("click", (e) => {
      if (e.target === modalEl) {
        closePacketModal();
        setStatus("Kept as draft (cancelled).");
      }
    });
  }

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && modalEl && !modalEl.hidden) {
      closePacketModal();
      setStatus("Kept as draft (cancelled).");
    }
  });
});