import { useRef, useState, type PointerEvent, type WheelEvent } from "react";

import { engine } from "@/engine/engine";

// Gestos no preview.
// Toque/caneta (celular/tablet):
//   arrastar na horizontal → perfil seguinte (para a esquerda) / anterior (para a direita)
//   arrastar na vertical   → opacidade do efeito, contínua (para cima aumenta)
// Mouse/touchpad:
//   roda (ou rolagem de dois dedos) → perfil seguinte (para baixo) / anterior (para cima)

const EDGE_PX = 24; // ignora toques nas bordas (gesto de voltar do sistema)
const LOCK_PX = 12; // deslocamento até decidir o eixo
const SWIPE_PX = 50; // deslocamento horizontal mínimo para trocar de perfil
const OPACITY_SPAN = 0.6; // fração da altura do preview que vai de 0 a 1
const HUD_MS = 900;
// Roda: um "clique" da roda dá ~100 px; o touchpad manda muitos deltas pequenos, que são somados.
const WHEEL_STEP_PX = 60;   // rolagem acumulada para trocar de perfil
const WHEEL_COOLDOWN_MS = 180; // pausa após trocar: uma rolagem rápida não pula vários perfis
const WHEEL_IDLE_MS = 250;  // sem rolar por este tempo, o acumulado zera

export type GestureHud = { kind: "profile"; text: string; edge: boolean } | { kind: "opacity"; value: number };

type Track = { id: number; x: number; y: number; opacity: number; axis: "x" | "y" | null };

export function usePreviewGestures() {
  const track = useRef<Track | null>(null);
  const [hud, setHud] = useState<GestureHud | null>(null);
  const hudTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const wheel = useRef({ acc: 0, last: 0, lockUntil: 0 });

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
      step(dx < 0 ? 1 : -1);
    }
  };

  const step = (dir: 1 | -1) => {
    const before = engine.getSnapshot().profileId;
    const p = engine.stepProfile(dir);
    if (p) show({ kind: "profile", text: p.name, edge: p.id === before });
  };

  const onWheel = (e: WheelEvent<HTMLElement>) => {
    if (e.ctrlKey || e.metaKey) return; // Ctrl+roda/pinça = zoom do navegador
    const snap = engine.getSnapshot();
    if (!snap.ready || snap.exporting) return;
    const w = wheel.current;
    const now = e.timeStamp;
    if (now - w.last > WHEEL_IDLE_MS) w.acc = 0;
    w.last = now;
    if (now < w.lockUntil) return;
    // Linhas/páginas viram pixels; Shift+roda (horizontal) também vale.
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
    const d = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
    w.acc += d * unit;
    if (Math.abs(w.acc) < WHEEL_STEP_PX) return;
    step(w.acc > 0 ? 1 : -1);
    w.acc = 0;
    w.lockUntil = now + WHEEL_COOLDOWN_MS;
  };

  return {
    hud,
    handlers: {
      onWheel,
      onPointerDown,
      onPointerMove,
      onPointerUp: (e: PointerEvent<HTMLElement>) => end(e, false),
      onPointerCancel: (e: PointerEvent<HTMLElement>) => end(e, true),
    },
  };
}
