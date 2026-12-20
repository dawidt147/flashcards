import type { AuthConfig } from "convex/server";

export default {
  providers: [
    {
      type: "customJwt",
      issuer: process.env.MOBILE_JWT_ISSUER ?? "https://kernel.local",
      jwks: process.env.MOBILE_JWKS_DATA_URI ?? "",
      algorithm: "RS256",
      applicationID: "kernel-mobile",
    },
  ],
} satisfies AuthConfig;
