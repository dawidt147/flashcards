"use server";

import { api } from "@/root/convex/_generated/api";
import { getMcpConvexClient, mcpServerUrl } from "@/lib/convex/mcp-client";

export type AuthRequestView = {
  serverName: string;
  kind: "device" | "redirect";
  clientId: string;
  clientName: string | undefined;
  clientUri: string | undefined;
  logoUri: string | undefined;
  redirectUri: string | undefined;
  userCode: string | undefined;
  status: "approved" | "denied" | "pending";
  scopes: Array<{ name: string; description: string }>;
};

export type ConnectionView = {
  id: string;
  kind: "apiKey" | "oauth";
  name: string;
  clientId: string | undefined;
  scopes: string[];
  createdAt: number;
  lastUsedAt: number | undefined;
};

export async function getConnectRequest(requestId: string): Promise<
  | { ok: true; request: AuthRequestView | null }
  | { ok: false; error: "unauthorized" }
> {
  const client = await getMcpConvexClient();
  if (!client) {
    return { ok: false, error: "unauthorized" };
  }

  const request = await client.query(api.mcp.getAuthRequest, { requestId });
  return { ok: true, request };
}

export async function findConnectRequest(userCode: string): Promise<
  | { ok: true; requestId: string | null }
  | { ok: false; error: "unauthorized" }
> {
  const client = await getMcpConvexClient();
  if (!client) {
    return { ok: false, error: "unauthorized" };
  }

  const requestId = await client.mutation(api.mcp.findAuthRequest, { userCode });
  return { ok: true, requestId };
}

export async function decideConnectRequest(input: {
  requestId: string;
  approve: boolean;
  userCode?: string;
}): Promise<
  | { ok: true; redirectUrl: string | null }
  | { ok: false; error: "unauthorized" | "failed" }
> {
  const client = await getMcpConvexClient();
  if (!client) {
    return { ok: false, error: "unauthorized" };
  }

  try {
    const result = await client.action(api.mcp.authorize, {
      requestId: input.requestId,
      approve: input.approve,
      ...(input.userCode ? { userCode: input.userCode } : {}),
    });
    return { ok: true, redirectUrl: result.redirectUrl };
  } catch {
    return { ok: false, error: "failed" };
  }
}

export async function getConnectionsPage(): Promise<
  | { ok: true; mcpUrl: string; connections: ConnectionView[] }
  | { ok: false; error: "unauthorized" }
> {
  const client = await getMcpConvexClient();
  if (!client) {
    return { ok: false, error: "unauthorized" };
  }

  const connections = await client.query(api.mcp.listConnections, {});
  return { ok: true, mcpUrl: mcpServerUrl(), connections };
}

export async function revokeAgentConnection(id: string): Promise<
  | { ok: true }
  | { ok: false; error: "unauthorized" | "failed" }
> {
  const client = await getMcpConvexClient();
  if (!client) {
    return { ok: false, error: "unauthorized" };
  }

  try {
    await client.mutation(api.mcp.revokeConnection, { id });
    return { ok: true };
  } catch {
    return { ok: false, error: "failed" };
  }
}

export async function createAgentApiKey(name: string): Promise<
  | { ok: true; apiKey: string; url: string }
  | { ok: false; error: "unauthorized" | "name" | "failed" }
> {
  const client = await getMcpConvexClient();
  if (!client) {
    return { ok: false, error: "unauthorized" };
  }

  const trimmed = name.trim();
  if (!trimmed) {
    return { ok: false, error: "name" };
  }

  try {
    const result = await client.action(api.mcp.createApiKey, { name: trimmed });
    return { ok: true, apiKey: result.apiKey, url: result.url };
  } catch {
    return { ok: false, error: "failed" };
  }
}
