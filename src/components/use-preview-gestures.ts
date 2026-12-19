import { useRef, useState, type PointerEvent } from "react";

import { engine } from "@/engine/engine";

// Gestos de toque no preview (celular/tablet):
//   arrastar na horizontal → perfil seguinte (para a esquerda) / anterior (para a direita)
//   arrastar na vertical   → opacidade do efeito, contínua (para cima aumenta)
// Só reage a toque/caneta: com o mouse nada muda.

const EDGE_PX = 24; // ignora toques nas bordas (gesto de voltar do sistema)
const LOCK_PX = 12; // deslocamento até decidir o eixo
const SWIPE_PX = 50; // deslocamento horizontal mínimo para trocar de perfil
const OPACITY_SPAN = 0.6; // fração da altura do preview que vai de 0 a 1
const HUD_MS = 900;

export type GestureHud = { kind: "profile"; text: string; edge: boolean } | { kind: "opacity"; value: number };

type Track = { id: number; x: number; y: number; opacity: number; axis: "x" | "y" | null };

export function usePreviewGestures() {
  const track = useRef<Track | null>(null);
  const [hud, setHud] = useState<GestureHud | null>(null);
  const hudTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const show = (h: GestureHud, persist = false) => {
    setHud(h);
    clearTimeout(hudTimer.current);
    if (!persist) hudTimer.current = setTimeout(() => setHud(null), HUD_MS);
  };

  const onPointerDown = (e: PointerEvent<HTMLElement>) => {
    if (e.pointerType === "mouse") return;
    if (track.current) {
      track.current = null; // segundo dedo: cancela
      return;
    }
    if (e.clientX < EDGE_PX || e.clientX > window.innerWidth - EDGE_PX) return;
    if (!engine.getSnapshot().ready || engine.getSnapshot().exporting) return;
    track.current = { id: e.pointerId, x: e.clientX, y: e.clientY, opacity: engine.getSnapshot().output.effectOpacity, axis: null };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: PointerEvent<HTMLElement>) => {
    const t = track.current;
    if (!t || t.id !== e.pointerId) return;
    const dx = e.clientX - t.x;
    const dy = e.clientY - t.y;
    if (!t.axis) {
      if (Math.hypot(dx, dy) < LOCK_PX) return;
      t.axis = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
    }
    if (t.axis === "y") {
      const span = e.currentTarget.clientHeight * OPACITY_SPAN;
      const v = Math.round(Math.min(1, Math.max(0, t.opacity - dy / span)) * 100) / 100;
      if (v !== engine.getSnapshot().output.effectOpacity) engine.setOutput("effectOpacity", v);
      show({ kind: "opacity", value: v }, true);
    }
  };

  const end = (e: PointerEvent<HTMLElement>, cancelled: boolean) => {
    const t = track.current;
    if (!t || t.id !== e.pointerId) return;
    track.current = null;
    const dx = e.clientX - t.x;
    if (t.axis === "y") {
      show({ kind: "opacity", value: engine.getSnapshot().output.effectOpacity });
    } else if (!cancelled && t.axis === "x" && Math.abs(dx) >= SWIPE_PX) {
      const before = engine.getSnapshot().profileId;
      const p = engine.stepProfile(dx < 0 ? 1 : -1);
      if (p) show({ kind: "profile", text: p.name, edge: p.id === before });
    }
  };

  return {
    hud,
    handlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp: (e: PointerEvent<HTMLElement>) => end(e, false),
      onPointerCancel: (e: PointerEvent<HTMLElement>) => end(e, true),
    },
  };
}
