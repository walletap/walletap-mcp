import { z } from "zod";
import { walletapFetch } from "../client.js";

// File tools for the public /api/files endpoints. For LLMs, the URL-fetch
// path is more useful than multipart upload (agents typically have URLs,
// not raw bytes). The multipart path can be added later if needed by
// extending the walletap client to support FormData bodies.

const FILE_PURPOSES = [
  "template_logo",
  "template_hero",
  "template_icon",
  "template_thumbnail",
  "template_strip",
  "template_background",
  "template_stamp",
] as const;

export const filesTools = [
  {
    name: "upload_file_from_url",
    annotations: { title: "Upload File from URL", destructiveHint: true },
    description:
      "Fetch a public image URL, validate it, and store it in Walletap-managed storage. " +
      "Returns a file_… id you can reference inside a template's pass design as " +
      `{ "fileId": "file_…" } on any image field (logo, hero, icon, strip, background, ` +
      "stamp, thumbnail). When `purpose` is supplied the server generates 1×/2×/3× " +
      "variants at Apple Wallet spec dimensions. Max source size 10 MiB. Accepts PNG, " +
      "JPEG, WebP, SVG, AVIF, HEIC, GIF, TIFF and ICO; anything with a wallet `purpose` " +
      "is transcoded to PNG. Source URLs that resolve to private / loopback IPs are " +
      "refused (SSRF protection).\n\n" +
      "USE A URL YOU HAVE ACTUALLY SEEN — one the user gave you, or one you read out " +
      "of the page you fetched. Do not construct a plausible-looking asset URL from a " +
      "brand name: guessed Wikimedia and logo-CDN paths are the single most common " +
      "cause of failure here. If the fetch reports that the source returned 404, the " +
      "URL is wrong — find a different one rather than retrying, and ask the user for " +
      "the image if you cannot.",
    schema: z.object({
      url: z.string().url().describe("Public HTTP(S) URL of the source image."),
      purpose: z
        .enum(FILE_PURPOSES)
        .optional()
        .describe(
          "Drives server-side resizing presets. Use template_logo / template_hero / etc. " +
            "Omit to store the original as-is with no variants."
        ),
      templateId: z
        .string()
        .optional()
        .describe("Optional — scope this file to a template for organization."),
    }),
    handler: async (params: {
      url: string;
      purpose?: string;
      templateId?: string;
    }) => {
      return walletapFetch("/api/files", {
        method: "POST",
        body: params,
      });
    },
  },
  {
    name: "get_file",
    annotations: { title: "Get File", readOnlyHint: true },
    description:
      "Retrieve a file's metadata by id. Returns url, mime_type, size, width, height, " +
      "variants (1×/2×/3×), purpose, source_url, and timestamps.",
    schema: z.object({
      fileId: z.string().describe("File id (starts with file_)."),
    }),
    handler: async (params: { fileId: string }) => {
      return walletapFetch(`/api/files/${params.fileId}`);
    },
  },
  {
    name: "delete_file",
    annotations: { title: "Delete File", destructiveHint: true },
    description:
      "Delete a file and all its variants from storage. Templates that still reference " +
      "the URL keep their JSON intact but the linked image URL will return 404.",
    schema: z.object({
      fileId: z.string().describe("File id."),
    }),
    handler: async (params: { fileId: string }) => {
      return walletapFetch(`/api/files/${params.fileId}`, {
        method: "DELETE",
      });
    },
  },
];
