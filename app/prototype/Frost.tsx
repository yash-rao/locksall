import { createContext, useContext } from "react";
import s from "./frost.module.css";

export const Changes = createContext<ReadonlySet<string>>(new Set());

export default function Frost({ id, locked }: { id: string; locked: boolean }) {
  const changed = useContext(Changes).has(id);
  if (!locked && !changed) return null;
  return <i aria-hidden="true" className={s.ice}
    data-frost={changed ? (locked ? "freeze" : "thaw") : "still"} />;
}
