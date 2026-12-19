import { useEffect, useRef, useState } from "react";
import { Loader2, Upload } from "lucide-react";

import { engine } from "@/engine/engine";
import { useEngine } from "@/engine/use-engine";
import { cn } from "@/lib/utils";

const CURSOR_IDLE_MS = 2500;

export function Preview() {
  const { ready, comparing, fullscreen } = useEngine();
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [dragging, setDragging] = useState(false);
  const [idle, setIdle] = useState(false);
  const idleTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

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
      className="relative min-h-0 flex-1 overflow-hidden bg-[radial-gradient(ellipse_at_center,oklch(0.2_0.01_150),transparent_70%)] data-[idle=true]:cursor-none [&:fullscreen]:bg-black"
      onPointerMove={nudge}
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
          <Loader2 className="size-4 animate-spin" /> Carregando…
        </div>
      )}

      {comparing && (
        <span className="bg-background/80 absolute top-6 left-6 rounded-md border px-2 py-1 font-mono text-xs tracking-wider uppercase backdrop-blur">
          Original
        </span>
      )}

      {dragging && (
        <div className="border-primary bg-background/70 text-primary pointer-events-none absolute inset-3 flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed backdrop-blur-sm">
          <Upload className="size-8" />
          <span className="text-lg">Solte a foto, o vídeo ou o perfil aqui</span>
        </div>
      )}
    </div>
  );
}
