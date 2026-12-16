import type { DefaultSession } from "next-auth";

type LocksAllRole = "USER" | "ADMIN";

declare module "next-auth" {
  interface Session {
    sid?: string;
    user: {
      id: string;
      role?: LocksAllRole;
    } & DefaultSession["user"];
  }

  interface User {
    sid?: string;
    id: string;
    role?: LocksAllRole;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    sid?: string;
    id?: string;
    role?: LocksAllRole;
  }
}
