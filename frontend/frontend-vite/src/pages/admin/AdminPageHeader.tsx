import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import "./AdminModernPages.css";

export default function AdminPageHeader({ title, subtitle, label, icon: Icon, children }: { title: string; subtitle: string; label: string; icon: LucideIcon; children?: ReactNode }) {
  return <header className="ka-hero"><div className="ka-hero-copy"><span className="ka-kicker"><Icon size={15}/>{label}</span><h1>{title}</h1><p>{subtitle}</p></div>{children ? <div className="ka-hero-actions">{children}</div> : <span className="ka-hero-symbol" aria-hidden="true"><Icon size={47}/></span>}</header>;
}

export function AdminMetric({ label, value, icon: Icon, tone = "blue", detail }: { label: string; value: string | number; icon: LucideIcon; tone?: "blue" | "green" | "amber" | "red" | "teal"; detail?: string }) {
  return <article className={`ka-metric ka-tone-${tone}`}><span className="ka-metric-icon"><Icon size={24}/></span><div><p>{label}</p><strong>{value}</strong>{detail && <small>{detail}</small>}</div></article>;
}
