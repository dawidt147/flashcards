"use node";

import crypto from "crypto";
import { v } from "convex/values";
import { internalAction } from "./_generated/server";

const AUDIENCE = "kernel-mobile";
const KEY_ID = "kernel-mobile-1";
const TOKEN_TTL_SECONDS = 30 * 24 * 60 * 60; // 30 days
const STATE_TTL_MS = 10 * 60 * 1000; // 10 minutes

function base64Url(input: Buffer | string) {
  return Buffer.from(input)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

function fromBase64Url(input: string) {
  const padded = input.replace(/-/g, "+").replace(/_/g, "/");
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + "=".repeat(padLen), "base64").toString("utf8");
}

function isAllowedReturnUrl(url: string) {
  return (
    url.startsWith("exp://") ||
    url.startsWith("exps://") ||
    url.startsWith("kernel://")
  );
}

function getStateSecret() {
  const secret = process.env.MOBILE_AUTH_STATE_SECRET;
  if (!secret) {
    throw new Error("MOBILE_AUTH_STATE_SECRET is not configured on Convex.");
  }
  return secret;
}

export const createStateToken = internalAction({
  args: {
    returnUrl: v.string(),
  },
  handler: async (_ctx, args) => {
    if (!isAllowedReturnUrl(args.returnUrl)) {
      throw new Error("Unsupported mobile returnUrl scheme.");
    }

    const payload = base64Url(
      JSON.stringify({
        returnUrl: args.returnUrl,
        exp: Date.now() + STATE_TTL_MS,
        nonce: crypto.randomBytes(12).toString("hex"),
      }),
    );

    const sig = base64Url(
      crypto.createHmac("sha256", getStateSecret()).update(payload).digest(),
    );

    return `${payload}.${sig}`;
  },
});

export const verifyStateToken = internalAction({
  args: {
    state: v.string(),
  },
  handler: async (_ctx, args): Promise<{ returnUrl: string } | null> => {
    const parts = args.state.split(".");
    if (parts.length !== 2) return null;

    const [payload, sig] = parts;
    const expected = base64Url(
      crypto.createHmac("sha256", getStateSecret()).update(payload).digest(),
    );

    const sigBuf = Buffer.from(sig);
    const expectedBuf = Buffer.from(expected);
    if (
      sigBuf.length !== expectedBuf.length ||
      !crypto.timingSafeEqual(sigBuf, expectedBuf)
    ) {
      return null;
    }

    try {
      const parsed = JSON.parse(fromBase64Url(payload)) as {
        returnUrl?: string;
        exp?: number;
      };
      if (
        !parsed.returnUrl ||
        !parsed.exp ||
        parsed.exp < Date.now() ||
        !isAllowedReturnUrl(parsed.returnUrl)
      ) {
        return null;
      }
      return { returnUrl: parsed.returnUrl };
    } catch {
      return null;
    }
  },
});

export const signMobileJwt = internalAction({
  args: {
    sub: v.string(),
    email: v.string(),
  },
  handler: async (_ctx, args) => {
    const encodedKey = process.env.MOBILE_JWT_PRIVATE_KEY;
    const issuer = process.env.MOBILE_JWT_ISSUER ?? "https://kernel.local";

    if (!encodedKey) {
      throw new Error("MOBILE_JWT_PRIVATE_KEY is not configured on Convex.");
    }

    const privateKeyPem = Buffer.from(encodedKey, "base64").toString("utf8");
    const now = Math.floor(Date.now() / 1000);

    const header = base64Url(
      JSON.stringify({
        alg: "RS256",
        typ: "JWT",
        kid: KEY_ID,
      }),
    );

    const body = base64Url(
      JSON.stringify({
        iss: issuer,
        aud: AUDIENCE,
        sub: args.sub,
        email: args.email,
        iat: now,
        exp: now + TOKEN_TTL_SECONDS,
      }),
    );

    const signingInput = `${header}.${body}`;
    const signature = crypto.sign(
      "RSA-SHA256",
      Buffer.from(signingInput),
      privateKeyPem,
    );

    return `${signingInput}.${base64Url(signature)}`;
  },
});
