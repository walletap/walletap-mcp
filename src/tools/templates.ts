import { z } from "zod";
import { walletapFetch } from "../client.js";

// All template CRUD lives at /api/templates (plural). The /api/template/{id}
// subroutes (certificate, notification) are sub-resources and still hit the
// singular path.

const PASS_TYPES = ["loyalty", "giftCard", "eventTicket", "offer", "generic"] as const;

const passOverrideSchema = z
  .record(z.string(), z.unknown())
  .describe(
    "Pass design overrides. Most useful keys: backgroundColor, textColor, " +
      "labelColor, logo, hero, icon, strip, rows, linkRows, header, barcode, " +
      "nfc. Inside rows / linkRows / header you can send field shorthand like " +
      `{ id: "memberName", label: "Member" } — the server fills fieldValue, name ` +
      "and (for known ids like balance) googleId. Image fields accept either " +
      `{ preview: "https://…" } or { fileId: "file_…" } from POST /files. ` +
      "STAMP CARDS (loyalty): set `useStampCollection: true`, " +
      "`stampCount: <n>`, `stamp: { fileId }` (icon — `purpose: 'template_stamp'`), " +
      "AND `hero: { fileId }` (REQUIRED — the wide banner that stamps are " +
      "composited onto as a dimmed background, `purpose: 'template_hero'`). " +
      "Without `hero` the server skips banner generation and the pass shows " +
      "no stamps. Both images must be supplied for stamps to render. " +
      "VALUES: every `fieldValue: 'custom'` block — in `header`, `rows` and " +
      "`linkRows` alike — is filled at issue time from `templateFields[id]` on " +
      "create_pass. Do not put display values in the template itself. " +
      "APPLE STRIP: Apple's banner is generated from the hero you supply here; " +
      "if you supply none, the pass falls back to a stock per-type image that " +
      "will not match the business. Supply a `hero` fileId for any customer-" +
      "facing template. " +
      "ICON: ALWAYS supply one, sourced from the business's own website — omit " +
      "it and the pass ships the WALLETAP logo, which is the most visible way " +
      "for a customer's card to look unfinished. Their icon is declared in " +
      "their HTML; prefer `<link rel=\"apple-touch-icon\">`, then the largest " +
      "`<link rel=\"icon\" sizes=…>`, then `msapplication-TileImage`, and take " +
      "the biggest square available (a 32px favicon upscaled to 87px is mush). " +
      "Then CHECK IT AGAINST THE CARD: favicons are drawn for browser tabs and " +
      "are usually a dark mark on transparency, which vanishes on a dark pass. " +
      "When that happens, keep their glyph but set it on a filled disc in their " +
      "brand colour with the mark knocked out in white — legible at 29px, and " +
      "safe under Google's circular mask. " +
      "WEB LINK: `webApp` is the business's site (a full https URL is fine) and " +
      "`webAppLabel` is what Google Wallet calls that row. Without a label the " +
      "row is named after the pass title, which tells the holder nothing about " +
      "where it goes — write e.g. 'ACME website'. Omit `webApp` rather than " +
      "guessing a URL; a row that leads nowhere is worse than no row."
  );

export const templatesTools = [
  {
    name: "list_templates",
    annotations: { title: "List Templates", readOnlyHint: true },
    description:
      "List pass templates owned by this account, cursor-paginated. " +
      "Returns { object: 'list', data, has_more, next_cursor, total_count }.",
    schema: z.object({
      limit: z
        .number()
        .optional()
        .describe("Max results to return (default 15, max 100)."),
      startingAfter: z
        .string()
        .optional()
        .describe("Cursor — pass `next_cursor` from the previous response."),
    }),
    handler: async (params: { limit?: number; startingAfter?: string }) => {
      return walletapFetch("/api/templates", {
        params: {
          limit: params.limit,
          starting_after: params.startingAfter,
        },
      });
    },
  },
  {
    name: "get_template",
    annotations: { title: "Get Template", readOnlyHint: true },
    description:
      "Fetch a single template by id. Use this to inspect existing field ids " +
      "(rows, linkRows, header) before issuing passes — the same ids are used as " +
      "keys in customFields / templateFields at issuance time.",
    schema: z.object({
      templateId: z.string().describe("Template id."),
    }),
    handler: async (params: { templateId: string }) => {
      return walletapFetch(`/api/templates/${params.templateId}`);
    },
  },
  {
    name: "create_template",
    annotations: { title: "Create Template", destructiveHint: true },
    description:
      "Create a new pass template. Only `name` and `type` are required. " +
      "Use `pass` to override colors, fields, barcode, NFC, and image references. " +
      "The response returns `status: 'active'` immediately, but the Apple " +
      "certificate, Google Wallet class and Stripe meters provision in the " +
      "BACKGROUND and are written back a few seconds later — so " +
      "`passTypeId` / `appleCertificates` are usually still null in the create " +
      "response. Re-read the template with get_template before concluding that " +
      "certificate provisioning failed. NFC: set `pass.nfc: true` (and " +
      "`enableNFC: true`) BEFORE creating; the certificate is issued with the " +
      "NFC entitlement based on that flag at provision time.",
    schema: z.object({
      name: z.string().describe("Template display name."),
      type: z
        .enum(PASS_TYPES)
        .describe("Pass type: loyalty, giftCard, eventTicket, offer, generic."),
      enableNFC: z.boolean().optional().describe("Enable NFC tap (default false)."),
      enableBarcode: z.boolean().optional().describe("Enable barcode (default true)."),
      requireAuthentication: z
        .boolean()
        .optional()
        .describe("Require device authentication to view the pass."),
      cardSharing: z
        .enum(["MULTIPLE_HOLDERS", "ONE_USER_ALL_DEVICES", "ONE_USER_ONE_DEVICE"])
        .optional()
        .describe("Card sharing policy (Google Wallet)."),
      pass: passOverrideSchema.optional(),
      passPage: z
        .record(z.string(), z.unknown())
        .optional()
        .describe("Optional pass landing-page design overrides."),
      enrollForm: z
        .record(z.string(), z.unknown())
        .optional()
        .describe(
          "Optional enroll form. Shape: { title, buttonLabel, fields: [{ id, label, " +
            "type, required, fieldValue? }] }. Form values route to issued passes by " +
            "the same id/fieldValue rule as pass fields."
        ),
      locations: z
        .array(z.record(z.string(), z.unknown()))
        .optional()
        .describe(
          "Optional geofences that surface the pass on the lock screen near a " +
            "site. Each entry: { name?, address?, latitude, longitude, " +
            "relevantText? }. `latitude`/`longitude` (or `lat`/`lng`) are " +
            "REQUIRED per entry — entries without a usable coordinate pair are " +
            "dropped, since a geofence that cannot resolve never fires. " +
            "`relevantText` is the lock-screen line, e.g. 'Hold your phone to " +
            "the reader'."
        ),
      beacons: z
        .array(
          z.object({
            proximityUUID: z.string(),
            major: z.number().int().min(0).max(65535),
            minor: z.number().int().min(0).max(65535),
          })
        )
        .optional()
        .describe("Optional iBeacon configs."),
    }),
    handler: async (params: Record<string, unknown>) => {
      return walletapFetch("/api/templates", {
        method: "POST",
        body: params,
      });
    },
  },
  {
    name: "update_template",
    annotations: { title: "Update Template", destructiveHint: true },
    description:
      "Partial update of an existing template (RFC 7396 merge-patch semantics). " +
      "Send only the fields you want to change. Updating `pass` deep-merges with the " +
      "existing pass JSON, so you can change a single color or add a field without " +
      "round-tripping the whole pass. " +
      "`locations` is the exception: it REPLACES the stored array wholesale " +
      "(send the full set; `[]` clears them), because merging geofences by " +
      "index would strand stale ones. " +
      "ALREADY-ISSUED PASSES: a stored .pkpass is not rebuilt on every read, so " +
      "design and artwork changes reliably show up only on passes issued AFTER " +
      "the update. Verify a change by issuing a fresh pass rather than " +
      "re-downloading an existing one.",
    schema: z.object({
      templateId: z.string().describe("Template id."),
      name: z.string().optional(),
      enableNFC: z.boolean().optional(),
      enableBarcode: z.boolean().optional(),
      requireAuthentication: z.boolean().optional(),
      cardSharing: z
        .enum(["MULTIPLE_HOLDERS", "ONE_USER_ALL_DEVICES", "ONE_USER_ONE_DEVICE"])
        .optional(),
      pass: passOverrideSchema.optional(),
      passPage: z.record(z.string(), z.unknown()).optional(),
      enrollForm: z.record(z.string(), z.unknown()).optional(),
      locations: z.array(z.record(z.string(), z.unknown())).optional(),
      beacons: z
        .array(
          z.object({
            proximityUUID: z.string(),
            major: z.number().int().min(0).max(65535),
            minor: z.number().int().min(0).max(65535),
          })
        )
        .optional(),
    }),
    handler: async (params: { templateId: string } & Record<string, unknown>) => {
      const { templateId, ...body } = params;
      return walletapFetch(`/api/templates/${templateId}`, {
        method: "PATCH",
        body,
      });
    },
  },
  {
    name: "delete_template",
    annotations: { title: "Delete Template", destructiveHint: true },
    description:
      "Permanently delete a template and deactivate its Stripe billing meters. " +
      "Existing passes issued from this template are orphaned. Cannot be undone.",
    schema: z.object({
      templateId: z.string().describe("Template id to delete."),
    }),
    handler: async (params: { templateId: string }) => {
      return walletapFetch(`/api/templates/${params.templateId}`, {
        method: "DELETE",
      });
    },
  },
  {
    name: "send_template_notification",
    annotations: { title: "Send Template Notification", destructiveHint: true },
    description:
      "Send a push notification to every pass holder of a template (Apple, Google, Huawei). " +
      "Use for announcements that apply to all customers. For individual notifications, use notify_pass.",
    schema: z.object({
      templateId: z.string().describe("Template id."),
      title: z.string().describe("Notification title."),
      content: z.string().describe("Notification body. URLs become clickable."),
      validFrom: z
        .string()
        .optional()
        .describe("ISO 8601 — when notification becomes visible (default now)."),
      validUntil: z
        .string()
        .optional()
        .describe("ISO 8601 — expiry (default now + 24h)."),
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
    annotations: { title: "Create Apple Certificate", destructiveHint: true },
    description:
      "Create or renew the Apple Wallet certificate for a template. Usually triggered " +
      "automatically on template create; this is for manual renewals.",
    schema: z.object({
      templateId: z.string().describe("Template id."),
    }),
    handler: async (params: { templateId: string }) => {
      return walletapFetch(`/api/template/${params.templateId}/certificate`, {
        method: "POST",
      });
    },
  },
];
