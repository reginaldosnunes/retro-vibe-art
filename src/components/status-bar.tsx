import { statusText } from "@/engine/engine";
import { useEngine } from "@/engine/use-engine";
import { t } from "@/i18n";
import { cn } from "@/lib/utils";

export function StatusBar() {
  const { status, progress, canvasSize, source } = useEngine();

  return (
    <footer className="relative flex h-8 shrink-0 items-center gap-4 border-t px-3 text-xs">
      {progress !== null && (
        <div
          className="bg-primary absolute top-0 left-0 h-0.5 transition-[width] duration-300"
          style={{ width: `${Math.round(progress * 100)}%` }}
        />
      )}
      <span className={cn("truncate", status.error ? "text-destructive" : "text-muted-foreground")}>{statusText(status)}</span>
      {source && canvasSize.width > 0 && (
        <span className="text-muted-foreground ml-auto shrink-0 font-mono tabular-nums">
          {t("status.output", { w: canvasSize.width, h: canvasSize.height })}
        </span>
      )}
    </footer>
  );
}
