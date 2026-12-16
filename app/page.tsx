"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import {
  ArrowRight, BriefcaseBusiness, ChevronDown, CirclePlay, History, LockKeyhole,
  Menu, ShieldCheck, Users, Wallet, X,
} from "lucide-react";
import Brand from "@/components/Brand";
import Demo from "./Demo";
import EarlyAccess from "./EarlyAccess";
import s from "./page.module.css";

const links = [
  ["Features", "#features"],
  ["How it works", "#how-it-works"],
  ["Use cases", "#usecases"],
  ["FAQ", "#faq"],
];

const features = [
  { Icon: LockKeyhole, title: "One-tap lock", copy: "Lock all your cards at once, even across different banks." },
  { Icon: ShieldCheck, title: "Private by design", copy: "Only the last four digits appear on your dashboard." },
  { Icon: History, title: "Activity history", copy: "See when each card was locked or unlocked in one timeline." },
];

const useCases = [
  { Icon: Wallet, label: "Lost wallet", title: "Your wallet isn’t where you left it.", copy: "Practice locking all the cards you carry. Review the response for each card and see which ones still need attention." },
  { Icon: Users, label: "Family safety", title: "A student loses a card on a trip.", copy: "Walk through the steps together using sample cards. Practice finding the right card by its last four digits, then check that it’s locked." },
  { Icon: BriefcaseBusiness, label: "Business cards", title: "A company bag goes missing.", copy: "Rehearse a response with a set of business cards. Use the activity history to tell your finance team which cards were locked and when." },
];

const questions = [
  ["Can LocksAll lock my real cards?", "No. LocksAll is a prototype. All bank responses are simulated. If you lose a card or suspect fraud, contact your bank immediately or lock the card in your bank’s app."],
  ["Do I need to enter my card details?", "The demo uses sample cards. In your account, you can give a test card a name, a provider and four identifying digits. Never enter a full card number, PIN or security code."],
  ["What’s the difference between the demo and an account?", "Try the demo without signing in. It resets when you reload the page. A LocksAll account lets you manage your own test cards and review recent activity across visits."],
  ["Can I unlock the cards again?", "Yes. Choose Unlock all cards in the demo or dashboard, or manage a single test card from your account. Check each status to confirm the result."],
  ["What happens when I join early access?", "We’ll save your email so we can contact you about LocksAll updates. You can try the demo and create a prototype account right away."],
];

export default function Home() {
  const { data: session } = useSession();
  const [menuOpen, setMenuOpen] = useState(false);
  const [scenario, setScenario] = useState(0);
  const current = useCases[scenario];

  useEffect(() => {
    // Older sign-in links used an anchor for the dashboard.
    if (window.location.hash === "#prototype") window.location.replace("/prototype");
  }, []);

  return (
    <>
      <header className={s.header} onKeyDown={event => {
        if (event.key === "Escape") setMenuOpen(false);
      }}>
        <div className={`${s.wrap} ${s.bar}`}>
          <Brand />
          <nav id="navigation" className={`${s.nav} ${menuOpen ? s.open : ""}`} aria-label="Main">
            {links.map(([label, href]) => (
              <a key={href} href={href} onClick={() => setMenuOpen(false)}>{label}</a>
            ))}
            {session?.user?.role === "ADMIN" && <Link href="/admin">Admin</Link>}
          </nav>
          <div className={s.account}>
            <Link href={session ? "/account" : "/login"}>{session ? "Account" : "Sign in"}</Link>
            {session ? <Link className={s.button} href="/prototype">Dashboard</Link> :
              <a className={s.button} href="#early-access" onClick={() => setMenuOpen(false)}>Get early access</a>}
            <button aria-label={menuOpen ? "Close menu" : "Open menu"} aria-expanded={menuOpen}
              aria-controls="navigation" onClick={() => setMenuOpen(!menuOpen)}>
              {menuOpen ? <X /> : <Menu />}
            </button>
          </div>
        </div>
      </header>

      <main>
        <section className={s.hero}>
          <div className={`${s.wrap} ${s.intro}`}>
            <div className={s.copy}>
              <a className={s.badge} href="#early-access">Now in early access</a>
              <h1>All your cards.<br /><span>One lock.</span></h1>
              <p>Lock and unlock all your payment cards in one tap. Stay in control when your wallet goes missing.</p>
              <div className={s.actions}>
                <Link className={s.button} href={session ? "/prototype" : "/login?mode=signup"}>
                  {session ? "Dashboard" : "Get started"} <ArrowRight size={20} />
                </Link>
                <a className={`${s.button} ${s.secondary}`} href="#demo"><CirclePlay size={21} /> Try demo</a>
              </div>
              <div className={s.note}><ShieldCheck size={17} /> Simulated demo. No bank details required.</div>
            </div>
            <div className={s.visual} aria-hidden="true">
              <div className={s.orbits}><i /><i /><i /></div>
              <Image src="/locksall-cards.webp" alt="" width={1402} height={1122} unoptimized preload />
            </div>
          </div>
        </section>

        <section id="features" aria-label="Features" className={`${s.wrap} ${s.features}`}>
          {features.map(({ Icon, title, copy }) => (
            <article key={title}>
              <div className={s.icon}><Icon size={27} strokeWidth={1.85} /></div>
              <div><h2>{title}</h2><p>{copy}</p></div>
            </article>
          ))}
        </section>

        <Demo />

        <section id="usecases" className={`${s.wrap} ${s.section} ${s.split}`}>
          <div>
            <p className={s.eyebrow}>Use cases</p>
            <h2 className={s.heading}>Practice for the unexpected.</h2>
            <div className={s.choices} role="group" aria-label="Choose a scenario">
              {useCases.map(({ label, Icon }, index) => (
                <button key={label} onClick={() => setScenario(index)} aria-pressed={scenario === index}>
                  <Icon size={18} />{label}
                </button>
              ))}
            </div>
          </div>
          <article className={s.scenario} aria-live="polite">
            <current.Icon size={34} />
            <h3>{current.title}</h3><p>{current.copy}</p>
            <a href="#demo">Try the demo <ArrowRight size={18} /></a>
          </article>
        </section>

        <section id="faq" className={`${s.wrap} ${s.section} ${s.faq}`}>
          <div>
            <p className={s.eyebrow}>FAQ</p>
            <h2 className={s.heading}>Frequently asked questions</h2>
          </div>
          <div>
            {questions.map(([q, a]) => (
              <details name="questions" key={q}>
                <summary>{q} <ChevronDown size={20} /></summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </section>
        <EarlyAccess />
      </main>

      <footer className={`${s.wrap} ${s.footer}`}>
        <Brand />
        <nav aria-label="Footer">
          {links.map(([label, href]) => <a key={href} href={href}>{label}</a>)}
          <Link href={session ? "/account" : "/login"}>{session ? "Account" : "Sign in"}</Link>
        </nav>
      </footer>
    </>
  );
}
