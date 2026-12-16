import { Suspense } from "react";
import AuthShell from "../login/AuthShell";
import ResetPasswordClient from "./ResetPasswordClient";

export const metadata = { title: "Reset password | LocksAll" };

export default function ResetPasswordPage() {
  return (
    <AuthShell>
      <Suspense fallback={<p role="status">Loading…</p>}>
        <ResetPasswordClient />
      </Suspense>
    </AuthShell>
  );
}
