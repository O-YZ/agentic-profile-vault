import { App } from "./script.js";

export class AssistantMount {
  static GREETING = "I can check your local Profile Vault, update profile fields or sharing toggles, map shared fields to target requirements, and save reviewable application packets.";

  static DIALOGS = {
    "save_application_packet": {
      title: "Save this application packet?",
      sentence: "This saves a reviewable draft packet to your local browser storage using your currently shared vault fields.",
      confirm: "Save draft packet",
      decline: "Keep as draft",
    },
  };

  static setStatus(text) {
    const status = document.querySelector("#assistant-status");
    if (status) {
      status.textContent = text;
    }
  }

  static async start() {
    const mountSelector = document.querySelector("#agent-app")
      ? "#agent-app"
      : (document.querySelector("#assistant") ? "#assistant" : null);
    if (!mountSelector) {
      return null;
    }

    const siteBase = new URL("./", import.meta.url).href;
    try {
      const { boot } = await import("./runtime/index.js");
      const booted = await boot(mountSelector, {
        originUrl: siteBase,
        sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", siteBase).href,
      });
      AssistantMount.engine = booted.engine;
      AssistantMount.defaultReview = booted.engine.onActionConfirm;
      booted.engine.onActionConfirm = AssistantMount.review;
      AssistantMount.defaultConsent = booted.engine.onConsent;
      booted.engine.onConsent = AssistantMount.consent;

      const needsKey = AssistantMount.needsKey(booted.engine);
      AssistantMount.setStatus(
        needsKey
          ? "Assistant needs your AI provider key. Add it in AI model settings below."
          : "Assistant connected to this page."
      );
      if (!needsKey) {
        AssistantMount.greet();
      }
      return booted.engine;
    } catch (error) {
      AssistantMount.setStatus("The assistant could not load. You can still use the page directly.");
      console.warn("Assistant runtime unavailable on this page:", error?.message || error);
      return null;
    }
  }

  static needsKey(engine) {
    return !engine?.mockLLM
      && !engine?.publisherFundedLLM
      && (!engine?.byokKey || engine.byokKey === "demo");
  }

  static greet() {
    const first = document.querySelector("#ns-msgs .ns-msg.bot");
    if (first) {
      first.textContent = AssistantMount.GREETING;
    }
  }

  static async review(items) {
    let confirmed = false;
    const pageOrigin = new URL(document.URL).origin;
    if (items.length > 1) {
      for (const item of items) {
        if (item.origin === pageOrigin && Object.hasOwn(AssistantMount.DIALOGS, item.action)) {
          throw new Error(`Nothing ran. "${AssistantMount.DIALOGS[item.action].confirm}" needs its own confirmation, so ask the assistant to do that on its own.`);
        }
      }
    }
    const own = items.length === 1 && items[0].origin === pageOrigin;
    if (own && Object.hasOwn(AssistantMount.DIALOGS, items[0].action)) {
      const content = AssistantMount.dialogContent(items[0]);
      if (content.refusal) {
        throw new Error(content.refusal);
      }
      confirmed = await new Promise(AssistantMount.openDialog.bind(null, content));
    } else if (typeof AssistantMount.defaultReview === "function") {
      confirmed = await AssistantMount.defaultReview(items);
    } else {
      confirmed = true;
    }
    AssistantMount.keepFocusInChat();
    return confirmed;
  }

  static async consent(info) {
    if (typeof AssistantMount.defaultConsent !== "function") {
      return "decline";
    }
    const answer = AssistantMount.defaultConsent(info);
    AssistantMount.focusConsentCard(info.requestText);
    const decision = await answer;
    AssistantMount.keepFocusInChat();
    return decision === "allow" ? "allow" : "decline";
  }

  static focusConsentCard(requestText) {
    const cards = document.querySelectorAll("#ns-msgs .ns-consent");
    const card = cards[cards.length - 1];
    const title = card ? card.querySelector(".ns-consent-title") : null;
    if (!title) {
      return;
    }
    // Each grant request needs a fresh decision on the full text.
    card.querySelector('[data-d="always"]')?.remove();
    const request = card.querySelector(".ns-consent-req");
    if (request && requestText) {
      request.textContent = requestText;
      request.style.whiteSpace = "pre-wrap";
      request.style.overflowWrap = "anywhere";
    }
    card.setAttribute("role", "group");
    card.setAttribute("aria-label", title.textContent);
    const active = document.activeElement;
    if (active && active !== document.body && !active.closest("#assistant, #agent-app")) {
      return;
    }
    title.tabIndex = -1;
    title.focus();
  }

  static dialogContent(item) {
    let details = {};
    try {
      details = AssistantMount.reviewDetails(item.action, item.arguments) || {};
    } catch (error) {
      console.error("Could not add details to the confirmation dialog", error);
    }
    return {
      ...AssistantMount.DIALOGS[item.action],
      details,
      refusal: details.refusal,
      exact: `${item.action} on ${item.origin} (${item.effect})\n${JSON.stringify(item.arguments, null, 2)}`,
    };
  }

  static reviewDetails(action, args = {}) {
    if (action !== "save_application_packet") {
      return {};
    }
    const snap = App?.page?.getVaultSnapshot?.() || {};
    const sharedKeys = Object.keys(snap.sharedProfile || {});
    const privateKeys = snap.privateFields || [];
    return {
      "Target": args.targetName || snap.targetName || "Target Service",
      "Shared fields included": sharedKeys.length ? `${sharedKeys.length} (${sharedKeys.join(", ")})` : "0",
      "Private fields excluded": privateKeys.length ? `${privateKeys.length} (${privateKeys.join(", ")})` : "0",
    };
  }

  static openDialog(content, resolve) {
    const dialog = document.createElement("dialog");
    dialog.className = "assistant-review";
    dialog.setAttribute("aria-labelledby", "assistant-review-title");
    dialog.style.cssText = [
      "width: min(560px, calc(100vw - 32px))",
      "max-height: 88vh",
      "padding: 22px",
      "border: 1px solid var(--border, #dfd9cf)",
      "border-radius: 16px",
      "background: var(--surface, #ffffff)",
      "color: var(--text, #161922)",
      "box-shadow: 0 24px 60px rgba(15, 23, 42, 0.24)",
      "font-family: inherit",
    ].join("; ");

    const eyebrow = document.createElement("p");
    eyebrow.className = "eyebrow";
    eyebrow.style.cssText = "color: var(--warm, #c9643b); margin-bottom: 4px;";
    eyebrow.textContent = "Action Confirmation · Local Vault";

    const heading = document.createElement("h2");
    heading.id = "assistant-review-title";
    heading.textContent = content.title;
    heading.tabIndex = -1;
    heading.autofocus = true;
    heading.style.cssText = "margin: 0 0 6px; font-size: 1.2rem; color: var(--primary, #1e3a5f);";

    const sentence = document.createElement("p");
    sentence.className = "muted";
    sentence.style.cssText = "margin-bottom: 14px;";
    sentence.textContent = content.sentence;

    dialog.append(eyebrow, heading, sentence);

    const entries = Object.entries(content.details || {});
    if (entries.length) {
      const list = document.createElement("dl");
      list.style.cssText = [
        "margin: 0 0 14px",
        "padding: 12px 14px",
        "border-radius: 12px",
        "background: var(--surface-alt, #faf8f5)",
        "border: 1px solid var(--border, #dfd9cf)",
        "display: grid",
        "gap: 8px",
      ].join("; ");

      for (const [label, value] of entries) {
        const row = document.createElement("div");
        row.style.cssText = "display: flex; flex-direction: column; gap: 2px;";
        const term = document.createElement("dt");
        term.style.cssText = "font-size: 0.78rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; color: var(--muted, #576072);";
        term.textContent = label;
        const description = document.createElement("dd");
        description.style.cssText = "margin: 0; font-size: 0.9rem; font-weight: 600; color: var(--text, #161922);";
        description.textContent = String(value);
        row.append(term, description);
        list.append(row);
      }
      dialog.append(list);
    }

    const exact = document.createElement("details");
    exact.style.cssText = "margin-bottom: 16px; font-size: 0.85rem;";
    if (!entries.length) {
      exact.open = true;
    }
    const exactLabel = document.createElement("summary");
    exactLabel.style.cssText = "cursor: pointer; font-weight: 600; color: var(--muted, #576072);";
    exactLabel.textContent = "Technical details";
    const exactText = document.createElement("pre");
    exactText.style.cssText = [
      "margin: 8px 0 0",
      "padding: 10px",
      "border-radius: 8px",
      "background: var(--surface-alt, #faf8f5)",
      "border: 1px solid var(--border, #dfd9cf)",
      "overflow-x: auto",
      "font-size: 0.78rem",
    ].join("; ");
    exactText.textContent = content.exact;
    exact.append(exactLabel, exactText);

    const actions = document.createElement("div");
    actions.style.cssText = [
      "display: flex",
      "justify-content: flex-end",
      "gap: 10px",
      "flex-wrap: wrap",
      "padding-top: 12px",
      "border-top: 1px solid var(--bg-accent, #eae6df)",
    ].join("; ");

    const declineButton = document.createElement("button");
    declineButton.type = "button";
    declineButton.className = "btn btn-secondary assistant-decline";
    declineButton.textContent = content.decline;
    declineButton.addEventListener("click", dialog.close.bind(dialog, "decline"));

    const confirmButton = document.createElement("button");
    confirmButton.type = "button";
    confirmButton.className = "btn btn-primary";
    confirmButton.textContent = content.confirm;
    confirmButton.addEventListener("click", dialog.close.bind(dialog, "confirm"));

    actions.append(declineButton, confirmButton);
    dialog.addEventListener("close", AssistantMount.finishDialog.bind(null, dialog, resolve));
    dialog.append(exact, actions);
    document.body.append(dialog);
    dialog.showModal();
  }

  static finishDialog(dialog, resolve) {
    dialog.remove();
    resolve(dialog.returnValue === "confirm");
  }

  static keepFocusInChat() {
    if (document.activeElement === document.body || document.activeElement === null) {
      document.querySelector("#ns-input")?.focus();
    }
  }
}

if (typeof window !== "undefined") {
  await AssistantMount.start();
}