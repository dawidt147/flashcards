import crypto from "crypto";

const MOBILE_AUDIENCE = "kernel-mobile";
const WEB_AUDIENCE = "kernel-web";
const SERVER_AUDIENCE = "kernel-server";
const KEY_ID = "kernel-mobile-1";
const MOBILE_TOKEN_TTL_SECONDS = 30 * 24 * 60 * 60; // 30 days
const WEB_TOKEN_TTL_SECONDS = 15 * 60; // 15 minutes
const SERVER_TOKEN_TTL_SECONDS = 15 * 60; // 15 minutes

function base64Url(input: Buffer | string) {
  return Buffer.from(input)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

function signJwt(
  payload: { sub: string; email: string },
  audience: string,
  ttlSeconds: number,
) {
  const encodedKey = process.env.MOBILE_JWT_PRIVATE_KEY;
  const issuer = process.env.MOBILE_JWT_ISSUER ?? "https://kernel.local";

  if (!encodedKey) {
    throw new Error("MOBILE_JWT_PRIVATE_KEY is not configured");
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
      aud: audience,
      sub: payload.sub,
      email: payload.email,
      iat: now,
      exp: now + ttlSeconds,
    }),
  );

  const signingInput = `${header}.${body}`;
  const signature = crypto.sign("RSA-SHA256", Buffer.from(signingInput), privateKeyPem);

  return `${signingInput}.${base64Url(signature)}`;
}

export function signMobileJwt(payload: { sub: string; email: string }) {
  return signJwt(payload, MOBILE_AUDIENCE, MOBILE_TOKEN_TTL_SECONDS);
}

export function signWebJwt(payload: { sub: string; email: string }) {
  return signJwt(payload, WEB_AUDIENCE, WEB_TOKEN_TTL_SECONDS);
}

export function signServerJwt() {
  return signJwt(
    { sub: "nextjs-server", email: "server@kernel.local" },
    SERVER_AUDIENCE,
    SERVER_TOKEN_TTL_SECONDS,
  );
}
