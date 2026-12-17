// With both servers running as in vault_agentified/README.md, use Node,
// Playwright and Chrome. No provider credentials are required.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
(async () => {
  const b = await chromium.launch({ channel: "chrome", chromiumSandbox: true });
  try {
    const c = await b.newContext();
    await c.route("**/*", (r) =>
      ["http://localhost:8081", "http://127.0.0.1:8080"].includes(
        new URL(r.request().url()).origin,
      )
        ? r.continue()
        : r.abort(),
    );
    const p = await c.newPage();
    p.setDefaultTimeout(4500);
    p.on("pageerror", console.error);
    p.on("console", (m) => {
      if (["error", "warning"].includes(m.type()))
        console.log(m.text().slice(0, 190));
    });
    for (const url of ["http://localhost:8081", "http://127.0.0.1:8080"]) {
      await p.goto(url);
      await p.setViewportSize({ width: 390, height: 844 });
      assert(
        await p.evaluate(
          () => innerWidth >= document.documentElement.scrollWidth,
        ),
      );
      await p.setViewportSize({ width: 1280, height: 800 });
      if (url.includes("8081")) {
        for (const key of [
          "projectName",
          "problemSolution",
          "location",
          "budget",
          "repoLink",
          "timeline",
          "impactMetric",
        ])
          await p.fill(
            "[name=" + key + "]",
            key === "repoLink" ? "https://example.org" : "Example",
          );
        await p.click("#review-btn");
        assert(await p.isVisible("#review-panel"));
        await p.fill("[name=budget]", "120");
        assert(!(await p.isVisible("#review-panel")));
        await p.click("#review-btn");
        await p.click("#confirm-submit-btn");
        assert.match(await p.innerText("#submissions-list"), /DEMO-1/);
      }
      await p.waitForFunction(
        () =>
          !document
            .querySelector("#assistant-status")
            .textContent.includes("Connecting"),
      );
      console.log(
        url,
        await p.innerText("#assistant-status"),
        await p.evaluate(() => [
          innerWidth,
          document.documentElement.scrollWidth,
        ]),
      );
    }
    await p.evaluate(async () => {
      const { AssistantMount } = await import("./site.js");
      window.decision = AssistantMount.engine.requestConsent({
        kind: "network",
        peerLabel: "Demo",
        peerOrigin: "localhost:8081",
        requestText: "Example ".repeat(30) + "end of request",
      });
    });
    assert.match(await p.innerText(".ns-consent-req"), /end of request/);
    assert.equal(await p.locator('[data-d="always"]').count(), 0);
    await p.click('[data-d="decline"]');
    assert.equal(await p.evaluate(() => decision), "decline");
    await p.click("#load-sample-btn");
    await p.click("#save-packet-btn");
    await p.click("#modal-cancel-btn");
    assert.equal(await p.locator(".packet-card").count(), 0);
    await p.click("#save-packet-btn");
    await p.fill("#modal-gap-answer", "private note");
    await p.click("#modal-confirm-btn");
    await p.reload();
    console.log(
      "after reload",
      await p.inputValue("#projectName"),
      await p.locator(".packet-card").count(),
    );
    assert.equal(await p.locator(".packet-card").count(), 1);
    assert.equal(
      await p.inputValue("#projectName"),
      "Profile Vault & Auto-Mapper",
    );
    assert.doesNotMatch(
      JSON.stringify(await p.evaluate(() => App.page.getVaultSnapshot())),
      /private note|hello@/,
    );
    await p.locator("label:has(#share_projectName)").click();
    assert.doesNotMatch(
      await p.innerText("#packets-list"),
      /Profile Vault & Auto-Mapper/,
    );
    await p.evaluate(async () => {
      const { ActionBridgeClient, setActionWindowPrompt } =
        await import("./runtime/action-transport.js");
      setActionWindowPrompt(null);
      const base = "http://localhost:8081/";
      const m = await (await fetch(base + "agent-manifest.json")).json();
      window.client = new ActionBridgeClient(
        new URL(m.actions.bridge, base).href,
        m.brand,
      );
      window.ready = client.connect(true);
    });
    const opened = p.waitForEvent("popup");
    await p.click("dialog button");
    const popup = await opened;
    await p.evaluate(() => window.ready);
    console.log(
      await p.evaluate(async () =>
        (await client.request("catalog")).map((x) => x.name),
      ),
    );
    for (const choice of ["Cancel", "Confirm actions"]) {
      await p.evaluate((choice) => {
        window.result = client
          .request("execute", {
            name: "submit_grant_application",
            requestId: choice,
            args: {
              projectName: "Example",
              problemSolution: "Clean air",
              location: "Demo",
              budget: "100",
              repoLink: "https://example.org",
              timeline: "May",
              impactMetric: "10 sensors",
            },
          })
          .catch((e) => e.message);
      }, choice);
      await popup.waitForLoadState();
      await popup.waitForSelector("dialog", { timeout: 3000 });
      if (await popup.locator("dialog").count()) {
        assert.match(await popup.innerText("dialog"), /10 sensors/);
        await popup.getByText(choice, { exact: true }).click();
      }
      const outcome = await p.evaluate(() => result);
      console.log(choice, outcome);
      if (choice === "Cancel") assert.match(outcome, /declined/);
      else assert.equal(outcome.submissionId, "DEMO-1");
    }
  } finally {
    await b.close();
  }
})();
