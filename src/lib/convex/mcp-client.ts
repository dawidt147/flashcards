import { ConvexHttpClient } from "convex/browser";
import { auth } from "@/root/auth";
import { signWebJwt } from "@/lib/auth/mobile-jwt";
import { getUserByEmail } from "@/lib/convex/users";

export async function getMcpConvexClient() {
  const session = await auth();
  const email = session?.user?.email;
  if (!email) {
    return null;
  }

  const user = await getUserByEmail(email);
  if (!user?._id) {
    return null;
  }

  const url = process.env.NEXT_PUBLIC_CONVEX_URL;
  if (!url) {
    throw new Error("NEXT_PUBLIC_CONVEX_URL is not set");
  }

  const client = new ConvexHttpClient(url);
  client.setAuth(signWebJwt({ sub: user._id, email: user.email }));
  return client;
}

export function mcpServerUrl() {
  const site =
    process.env.NEXT_PUBLIC_CONVEX_SITE_URL ??
    process.env.NEXT_PUBLIC_CONVEX_URL?.replace(".convex.cloud", ".convex.site");
  if (!site) {
    return "";
  }
  return `${site.replace(/\/+$/, "")}/mcp`;
}
