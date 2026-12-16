import type { ReactNode } from "react";
import Image from "next/image";
import ThemePicker from "@/components/ThemePicker";
import Brand from "@/components/Brand";
import styles from "./LoginClient.module.css";

export default function AuthShell({ children }: { children: ReactNode }) {
  return (
    <main className={styles.page}>
      <header className={styles.story}>
        <div className={styles.brandSlot}><Brand /><ThemePicker /></div>
        <div className={styles.intro}>
          <Image
            className={styles.art}
            src="/locksall-cards.webp"
            width={1402}
            height={1122}
            alt=""
            unoptimized
          />
          <p>All your cards. <span>One lock.</span></p>
          <p>Try locking and unlocking your cards with simulated bank responses.</p>
        </div>
      </header>
      <div className={styles.panel}>{children}</div>
    </main>
  );
}
