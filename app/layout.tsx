import type { Metadata } from "next";
import { GeistSans } from "geist/font/sans";
import "./globals.css";
import Providers from "@/components/SessionProvider";

export const metadata: Metadata = {
  title: "LocksAll | All your cards. One lock.",
  description: "Try locking and unlocking multiple payment cards from one dashboard. Explore the LocksAll demo with sample cards and simulated bank responses.",
  icons: { icon: "/locksall.svg" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={GeistSans.variable} suppressHydrationWarning>
      <head>
        {/* Resolve the saved theme before the first paint, including on static pages. */}
        <script dangerouslySetInnerHTML={{ __html: `(function(){
          var root = document.documentElement, choice;
          try { choice = localStorage.getItem("locksall-theme"); } catch {}
          if (choice !== "dark" && choice !== "light") choice = "system";
          root.dataset.preference = choice;
          root.dataset.theme = choice === "system"
            ? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light")
            : choice;
        })()` }} />
      </head>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
