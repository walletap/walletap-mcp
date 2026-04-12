import { z } from "zod";

// Common schemas reused across tools

export const paginationParams = {
  limit: z
    .number()
    .optional()
    .describe("Maximum number of results to return (default: 15)"),
  startAfter: z
    .string()
    .optional()
    .describe("Cursor for pagination — pass the endCursor from previous response"),
};

export const passIdentifier = {
  id: z.string().optional().describe("Pass ID (use this OR externalId + templateId)"),
  externalId: z
    .string()
    .optional()
    .describe("External ID (must be combined with templateId)"),
  templateId: z
    .string()
    .optional()
    .describe("Template ID (required when using externalId)"),
};
