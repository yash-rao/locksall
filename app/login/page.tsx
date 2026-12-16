import { Suspense } from "react";
import AuthShell from "./AuthShell";
import LoginClient from "./LoginClient";

export const metadata = { title: "Account access | LocksAll" };

export default function LoginPage() {
  return (
    <AuthShell>
      <Suspense fallback={<p role="status">Loading…</p>}>
        <LoginClient />
      </Suspense>
    </AuthShell>
  );
}
