import { z } from "zod";
import { walletapFetch } from "../client.js";

export const subAccountsTools = [
  {
    name: "list_sub_accounts",
    annotations: { title: "List Sub-Accounts", readOnlyHint: true },
    description:
      "List all sub-accounts (team members) for the main account. " +
      "Use this to see who has access and their template permissions. " +
      "Returns sub-account details with template access counts.",
    schema: z.object({}),
    handler: async () => {
      return walletapFetch("/api/users/sub-accounts");
    },
  },
  {
    name: "create_sub_account",
    annotations: { title: "Create Sub-Account", destructiveHint: true },
    description:
      "Create a new sub-account (team member) with specific permissions and template access. " +
      "Use this to grant team members limited access to manage specific templates. " +
      "The sub-account gets their own login credentials.",
    schema: z.object({
      email: z.string().describe("Email address for the new sub-account"),
      displayName: z.string().describe("Display name"),
      password: z.string().describe("Initial password for the sub-account"),
      permissions: z
        .array(z.string())
        .optional()
        .describe("Permission list (e.g. ['passes.read', 'passes.write'])"),
      templateIds: z
        .array(z.string())
        .optional()
        .describe("Template IDs this sub-account can access"),
    }),
    handler: async (params: {
      email: string;
      displayName: string;
      password: string;
      permissions?: string[];
      templateIds?: string[];
    }) => {
      return walletapFetch("/api/users/sub-accounts", {
        method: "POST",
        body: params,
      });
    },
  },
  {
    name: "update_sub_account",
    annotations: { title: "Update Sub-Account", destructiveHint: true },
    description:
      "Update a sub-account's permissions, template access, or active status. " +
      "Use this to grant/revoke access or deactivate a team member. " +
      "Only provided fields are updated.",
    schema: z.object({
      userId: z.string().describe("Sub-account user ID to update"),
      permissions: z
        .array(z.string())
        .optional()
        .describe("Updated permission list"),
      templateIds: z
        .array(z.string())
        .optional()
        .describe("Updated template IDs this sub-account can access"),
      isActive: z
        .boolean()
        .optional()
        .describe("Set active status (false = deactivated)"),
      displayName: z.string().optional().describe("Updated display name"),
    }),
    handler: async (params: {
      userId: string;
      permissions?: string[];
      templateIds?: string[];
      isActive?: boolean;
      displayName?: string;
    }) => {
      return walletapFetch("/api/users/sub-accounts", {
        method: "PATCH",
        body: params,
      });
    },
  },
  {
    name: "delete_sub_account",
    annotations: { title: "Delete Sub-Account", destructiveHint: true },
    description:
      "Permanently delete a sub-account and revoke all their access. " +
      "Use with caution — this removes the user's Firebase auth account and all template access records. " +
      "This cannot be undone.",
    schema: z.object({
      userId: z.string().describe("Sub-account user ID to delete"),
    }),
    handler: async (params: { userId: string }) => {
      return walletapFetch("/api/users/sub-accounts", {
        method: "DELETE",
        params: { userId: params.userId },
      });
    },
  },
] as const;
