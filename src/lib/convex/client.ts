import { ConvexHttpClient } from "convex/browser";
import { signServerJwt } from "@/lib/auth/mobile-jwt";

const SERVER_TOKEN_REFRESH_MS = 10 * 60 * 1000; // Refresh every 10 minutes (JWT TTL is 15m)

let client: ConvexHttpClient | null = null;
let tokenExpiresAt = 0;

export function getConvexClient(): ConvexHttpClient {
  if (!client) {
    const url = process.env.NEXT_PUBLIC_CONVEX_URL;
    if (!url) {
      throw new Error("NEXT_PUBLIC_CONVEX_URL is not set");
    }
    client = new ConvexHttpClient(url);
  }

  const now = Date.now();
  if (now >= tokenExpiresAt) {
    client.setAuth(signServerJwt());
    tokenExpiresAt = now + SERVER_TOKEN_REFRESH_MS;
  }

  return client;
}
