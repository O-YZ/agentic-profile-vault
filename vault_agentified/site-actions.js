import { App } from "./script.js";

class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.getVaultStateAction());
    actions.register(SiteActions.updateProfileVaultAction());
    actions.register(SiteActions.mapTargetRequirementsAction());
    actions.register(SiteActions.saveApplicationPacketAction());
    actions.register(SiteActions.clearApplicationPacketsAction());
  }

  static getVaultStateAction() {
    return {
      name: "get_vault_state",
      description:
        "Read the local Profile Vault state: shared profile fields, private (unshared) field names, current target/requirements, latest mapping result, and saved application packets. Call before answering about vault data or mapping status.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: () => {
        if (typeof document !== "undefined" && typeof App.page.syncDomToState === "function") {
          App.page.syncDomToState();
        }
        return App.page.getVaultSnapshot();
      },
    };
  }

  static updateProfileVaultAction() {
    return {
      name: "update_profile_vault",
      description:
        "Update profile field values in the local Profile Vault. Does not change user-controlled sharing toggles.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          projectName: { type: "string", maxLength: 200 },
          tagline: { type: "string", maxLength: 300 },
          problemSolution: { type: "string", maxLength: 2000 },
          location: { type: "string", maxLength: 200 },
          teamSummary: { type: "string", maxLength: 500 },
          budgetNeeded: { type: "string", maxLength: 300 },
          links: { type: "string", maxLength: 500 },
          timeline: { type: "string", maxLength: 500 },
          impactMetric: { type: "string", maxLength: 500 },
          contactEmail: { type: "string", maxLength: 200 },
        },
      },
      execute: (args = {}) => App.page.updateVault(args),
    };
  }

  static mapTargetRequirementsAction() {
    return {
      name: "map_target_requirements",
      description:
        "Map shared Profile Vault fields against target grant or service requirements and report matched vs. missing or private fields.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["requiredFieldsText"],
        properties: {
          targetName: { type: "string", maxLength: 200 },
          requiredFieldsText: { type: "string", maxLength: 2000 },
          notes: { type: "string", maxLength: 1000 },
        },
      },
      execute: (args) =>
        App.page.mapForTarget(
          args.targetName || "",
          args.requiredFieldsText,
          args.notes || ""
        ),
    };
  }

  static saveApplicationPacketAction() {
    return {
      name: "save_application_packet",
      description:
        "Save a reviewable application packet from the current mapping and shared vault data. Call only when the visitor asks. Requires visitor confirmation because it records a packet in local state.",
      effect: "irreversible",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["targetName", "requiredFieldsText"],
        properties: {
          targetName: { type: "string", maxLength: 200 },
          requiredFieldsText: { type: "string", maxLength: 2000 },
          notes: { type: "string", maxLength: 1000 },
        },
      },
      execute: (args) =>
        App.page.savePacket(
          args.targetName,
          args.requiredFieldsText,
          args.notes || ""
        ),
    };
  }

  static clearApplicationPacketsAction() {
    return {
      name: "clear_application_packets",
      description:
        "Clear all saved application packets from the local vault. Call only when the visitor asks. Requires visitor confirmation.",
      effect: "irreversible",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: () => App.page.clearPackets({ confirmedByUser: false }),
    };
  }
}

export const registerActions = SiteActions.registerActions;