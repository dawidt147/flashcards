import type { AuthConfig } from "convex/server";

const issuer = process.env.MOBILE_JWT_ISSUER ?? "https://kernel.local";
const jwks = process.env.MOBILE_JWKS_DATA_URI ?? "";

export default {
  providers: [
    {
      type: "customJwt",
      issuer,
      jwks,
      algorithm: "RS256",
      applicationID: "kernel-mobile",
    },
    {
      type: "customJwt",
      issuer,
      jwks,
      algorithm: "RS256",
      applicationID: "kernel-web",
    },
    {
      type: "customJwt",
      issuer,
      jwks,
      algorithm: "RS256",
      applicationID: "kernel-server",
    },
  ],
} satisfies AuthConfig;
