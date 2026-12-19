import { useEffect, useState, type KeyboardEvent, type RefObject } from "react";

import type { PadButton } from "@/emulators";
import { engine } from "@/engine/engine";

// Teclado → controle 1. Só vale com o preview focado (clicar na tela), então
// setas e Enter continuam funcionando normalmente no painel lateral.
export const KEY_MAP: Record<string, PadButton> = {
  ArrowUp: "up",
  ArrowDown: "down",
  ArrowLeft: "left",
  ArrowRight: "right",
  KeyX: "a",
  KeyZ: "b",
  Enter: "start",
  ShiftLeft: "select",
  ShiftRight: "select",
};

// Gamepad no layout "standard": A do NES à direita (leste), B embaixo (sul), como no RetroArch.
const PAD_BUTTONS: [number, PadButton][] = [
  [12, "up"],
  [13, "down"],
  [14, "left"],
  [15, "right"],
  [1, "a"],
  [3, "a"],
  [0, "b"],
  [2, "b"],
  [9, "start"],
  [8, "select"],
];
const STICK_DEADZONE = 0.5;

function readGamepad(): Set<PadButton> {
  const down = new Set<PadButton>();
  const pad = [...(navigator.getGamepads?.() ?? [])].find((g) => g?.connected);
  if (!pad) return down;
  for (const [i, b] of PAD_BUTTONS) if (pad.buttons[i]?.pressed) down.add(b);
  const [x = 0, y = 0] = pad.axes;
  if (x < -STICK_DEADZONE) down.add("left");
  if (x > STICK_DEADZONE) down.add("right");
  if (y < -STICK_DEADZONE) down.add("up");
  if (y > STICK_DEADZONE) down.add("down");
  return down;
}

/** Entrada do emulador: teclado no elemento focado e gamepad por polling. */
export function useEmulatorInput(active: boolean, targetRef: RefObject<HTMLElement | null>) {
  const [focused, setFocused] = useState(false);

  // Ao ligar o emulador, já foca a tela para jogar.
  useEffect(() => {
    const el = targetRef.current;
    if (!active || !el) return;
    el.focus();
    // O evento focus pode não disparar se a janela não estiver em primeiro plano.
    setFocused(document.activeElement === el);
  }, [active, targetRef]);

  // Gamepad: o navegador avisa (gamepadconnected) no primeiro botão pressionado;
  // só então começa o polling, e ele para quando não há mais controles.
  useEffect(() => {
    if (!active) return;
    let raf = 0;
    let prev = new Set<PadButton>();
    const poll = () => {
      raf = requestAnimationFrame(poll);
      const now = readGamepad();
      for (const b of now) if (!prev.has(b)) engine.emuButton(b, true);
      for (const b of prev) if (!now.has(b)) engine.emuButton(b, false);
      prev = now;
    };
    const startPolling = () => {
      if (!raf) raf = requestAnimationFrame(poll);
    };
    const onDisconnected = () => {
      if ([...(navigator.getGamepads?.() ?? [])].some((g) => g?.connected)) return;
      cancelAnimationFrame(raf);
      raf = 0;
      for (const b of prev) engine.emuButton(b, false);
      prev = new Set();
    };
    window.addEventListener("gamepadconnected", startPolling);
    window.addEventListener("gamepaddisconnected", onDisconnected);
    if ([...(navigator.getGamepads?.() ?? [])].some((g) => g?.connected)) startPolling();
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("gamepadconnected", startPolling);
      window.removeEventListener("gamepaddisconnected", onDisconnected);
    };
  }, [active]);

  const key = (down: boolean) => (e: KeyboardEvent<HTMLElement>) => {
    if (!active || e.ctrlKey || e.metaKey || e.altKey) return;
    if (down && e.code === "Escape") {
      e.currentTarget.blur(); // devolve o teclado ao app
      return;
    }
    const button = KEY_MAP[e.code];
    if (!button) return; // Espaço, F e R seguem para os atalhos do app
    e.preventDefault();
    e.stopPropagation();
    if (!e.repeat) engine.emuButton(button, down);
  };

  return {
    focused: active && focused,
    handlers: active
      ? {
          tabIndex: 0,
          onKeyDown: key(true),
          onKeyUp: key(false),
          onFocus: () => setFocused(true),
          onBlur: () => {
            setFocused(false);
            engine.emuReleaseAll();
          },
        }
      : {},
  };
}
