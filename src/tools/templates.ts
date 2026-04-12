import { z } from "zod";
import { walletapFetch } from "../client.js";

export const templatesTools = [
  {
    name: "list_templates",
    description:
      "List all pass templates with cursor-based pagination. " +
      "Use this to discover available templates before creating or managing passes. " +
      "Returns template names, types, IDs, and pagination info.",
    schema: z.object({
      limit: z
        .number()
        .optional()
        .describe("Max results to return (default: 15)"),
      startAfter: z
        .string()
        .optional()
        .describe("Cursor for next page — pass endCursor from previous response"),
    }),
    handler: async (params: { limit?: number; startAfter?: string }) => {
      return walletapFetch("/api/templates", {
        params: {
          limit: params.limit,
          startAfter: params.startAfter,
        },
      });
    },
  },
  {
    name: "create_template",
    description:
      "Create a new pass template (loyalty card, gift card, event ticket, coupon, or generic). " +
      "Use this to set up a new pass type before issuing passes to customers. " +
      "After creation, update the template to configure its visual design and fields.",
    schema: z.object({
      name: z.string().describe("Template display name"),
      type: z
        .enum(["loyalty", "giftCard", "eventTicket", "coupon", "generic"])
        .describe("Pass type"),
      enableNFC: z
        .boolean()
        .optional()
        .describe("Enable NFC tap functionality (default: false)"),
      enableBarcode: z
        .boolean()
        .optional()
        .describe("Enable barcode on pass (default: true)"),
      requireAuthentication: z
        .boolean()
        .optional()
        .describe("Require device authentication to view pass"),
      cardSharing: z
        .string()
        .optional()
        .describe("Card sharing setting"),
    }),
    handler: async (params: {
      name: string;
      type: string;
      enableNFC?: boolean;
      enableBarcode?: boolean;
      requireAuthentication?: boolean;
      cardSharing?: string;
    }) => {
      return walletapFetch("/api/template", {
        method: "POST",
        body: params,
      });
    },
  },
  {
    name: "update_template",
    description:
      "Update an existing template's configuration, design, or fields. " +
      "Use this to change visual appearance, update field mappings, or modify behavior. " +
      "Changes are pushed to all installed passes automatically.",
    schema: z.object({
      templateId: z.string().describe("Template ID to update"),
      data: z
        .record(z.string(), z.unknown())
        .describe(
          "Template fields to update (deep merged with existing data). " +
          "Can include visual config, field definitions, translations, etc."
        ),
    }),
    handler: async (params: {
      templateId: string;
      data: Record<string, unknown>;
    }) => {
      return walletapFetch(`/api/template/${params.templateId}`, {
        method: "PUT",
        body: params.data,
      });
    },
  },
  {
    name: "delete_template",
    description:
      "Permanently delete a template and deactivate its billing meters. " +
      "Use with caution — this cannot be undone. All passes under this template will become orphaned. " +
      "Consider listing passes first to ensure the template is empty.",
    schema: z.object({
      templateId: z.string().describe("Template ID to delete"),
    }),
    handler: async (params: { templateId: string }) => {
      return walletapFetch(`/api/template/${params.templateId}`, {
        method: "DELETE",
      });
    },
  },
  {
    name: "send_template_notification",
    description:
      "Send a push notification to ALL pass holders of a template via Apple, Google, and Huawei wallets. " +
      "Use this for announcements, promotions, or updates that apply to all customers. " +
      "For individual notifications, use notify_pass instead.",
    schema: z.object({
      templateId: z.string().describe("Template ID to send notification for"),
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
      templateId: string;
      title: string;
      content: string;
      validFrom?: string;
      validUntil?: string;
    }) => {
      const { templateId, ...body } = params;
      return walletapFetch(`/api/template/${templateId}/notification`, {
        method: "POST",
        body,
      });
    },
  },
  {
    name: "create_certificate",
    description:
      "Create or renew an Apple Wallet certificate for a template. " +
      "Use this after creating a template to enable Apple Wallet pass generation. " +
      "This is automatically handled during template creation but may need manual triggering for renewals.",
    schema: z.object({
      templateId: z.string().describe("Template ID to create certificate for"),
    }),
    handler: async (params: { templateId: string }) => {
      return walletapFetch(`/api/template/${params.templateId}/certificate`, {
        method: "POST",
      });
    },
  },
] as const;
