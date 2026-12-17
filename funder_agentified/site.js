export class AssistantMount {
  static GREETING =
    "I can list the 7 required fields for the Baltic Civic Demo Fund's Open Civic Infrastructure Micro-Grant (Demo) and submit a confirmed application in page memory.";

  static setStatus(text) {
    const status = document.querySelector("#assistant-status");
    if (status) status.textContent = text;
  }

  static async start() {
    const mountSelector = document.querySelector("#agent-app")
      ? "#agent-app"
      : document.querySelector("#assistant")
      ? "#assistant"
      : null;
    if (!mountSelector) return null;

    const siteBase = new URL("./", import.meta.url).href;
    try {
      const { boot } = await import("./runtime/index.js");
      const booted = await boot(mountSelector, {
        originUrl: siteBase,
        sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", siteBase).href,
      });
      AssistantMount.engine = booted.engine;
      AssistantMount.defaultConsent = booted.engine.onConsent;
      booted.engine.onConsent = AssistantMount.consent;

      const needsKey = AssistantMount.needsKey(booted.engine);
      AssistantMount.setStatus(
        needsKey
          ? "Assistant needs your AI provider key. Add it in AI model settings below."
          : "Assistant connected to this page."
      );
      if (!needsKey) AssistantMount.greet();
      return booted.engine;
    } catch (error) {
      AssistantMount.setStatus(
        "The assistant could not load. You can still use the page directly."
      );
      console.warn("Assistant runtime unavailable on this page:", error?.message || error);
      return null;
    }
  }

  static needsKey(engine) {
    return (
      !engine?.mockLLM &&
      !engine?.publisherFundedLLM &&
      (!engine?.byokKey || engine.byokKey === "demo")
    );
  }

  static greet() {
    const first = document.querySelector("#ns-msgs .ns-msg.bot");
    if (first) first.textContent = AssistantMount.GREETING;
  }

  static async consent(info) {
    if (typeof AssistantMount.defaultConsent !== "function") return "decline";
    return AssistantMount.defaultConsent(info);
  }
}

if (typeof window !== "undefined") {
  await AssistantMount.start();
}