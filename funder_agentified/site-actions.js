import { FunderApp } from "./script.js";

class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.getGrantRequirementsAction());
    actions.register(SiteActions.submitGrantApplicationAction());
  }

  static getGrantRequirementsAction() {
    return {
      name: "get_grant_requirements",
      description:
        "Read the single demo grant on the Baltic Civic Demo Fund and its exact 7 required fields. Call before answering about grant requirements.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: () => FunderApp.page.getGrantRequirements(),
    };
  }

  static submitGrantApplicationAction() {
    return {
      name: "submit_grant_application",
      description:
        "Submit an application to the Baltic Civic Demo Fund in page memory. Call only when the visitor asks and all 7 required fields are provided. Requires visitor confirmation.",
      effect: "irreversible",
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
      execute: (args) => FunderApp.page.submitApplication(args, { confirmedByUser: true }),
    };
  }
}

export const registerActions = SiteActions.registerActions;