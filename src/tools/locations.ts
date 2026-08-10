import { z } from "zod";
import { walletapFetch } from "../client.js";

export const locationsTools = [
  {
    name: "list_locations",
    annotations: { title: "List Locations", readOnlyHint: true },
    description:
      "List all locations for the authenticated account. " +
      "Use this to see available business locations for reader deployment or pass association. " +
      "Returns location names, addresses, and coordinates.",
    schema: z.object({}),
    handler: async () => {
      return walletapFetch("/api/locations");
    },
  },
  {
    name: "create_location",
    annotations: { title: "Create Location", destructiveHint: true },
    description:
      "Create a new business location for reader deployment and pass management. " +
      "Use this when setting up a new store, venue, or checkpoint. " +
      "Locations can be associated with passes and readers for validation.",
    schema: z.object({
      name: z.string().describe("Location display name"),
      latitude: z.number().describe("GPS latitude"),
      longitude: z.number().describe("GPS longitude"),
      address: z.string().optional().describe("Human-readable address"),
      businessLocationLabel: z
        .string()
        .optional()
        .describe("Internal label for this location"),
    }),
    handler: async (params: {
      name: string;
      latitude: number;
      longitude: number;
      address?: string;
      businessLocationLabel?: string;
    }) => {
      return walletapFetch("/api/locations", {
        method: "POST",
        body: params,
      });
    },
  },
  {
    name: "update_location",
    annotations: { title: "Update Location", destructiveHint: true },
    description:
      "Update an existing location's details. " +
      "Use this to correct addresses, rename locations, or update coordinates. " +
      "Only provided fields are updated — omitted fields remain unchanged.",
    schema: z.object({
      id: z.string().describe("Location ID to update"),
      name: z.string().optional().describe("New location name"),
      address: z.string().optional().describe("New address"),
      businessLocationLabel: z.string().optional().describe("New internal label"),
      latitude: z.number().optional().describe("New GPS latitude"),
      longitude: z.number().optional().describe("New GPS longitude"),
    }),
    handler: async (params: {
      id: string;
      name?: string;
      address?: string;
      businessLocationLabel?: string;
      latitude?: number;
      longitude?: number;
    }) => {
      return walletapFetch("/api/locations", {
        method: "PATCH",
        body: params,
      });
    },
  },
  {
    name: "delete_location",
    annotations: { title: "Delete Location", destructiveHint: true },
    description:
      "Delete a location permanently. " +
      "Use with caution — readers associated with this location will need reassignment. " +
      "Subscription is updated automatically.",
    schema: z.object({
      id: z.string().describe("Location ID to delete"),
    }),
    handler: async (params: { id: string }) => {
      return walletapFetch("/api/locations", {
        method: "DELETE",
        params: { id: params.id },
      });
    },
  },
] as const;
