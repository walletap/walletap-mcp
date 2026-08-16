import { z } from "zod";
import { walletapFetch } from "../client.js";

// What a pass field bag can hold. The API renders these as text on the card and
// accepts string|number only — advertising them as `unknown` (as this schema
// once did) let a model send booleans, nulls and nested objects that the API
// then refused with a bare "Invalid input". Declaring the real type makes the
// client reject it locally, with a message naming the offending key.
const passFieldValue = z.union([z.string(), z.number()]);

export const passesTools = [
  {
    name: "list_passes",
    annotations: { title: "List Passes", readOnlyHint: true },
    description:
      "List all passes for a given template with pagination and optional status filtering. " +
      "Use this to browse passes, check counts, or find passes by their installation status. " +
      "Returns pass objects with IDs, emails, phones, and device counts.",
    schema: z.object({
      templateId: z.string().describe("Template ID to list passes for"),
      limit: z
        .number()
        .optional()
        .describe("Max results to return (default: 15)"),
      startAfter: z
        .string()
        .optional()
        .describe("Cursor for next page — use value from previous response"),
      endBefore: z
        .string()
        .optional()
        .describe("Cursor for previous page"),
      status: z
        .enum(["all", "installed", "not_installed"])
        .optional()
        .describe("Filter by installation status (default: all)"),
    }),
    handler: async (params: {
      templateId: string;
      limit?: number;
      startAfter?: string;
      endBefore?: string;
      status?: string;
    }) => {
      return walletapFetch("/api/passes", {
        params: {
          templateId: params.templateId,
          limit: params.limit,
          startAfter: params.startAfter,
          endBefore: params.endBefore,
          status: params.status,
        },
      });
    },
  },
  {
    name: "search_passes",
    annotations: { title: "Search Passes", readOnlyHint: true },
    description:
      "Search passes within a template by email or phone number. " +
      "Use this when you need to find a specific customer's pass. " +
      "Returns matching passes ordered by creation date.",
    schema: z.object({
      templateId: z.string().describe("Template ID to search within"),
      searchQuery: z
        .string()
        .describe("Email address or phone number to search for"),
    }),
    handler: async (params: { templateId: string; searchQuery: string }) => {
      return walletapFetch("/api/passes/search", {
        params: {
          templateId: params.templateId,
          searchQuery: params.searchQuery,
        },
      });
    },
  },
  {
    name: "export_passes",
    annotations: { title: "Export Passes", readOnlyHint: true },
    description:
      "Export all passes for a template as CSV data. " +
      "Use this to get a full data dump of passes for reporting or migration. " +
      "Returns CSV with columns: Pass ID, External ID, Email, Phone, Name, Member ID, Status, Installation Status, Device Count, Created, Updated.",
    schema: z.object({
      templateId: z.string().describe("Template ID to export passes for"),
      status: z
        .enum(["all", "installed", "not_installed"])
        .optional()
        .describe("Filter by installation status (default: all)"),
    }),
    handler: async (params: { templateId: string; status?: string }) => {
      return walletapFetch("/api/passes/export", {
        params: {
          templateId: params.templateId,
          status: params.status,
        },
      });
    },
  },
  {
    name: "get_pass",
    annotations: { title: "Get Pass", readOnlyHint: true },
    description:
      "Get a single pass by ID or by externalId + templateId. " +
      "Returns the pass with wallet download URLs (Apple, Google, Huawei) and installation badge URLs. " +
      "Use includeTemplate to also get the full template configuration.",
    schema: z.object({
      id: z
        .string()
        .optional()
        .describe("Pass ID (use this OR externalId + templateId)"),
      externalId: z
        .string()
        .optional()
        .describe("External ID (must be combined with templateId)"),
      templateId: z
        .string()
        .optional()
        .describe("Template ID (required when using externalId)"),
      includeTemplate: z
        .boolean()
        .optional()
        .describe("Include full template data in response"),
      locale: z
        .string()
        .optional()
        .describe("Locale for pass text (e.g. 'en', 'hr', 'de')"),
    }),
    handler: async (params: {
      id?: string;
      externalId?: string;
      templateId?: string;
      includeTemplate?: boolean;
      locale?: string;
    }) => {
      return walletapFetch("/api/pass", {
        params: {
          id: params.id,
          externalId: params.externalId,
          templateId: params.templateId,
          includeTemplate: params.includeTemplate,
          locale: params.locale,
        },
      });
    },
  },
  {
    name: "create_pass",
    annotations: { title: "Create Pass", destructiveHint: true },
    description:
      "Create one or more wallet passes for a template. " +
      "Use this to issue new loyalty cards, event tickets, coupons, or membership passes to customers. " +
      "Can optionally send the pass link via email or SMS.",
    schema: z.object({
      passes: z
        .array(
          z.object({
            templateId: z.string().describe("Template to create pass for"),
            id: z
              .string()
              .optional()
              .describe("Custom pass ID (auto-generated if omitted)"),
            externalId: z
              .string()
              .optional()
              .describe("Your system's ID for this customer/pass"),
            email: z.string().optional().describe("Customer email"),
            phone: z.string().optional().describe("Customer phone number"),
            templateFields: z
              .record(z.string(), passFieldValue)
              .optional()
              .describe(
                "Template field values (e.g. memberName, points, validUntil). " +
                  "Values must be strings or numbers — they render as text on the " +
                  "card. Dates accept 'YYYY-MM-DD' or a full ISO 8601 timestamp."
              ),
            customFields: z
              .record(z.string(), passFieldValue)
              .optional()
              .describe("Custom metadata fields (string or number values)"),
            memberId: z
              .string()
              .optional()
              .describe("Membership ID for membership passes"),
            membershipPlanId: z
              .string()
              .optional()
              .describe("Membership plan ID"),
            locationId: z
              .string()
              .optional()
              .describe("Location ID to associate with"),
            redemptionValue: z
              .string()
              .optional()
              .describe("NFC redemption value for reader validation"),
            balanceIsAdditive: z
              .boolean()
              .optional()
              .describe("If true, balance adds to existing value"),
            collectedStamps: z
              .number()
              .optional()
              .describe(
                "Initial stamp count for stamp cards (0–stampCount). " +
                  "MUST be a top-level field on each pass object — do NOT put it inside " +
                  "templateFields and do NOT use templateFields.balance. The server reads " +
                  "this to pick the pre-generated stamp banner. Omit for a fresh pass at 0."
              ),
          })
        )
        .min(1)
        .max(10)
        .describe(
          "Array of passes to create — 1 to 10 per call. Split a larger " +
            "batch across several calls."
        ),
      sendToEmail: z
        .boolean()
        .optional()
        .describe("Send pass link via email to customer"),
      sendToPhone: z
        .boolean()
        .optional()
        .describe("Send pass link via SMS to customer"),
      locale: z
        .string()
        .optional()
        .describe("Locale for pass text and communications"),
    }),
    handler: async (params: {
      passes: Array<Record<string, unknown>>;
      sendToEmail?: boolean;
      sendToPhone?: boolean;
      locale?: string;
    }) => {
      return walletapFetch("/api/pass", {
        method: "POST",
        body: params,
      });
    },
  },
  {
    name: "update_pass",
    annotations: { title: "Update Pass", destructiveHint: true },
    description:
      "Update an existing pass's fields, stamps, or balance. " +
      "Use this to modify customer data, add/remove loyalty stamps, adjust balance, or invalidate a pass. " +
      "Identify the pass by ID or by externalId + templateId.",
    schema: z.object({
      id: z
        .string()
        .optional()
        .describe("Pass ID (use this OR externalId + templateId)"),
      externalId: z
        .string()
        .optional()
        .describe("External ID (must be combined with templateId)"),
      templateId: z
        .string()
        .optional()
        .describe("Template ID (required when using externalId)"),
      templateFields: z
        .record(z.string(), passFieldValue)
        .optional()
        .describe(
          "Template field values to update. Values must be strings or numbers. " +
            "Dates accept 'YYYY-MM-DD' or a full ISO 8601 timestamp."
        ),
      customFields: z
        .record(z.string(), passFieldValue)
        .optional()
        .describe("Custom metadata to update (string or number values)"),
      isValid: z
        .boolean()
        .optional()
        .describe("Set pass validity (false = voided/greyed out)"),
      redemptionValue: z
        .string()
        .optional()
        .describe("Update NFC redemption value"),
      stampOperation: z
        .object({
          operation: z
            .enum(["add", "set", "remove", "removeAll"])
            .describe("Stamp operation type"),
          count: z.number().optional().describe("Number of stamps to add/remove/set"),
          isTotal: z
            .boolean()
            .optional()
            .describe("If true, count is absolute total across all cards"),
          userId: z
            .string()
            .min(1)
            .optional()
            .describe(
              "Leave this unset. It is an internal partition key for the " +
                "stamp collection, not an identity — the server derives the " +
                "correct value from the pass. Only send it when mirroring a " +
                "value a first-party client already used for this pass."
            ),
        })
        .optional()
        .describe("Stamp collection operation (for stamp cards)"),
      balanceOperation: z
        .object({
          operation: z
            .enum(["add", "subtract", "set"])
            .describe("Balance operation type"),
          amount: z.number().describe("Amount to add/subtract/set"),
          isTotal: z
            .boolean()
            .optional()
            .describe("If true, amount is absolute total"),
        })
        .optional()
        .describe("Balance operation (for gift cards / prepaid)"),
    }),
    handler: async (params: Record<string, unknown>) => {
      return walletapFetch("/api/pass", {
        method: "PATCH",
        body: params,
      });
    },
  },
  {
    name: "notify_pass",
    annotations: { title: "Notify Pass Holder", destructiveHint: true },
    description:
      "Send a push notification to a single pass holder via Google Wallet. " +
      "Use this for targeted messages to individual customers (e.g. balance update, reward earned). " +
      "For bulk notifications to all pass holders, use send_template_notification instead.",
    schema: z.object({
      passId: z.string().describe("ID of the pass to send notification to"),
      title: z.string().describe("Notification title"),
      content: z
        .string()
        .describe(
          "Notification body text. URLs in content become clickable links."
        ),
      validFrom: z
        .string()
        .optional()
        .describe("ISO 8601 timestamp when notification becomes visible (default: now)"),
      validUntil: z
        .string()
        .optional()
        .describe("ISO 8601 timestamp when notification expires (default: now + 24h)"),
    }),
    handler: async (params: {
      passId: string;
      title: string;
      content: string;
      validFrom?: string;
      validUntil?: string;
    }) => {
      const { passId, ...body } = params;
      return walletapFetch(`/api/pass/${passId}/notify`, {
        method: "POST",
        body,
      });
    },
  },
] as const;
