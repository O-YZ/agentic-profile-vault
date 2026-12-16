import { FunderApp } from "../script.js";

class BridgeActions {
  static registerActions(actions) {
    actions.register({
      name: "get_grant_requirements",
      description:
        "Read the Baltic Civic Demo Fund's single demo grant and its 7 required fields.",
      effect: "read",
      availability: "bridge",
      callerOrigins: ["http://127.0.0.1:8080"],
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: () => FunderApp.page.getGrantRequirements(),
    });

    actions.register({
      name: "submit_grant_application",
      description:
        "Submit a grant application to the Baltic Civic Demo Fund. Opens a confirmation window on the funder site; do not pass personal contact emails or phone numbers.",
      effect: "irreversible",
      availability: "bridge",
      confirmsInWindow: true,
      callerOrigins: ["http://127.0.0.1:8080"],
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: [
          "projectName",
          "problemSolution",
          "location",
          "budget",
          "repoLink",
          "timeline",
          "impactMetric",
        ],
        properties: {
          projectName: { type: "string", minLength: 1, maxLength: 200 },
          problemSolution: { type: "string", minLength: 1, maxLength: 2000 },
          location: { type: "string", minLength: 1, maxLength: 200 },
          budget: { type: "string", minLength: 1, maxLength: 300 },
          repoLink: { type: "string", minLength: 1, maxLength: 500 },
          timeline: { type: "string", minLength: 1, maxLength: 400 },
          impactMetric: { type: "string", minLength: 1, maxLength: 400 },
        },
      },
      execute: (args) => {
        const check = FunderApp.page.checkApplication(args);
        if (!check.ok) {
          return check;
        }
        return FunderApp.page.submitApplication(check.fields, { confirmedByUser: true });
      },
    });
  }
}

export const registerActions = BridgeActions.registerActions;