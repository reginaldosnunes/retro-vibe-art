import { Languages } from "lucide-react";

import { LANGS, setLang, t, useLang } from "@/i18n";
import { cn } from "@/lib/utils";

/** Seletor compacto de idioma (PT | EN), salvo no navegador. */
export function LanguageSwitch({ className }: { className?: string }) {
  const lang = useLang();

  return (
    <div role="group" aria-label={t("app.language")} className={cn("flex items-center gap-1", className)}>
      <Languages className="text-muted-foreground size-3.5" aria-hidden />
      {LANGS.map((l) => (
        <button
          key={l.id}
          type="button"
          lang={l.id === "pt" ? "pt-BR" : "en"}
          title={l.name}
          aria-pressed={lang === l.id}
          onClick={() => setLang(l.id)}
          className="text-muted-foreground hover:text-foreground aria-pressed:bg-primary/15 aria-pressed:text-primary focus-visible:ring-ring/50 rounded px-1.5 py-0.5 font-mono text-[11px] outline-none focus-visible:ring-[3px]"
        >
          {l.label}
        </button>
      ))}
    </div>
  );
}
