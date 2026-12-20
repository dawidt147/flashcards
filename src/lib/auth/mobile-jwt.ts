import crypto from "crypto";

const AUDIENCE = "kernel-mobile";
const KEY_ID = "kernel-mobile-1";
const TOKEN_TTL_SECONDS = 30 * 24 * 60 * 60; // 30 days

function base64Url(input: Buffer | string) {
  return Buffer.from(input)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

export function signMobileJwt(payload: { sub: string; email: string }) {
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
      aud: AUDIENCE,
      sub: payload.sub,
      email: payload.email,
      iat: now,
      exp: now + TOKEN_TTL_SECONDS,
    }),
  );

  const signingInput = `${header}.${body}`;
  const signature = crypto.sign("RSA-SHA256", Buffer.from(signingInput), privateKeyPem);

  return `${signingInput}.${base64Url(signature)}`;
}
