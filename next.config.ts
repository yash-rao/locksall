import type { NextConfig } from "next";

// The public origin is shared by NextAuth, WebAuthn and email recovery.
// A branch preview URL inherited from Vercel must never become a production callback.
const nextConfig: NextConfig = {
  ...(process.env.VERCEL_ENV === "production" && {
    env: { NEXTAUTH_URL: "https://www.locksall.com" },
  }),
};

export default nextConfig;
