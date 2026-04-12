import { z } from "zod";
import { walletapFetch } from "../client.js";

export const readersTools = [
  {
    name: "create_reader",
    description:
      "Create a new VTAP NFC reader for pass validation at a location. " +
      "Use this when deploying a new physical reader device. " +
      "If a phone number is provided, an SMS with the login link is sent to the reader operator.",
    schema: z.object({
      name: z.string().describe("Reader display name"),
      phone: z
        .string()
        .optional()
        .describe("Phone number to send SMS login link to reader operator"),
      templateId: z.string().describe("Template ID this reader validates"),
    }),
    handler: async (params: {
      name: string;
      phone?: string;
      templateId: string;
    }) => {
      return walletapFetch("/api/reader", {
        method: "POST",
        body: params,
      });
    },
  },
] as const;
