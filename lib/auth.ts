import type { NextAuthOptions } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { isAdminEmail } from "@/lib/access";
import { prisma } from "@/lib/db";
import { verifyPassword } from "@/lib/password";
import { checkFactor, lockAccount, securityReady } from "./security";
import { verifyPasskey } from "./passkeys";

function device(agent: string) {
  const browser = /Edg\//.test(agent) ? "Edge" : /Firefox/.test(agent) ? "Firefox" :
    /Chrome|CriOS/.test(agent) ? "Chrome" : /Safari/.test(agent) ? "Safari" : "Browser";
  const os = agent.match(/Android|iPhone|iPad|Windows|Macintosh|Linux/)?.[0];
  return os ? browser + " · " + os : browser;
}

export const authOptions: NextAuthOptions = {
  secret: process.env.NEXTAUTH_SECRET,
  providers: [
    Credentials({
      name: "LocksAll Account",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
        code: { label: "Authenticator or recovery code", type: "text" },
        assertion: { label: "Passkey", type: "hidden" },
      },
      async authorize(credentials, request) {
        if (!credentials) return null;
        const { email, password, code, assertion } = credentials;
        const proof = assertion ? await verifyPasskey(assertion).catch(() => null) : null;
        if (assertion && !proof) return null;
        if (!proof && (!email || !password)) return null;
        const user = await prisma.user.findUnique({ where: proof
          ? { id: proof.key.userId } : { email: email.toLowerCase().trim() } });
        if (!user || (!proof && !verifyPassword(password, user.passwordHash))) return null;
        const role: "ADMIN" | "USER" = user.role === "ADMIN" || isAdminEmail(user.email) ? "ADMIN" : "USER";
        const identity = { id: user.id, name: user.name, email: user.email, role };
        if (!await securityReady()) return proof ? null : identity;
        const userId = user.id;
        const result = await prisma.$transaction(async tx => {
          await lockAccount(tx, userId);
          if (proof) {
            const changed = await tx.passkey.updateMany({
              where: { id: proof.key.id, userId, counter: proof.key.counter },
              data: { counter: proof.counter },
            });
            if (!changed.count) return null;
          } else {
            const current = await tx.user.findUnique({ where: { id: userId } });
            if (current?.passwordHash !== user.passwordHash) return null;
            if (!code && await tx.authenticator.findUnique({ where: { userId } })) return "factor";
            if (!await checkFactor(tx, userId, code || "")) return "factor";
          }
          await tx.loginSession.deleteMany({ where: { userId, expiresAt: { lte: new Date() } } });
          return tx.loginSession.create({ data: {
            userId, device: device(String(request.headers?.["user-agent"] || "")),
            method: proof ? "Passkey" : "Password", expiresAt: new Date(Date.now() + 30 * 86400000),
          } });
        });
        if (result === "factor") throw new Error("FactorRequired");
        return result ? { ...identity, sid: result.id } : null;
      },
    }),
  ],
  session: { strategy: "jwt" },
  pages: { signIn: "/login" },
  events: {
    async signOut({ token }) {
      if (token?.sid) await prisma.loginSession.deleteMany({ where: { id: token.sid } });
    },
  },
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.role = user.role;
        token.sid = user.sid;
      } else if (token.sid ? !await prisma.loginSession.findUnique({
        where: { id: token.sid, userId: token.id, expiresAt: { gt: new Date() } }, select: { id: true },
      }) : await securityReady()) {
        // NextAuth v4 clears the session cookie when JWT validation fails.
        throw new Error("Session ended");
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user && token.id) {
        session.sid = token.sid;
        session.user.id = token.id;
        session.user.role = token.role === "ADMIN" ? "ADMIN" : "USER";
      }
      return session;
    },
  },
};
