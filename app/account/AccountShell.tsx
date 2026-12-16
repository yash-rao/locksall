import type { ReactNode } from "react";
import Link from "next/link";
import { signOut } from "next-auth/react";
import ThemePicker from "@/components/ThemePicker";
import Brand from "@/components/Brand";
import styles from "./account.module.css";

type ShellProps = {
  title: string;
  subtitle: string;
  adminView?: boolean;
  dashboardView?: boolean;
  isAdmin?: boolean;
  loading: boolean;
  children: ReactNode;
};

export default function AccountShell({ title, subtitle, adminView, dashboardView, isAdmin, loading, children }: ShellProps) {
  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div className={styles.bar}>
          <Brand />
          <nav aria-label="Account navigation">
            <ThemePicker />
            {!dashboardView && <Link href="/prototype">Dashboard</Link>}
            {(adminView || dashboardView) && <Link href="/account">Account</Link>}
            {isAdmin && <Link href="/admin">Admin</Link>}
            <button className={styles.secondary} onClick={() => signOut({ callbackUrl: "/" })}>
              Sign out
            </button>
          </nav>
        </div>
      </header>
      <main className={styles.shell}>
        <div className={styles.hero}>
          <h1>{title}</h1>
          <p>{subtitle}</p>
        </div>
        {loading ? <p role="status" className={styles.empty}>Loading {title.toLowerCase()}…</p> : children}
      </main>
    </div>
  );
}

export function MaskedCard({ label, last4, provider, type, status }: {
  label: string;
  last4: string;
  provider: string;
  type?: string | null;
  status: string;
}) {
  const blocked = status === "BLOCKED";
  const issuer = provider.replace(/_MOCK$/, "");
  const showType = type && type.toLowerCase() !== issuer.toLowerCase();

  return (
    <>
      <div aria-hidden="true" className={styles.cardArt} />
      <div className={styles.details}>
        <strong>{label}</strong>
        <p>•••• {last4} · {issuer}{showType ? ` · ${type}` : ""}</p>
      </div>
      <span className={blocked ? styles.blocked : styles.active}>{blocked ? "Locked" : "Active"}</span>
    </>
  );
}
