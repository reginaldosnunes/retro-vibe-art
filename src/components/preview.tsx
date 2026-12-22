import { useEffect, useRef, useState } from "react";
import { Gamepad2, Loader2, Pause, Upload } from "lucide-react";

import { useEmulatorInput } from "@/components/use-emulator-input";
import { usePreviewGestures } from "@/components/use-preview-gestures";
import { engine } from "@/engine/engine";
import { useEngine } from "@/engine/use-engine";
import { t } from "@/i18n";
import { cn } from "@/lib/utils";

const CURSOR_IDLE_MS = 2500;

export function Preview() {
  const { ready, comparing, fullscreen, source, playing } = useEngine();
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [dragging, setDragging] = useState(false);
  const [idle, setIdle] = useState(false);
  const idleTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const { hud, handlers } = usePreviewGestures();
  const emulator = source?.kind === "emulator";
  const game = useEmulatorInput(emulator, containerRef);

  useEffect(() => engine.attach(canvasRef.current!, containerRef.current!), []);

  // Esconde o cursor parado em tela cheia.
  const nudge = () => {
    setIdle(false);
    clearTimeout(idleTimer.current);
    if (engine.isFullscreen()) idleTimer.current = setTimeout(() => setIdle(true), CURSOR_IDLE_MS);
  };
  useEffect(() => {
    nudge();
    return () => clearTimeout(idleTimer.current);
  }, [fullscreen]);

  return (
    <div
      ref={containerRef}
      data-idle={idle && fullscreen}
      className="relative min-h-0 flex-1 touch-none overflow-hidden select-none outline-none bg-[radial-gradient(ellipse_at_center,oklch(0.2_0.01_150),transparent_70%)] data-[idle=true]:cursor-none [&:fullscreen]:bg-black"
      {...handlers}
      {...game.handlers}
      onPointerMove={(e) => {
        nudge();
        handlers.onPointerMove(e);
      }}
      onDoubleClick={() => engine.toggleFullscreen()}
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        engine.openFiles([...e.dataTransfer.files]);
      }}
    >
      <div className={cn("absolute flex items-center justify-center", fullscreen ? "inset-0" : "inset-4 md:inset-6")}>
        <canvas
          ref={canvasRef}
          className={cn("max-h-full max-w-full", !fullscreen && "rounded-sm shadow-2xl shadow-black/60")}
        />
      </div>

      {!ready && (
        <div className="text-muted-foreground absolute inset-0 flex items-center justify-center gap-2 text-sm">
          <Loader2 className="size-4 animate-spin" /> {t("preview.loading")}
        </div>
      )}

      {/* Emulador: a entrada só vai para o jogo com a tela focada */}
      {emulator && (!game.focused || !playing) && (
        <div className="pointer-events-none absolute inset-x-0 top-6 flex justify-center">
          <span className="bg-background/85 flex items-center gap-2 rounded-md border px-3 py-1.5 text-xs shadow-lg backdrop-blur">
            {!playing ? (
              <>
                <Pause className="size-3.5" /> {t("emu.paused")}
              </>
            ) : (
              <>
                <Gamepad2 className="text-primary size-3.5" /> {t("emu.clickToPlay")}
              </>
            )}
          </span>
        </div>
      )}

      {comparing && (
        <span className="bg-background/80 absolute top-6 left-6 rounded-md border px-2 py-1 font-mono text-xs tracking-wider uppercase backdrop-blur">
          {t("toolbar.original")}
        </span>
      )}

      {/* Indicador dos gestos de toque */}
      {hud && (
        <div className="pointer-events-none absolute inset-x-0 bottom-10 flex justify-center">
          <div
            role="status"
            className="bg-background/80 flex min-w-40 flex-col items-center gap-1.5 rounded-lg border px-4 py-2 shadow-lg backdrop-blur"
          >
            {hud.kind === "profile" ? (
              <>
                <span className="text-sm font-medium">{hud.text}</span>
                {hud.edge && <span className="text-muted-foreground text-[11px]">{t("preview.endOfList")}</span>}
              </>
            ) : (
              <>
                <span className="text-muted-foreground text-[11px] tracking-wider uppercase">
                  {t("preview.opacity")} <span className="text-foreground font-mono">{Math.round(hud.value * 100)}%</span>
                </span>
                <span className="bg-muted h-1 w-32 overflow-hidden rounded-full">
                  <span className="bg-primary block h-full" style={{ width: `${hud.value * 100}%` }} />
                </span>
              </>
            )}
          </div>
        </div>
      )}

      {dragging && (
        <div className="border-primary bg-background/70 text-primary pointer-events-none absolute inset-3 flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed backdrop-blur-sm">
          <Upload className="size-8" />
          <span className="text-lg">{t("preview.drop")}</span>
        </div>
      )}
    </div>
  );
}
