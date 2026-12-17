export const GRANT_SPEC = Object.freeze({
  funderName: "Baltic Civic Demo Fund",
  isDemo: true,
  grantId: "baltic-civic-micro-2027",
  grantName: "Open Civic Infrastructure Micro-Grant (Demo)",
  storageMode: "page-memory-only",
  requiredFields: [
    "project name",
    "problem and solution",
    "location",
    "budget",
    "repo link",
    "timeline",
    "impact metric",
  ],
});

const submissions = [];
let pendingDraft = null;

function normalizeFields(input = {}) {
  return {
    projectName: String(input.projectName ?? input.project_name ?? "").trim(),
    problemSolution: String(input.problemSolution ?? input.problem_solution ?? "").trim(),
    location: String(input.location ?? "").trim(),
    budget: String(input.budget ?? "").trim(),
    repoLink: String(input.repoLink ?? input.repo_link ?? "").trim(),
    timeline: String(input.timeline ?? "").trim(),
    impactMetric: String(input.impactMetric ?? input.impact_metric ?? "").trim(),
  };
}

function validateFields(fields) {
  const missing = [];
  if (!fields.projectName) missing.push("project name");
  if (!fields.problemSolution) missing.push("problem and solution");
  if (!fields.location) missing.push("location");
  if (!fields.budget) missing.push("budget");
  if (!fields.repoLink) missing.push("repo link");
  if (!fields.timeline) missing.push("timeline");
  if (!fields.impactMetric) missing.push("impact metric");
  return missing;
}

export const FunderApp = {
  page: {
    getGrantRequirements() {
      return {
        funderName: GRANT_SPEC.funderName,
        isDemo: GRANT_SPEC.isDemo,
        grantId: GRANT_SPEC.grantId,
        grantName: GRANT_SPEC.grantName,
        requiredFields: [...GRANT_SPEC.requiredFields],
        otherGrantsAvailable: false,
        storageMode: GRANT_SPEC.storageMode,
      };
    },
    checkApplication(rawFields = {}) {
      const fields = normalizeFields(rawFields);
      const missing = validateFields(fields);
      if (missing.length > 0) {
        return {
          ok: false,
          reason: `Missing required fields: ${missing.join(", ")}.`,
          missing,
        };
      }
      return { ok: true, fields };
    },
    submitApplication(rawFields = {}, options = {}) {
      if (options.confirmedByUser !== true) {
        return {
          ok: false,
          reason: "Submission requires explicit user confirmation.",
        };
      }
      const check = FunderApp.page.checkApplication(rawFields);
      if (!check.ok) {
        return check;
      }
      const record = {
        id: `DEMO-${submissions.length + 1}`,
        grantName: GRANT_SPEC.grantName,
        submittedAt: new Date().toISOString(),
        storageMode: GRANT_SPEC.storageMode,
        fields: check.fields,
      };
      submissions.push(record);
      renderSubmissions();
      return {
        ok: true,
        submissionId: record.id,
        grantName: record.grantName,
        storageMode: record.storageMode,
        projectName: record.fields.projectName,
      };
    },
    getSubmissions() {
      return submissions.map((s) => ({ ...s, fields: { ...s.fields } }));
    },
  },
};

function renderSubmissions() {
  const list = document.getElementById("submissions-list");
  if (!list) return;
  if (submissions.length === 0) {
    list.innerHTML = `<li class="muted">No demo submissions in this session yet.</li>`;
    return;
  }
  list.innerHTML = submissions
    .map(
      (s) =>
        `<li><strong>${s.id}</strong> — ${escapeHtml(s.fields.projectName)} (${escapeHtml(s.fields.location)}) · <em>${s.storageMode}</em></li>`
    )
    .join("");
}

function escapeHtml(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function setStatus(msg) {
  const el = document.getElementById("status-msg");
  if (el) el.textContent = msg;
}

if (typeof document !== "undefined") {
  const form = document.getElementById("app-form");
  const reviewPanel = document.getElementById("review-panel");
  const reviewSummary = document.getElementById("review-summary");
  const confirmBtn = document.getElementById("confirm-submit-btn");
  const editBtn = document.getElementById("edit-btn");

  form?.addEventListener("submit", (e) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(form).entries());
    const check = FunderApp.page.checkApplication(data);
    if (!check.ok) {
      setStatus(check.reason);
      return;
    }
    pendingDraft = check.fields;
    reviewSummary.innerHTML = Object.entries(pendingDraft)
      .map(([k, v]) => `<div><dt>${escapeHtml(k)}</dt><dd>${escapeHtml(v)}</dd></div>`)
      .join("");
    reviewPanel.classList.remove("hidden");
    setStatus("Review your application details before confirming.");
  });

  function invalidateReview() {
    if (!pendingDraft) return;
    pendingDraft = null;
    reviewPanel.classList.add("hidden");
    reviewSummary.textContent = "";
    setStatus("Editing application.");
  }

  form?.addEventListener("input", invalidateReview);
  editBtn?.addEventListener("click", invalidateReview);

  confirmBtn?.addEventListener("click", () => {
    if (!pendingDraft) return;
    const res = FunderApp.page.submitApplication(pendingDraft, { confirmedByUser: true });
    if (res.ok) {
      pendingDraft = null;
      reviewPanel.classList.add("hidden");
      form.reset();
      setStatus(`Demo submission recorded in page memory (${res.submissionId}).`);
    } else {
      setStatus(res.reason);
    }
  });
}