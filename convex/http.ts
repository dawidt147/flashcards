import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import { internal } from "./_generated/api";
import { mcp } from "./mcp";

const http = httpRouter();
mcp.registerRoutes(http);

function appendQueryParams(baseUrl: string, params: Record<string, string>) {
  const separator = baseUrl.includes("?") ? "&" : "?";
  const query = new URLSearchParams(params).toString();
  return `${baseUrl}${separator}${query}`;
}

function redirect(location: string) {
  return new Response(null, {
    status: 302,
    headers: { Location: location },
  });
}

http.route({
  path: "/mobile-auth/google/start",
  method: "GET",
  handler: httpAction(async (ctx, req) => {
    const url = new URL(req.url);
    const returnUrl = url.searchParams.get("returnUrl");
    const clientId = process.env.GOOGLE_CLIENT_ID;

    if (!clientId) {
      return new Response("GOOGLE_CLIENT_ID is not configured on Convex.", {
        status: 500,
      });
    }

    if (!returnUrl) {
      return new Response("Missing returnUrl query parameter.", {
        status: 400,
      });
    }

    let state: string;
    try {
      state = await ctx.runAction(internal.mobileAuthNode.createStateToken, {
        returnUrl,
      });
    } catch {
      return new Response("Invalid returnUrl.", { status: 400 });
    }

    const callbackUrl = `${url.origin}/mobile-auth/google/callback`;
    const googleAuthUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    googleAuthUrl.searchParams.set("client_id", clientId);
    googleAuthUrl.searchParams.set("redirect_uri", callbackUrl);
    googleAuthUrl.searchParams.set("response_type", "code");
    googleAuthUrl.searchParams.set("scope", "openid email profile");
    googleAuthUrl.searchParams.set("prompt", "select_account");
    googleAuthUrl.searchParams.set("state", state);

    return redirect(googleAuthUrl.toString());
  }),
});

http.route({
  path: "/mobile-auth/google/callback",
  method: "GET",
  handler: httpAction(async (ctx, req) => {
    const url = new URL(req.url);
    const state = url.searchParams.get("state");
    const code = url.searchParams.get("code");
    const oauthError = url.searchParams.get("error");

    if (!state) {
      return new Response("Missing OAuth state.", { status: 400 });
    }

    const verified = await ctx.runAction(
      internal.mobileAuthNode.verifyStateToken,
      { state },
    );

    if (!verified) {
      return new Response("OAuth state expired or invalid. Please try again.", {
        status: 400,
      });
    }

    const { returnUrl } = verified;

    if (oauthError) {
      return redirect(
        appendQueryParams(returnUrl, {
          error: oauthError === "access_denied" ? "Google sign-in was cancelled." : oauthError,
        }),
      );
    }

    if (!code) {
      return redirect(
        appendQueryParams(returnUrl, { error: "Missing authorization code from Google." }),
      );
    }

    const clientId = process.env.GOOGLE_CLIENT_ID;
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
    if (!clientId || !clientSecret) {
      return redirect(
        appendQueryParams(returnUrl, { error: "Google OAuth is not configured on Convex." }),
      );
    }

    const callbackUrl = `${url.origin}/mobile-auth/google/callback`;
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: callbackUrl,
        grant_type: "authorization_code",
      }),
    });

    const tokenJson = (await tokenRes.json().catch(() => null)) as
      | { access_token?: string; error_description?: string; error?: string }
      | null;

    if (!tokenRes.ok || !tokenJson?.access_token) {
      return redirect(
        appendQueryParams(returnUrl, {
          error: tokenJson?.error_description || tokenJson?.error || "Failed to exchange Google code.",
        }),
      );
    }

    const profileRes = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
      headers: { Authorization: `Bearer ${tokenJson.access_token}` },
    });

    const profile = (await profileRes.json().catch(() => null)) as
      | { email?: string; email_verified?: boolean; picture?: string }
      | null;

    if (!profileRes.ok || !profile?.email || !profile.email_verified) {
      return redirect(
        appendQueryParams(returnUrl, {
          error: "Your Google account must have a verified email address.",
        }),
      );
    }

    const userResult = await ctx.runMutation(internal.mobileAuth.upsertGoogleUser, {
      email: profile.email,
      ...(profile.picture ? { picture: profile.picture } : {}),
    });

    if (!userResult.ok) {
      return redirect(appendQueryParams(returnUrl, { error: userResult.error }));
    }

    const token = await ctx.runAction(internal.mobileAuthNode.signMobileJwt, {
      sub: userResult.userId,
      email: userResult.email,
    });

    return redirect(
      appendQueryParams(returnUrl, {
        token,
        email: userResult.email,
        userName: userResult.userName,
      }),
    );
  }),
});

export default http;
