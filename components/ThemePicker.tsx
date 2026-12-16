"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { useEffect, useRef } from "react";

const key = "locksall-theme";

function apply(choice: string) {
  const root = document.documentElement;
  root.dataset.preference = choice;
  root.dataset.theme = choice === "system"
    ? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light")
    : choice;
}

export default function ThemePicker() {
  const select = useRef<HTMLSelectElement>(null);

  useEffect(() => {
    const field = select.current!;
    const system = matchMedia("(prefers-color-scheme: dark)");
    function sync(choice = document.documentElement.dataset.preference || "system") {
      field.value = choice;
      apply(choice);
    }
    function onSystem() { sync(); }
    function onStorage(event: StorageEvent) {
      if (event.key !== key && event.key !== null) return;
      const value = event.newValue;
      sync(value === "dark" || value === "light" ? value : "system");
    }
    sync();
    system.addEventListener("change", onSystem);
    window.addEventListener("storage", onStorage);
    return () => {
      system.removeEventListener("change", onSystem);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  function change(choice: string) {
    try { localStorage.setItem(key, choice); } catch { /* Private browsing can disable storage. */ }
    if (document.startViewTransition && matchMedia("(prefers-reduced-motion: no-preference)").matches) {
      document.startViewTransition(() => apply(choice));
    } else apply(choice);
  }

  return (
    <label className="theme-picker" title="Choose theme">
      <Monitor size={18} aria-hidden />
      <Sun size={18} aria-hidden />
      <Moon size={18} aria-hidden />
      <select aria-label="Theme" defaultValue="system" ref={select} onChange={e => change(e.target.value)}>
        <option value="system">System</option>
        <option value="light">Light</option>
        <option value="dark">Dark</option>
      </select>
    </label>
  );
}
