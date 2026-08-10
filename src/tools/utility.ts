import { z } from "zod";
import { walletapFetch } from "../client.js";

export const utilityTools = [
  {
    name: "translate_pass_text",
    annotations: { title: "Translate Pass Text", readOnlyHint: true },
    description:
      "Translate pass text to multiple languages using Google Cloud Translation. " +
      "Use this to localize pass content (field labels, messages) for international customers. " +
      "Supports all Google Translate languages.",
    schema: z.object({
      texts: z
        .array(z.string())
        .describe("Array of text strings to translate"),
      sourceLanguage: z
        .string()
        .describe("Source language code (e.g. 'en', 'hr', 'de')"),
      targetLanguages: z
        .array(z.string())
        .describe("Array of target language codes (e.g. ['es', 'fr', 'de'])"),
    }),
    handler: async (params: {
      texts: string[];
      sourceLanguage: string;
      targetLanguages: string[];
    }) => {
      return walletapFetch("/api/translate", {
        method: "POST",
        body: params,
      });
    },
  },
] as const;
