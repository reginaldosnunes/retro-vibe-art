import { Monitor, Palette, Radio, Settings2, Square, type LucideIcon } from "lucide-react";

import type { OutputKey, ProfileKey } from "./engine";

type Common = { label: string; hint?: string };
type Target = { target: "param"; key: ProfileKey } | { target: "output"; key: OutputKey };

export type ControlDef = Common &
  Target &
  (
    | { type: "range"; min?: number; max?: number; step?: number; int?: boolean }
    | { type: "color" }
    | { type: "switch" }
    | { type: "select"; options: [string, string][]; int?: boolean }
  );

export interface ControlGroup {
  id: string;
  title: string;
  icon: LucideIcon;
  defaultOpen: boolean;
  controls: ControlDef[];
}

const p = (key: ProfileKey) => ({ target: "param" as const, key });
const o = (key: OutputKey) => ({ target: "output" as const, key });

export const CONTROL_GROUPS: ControlGroup[] = [
  {
    id: "color",
    title: "Cor",
    icon: Palette,
    defaultOpen: true,
    controls: [
      { ...p("fontColor"), label: "Fósforo", type: "color" },
      { ...p("backgroundColor"), label: "Fundo", type: "color" },
      { ...p("saturationColor"), label: "Saturação", type: "range" },
      { ...p("chromaColor"), label: "Chroma", type: "range", hint: "Quanto da cor original sobrevive ao fósforo" },
      { ...p("contrast"), label: "Contraste", type: "range" },
      { ...p("brightness"), label: "Brilho", type: "range" },
      { ...o("originalColors"), label: "Cores originais", type: "switch", hint: "Ignora a conversão para a cor do fósforo" },
    ],
  },
  {
    id: "screen",
    title: "Tela",
    icon: Monitor,
    defaultOpen: true,
    controls: [
      {
        ...p("rasterization"),
        label: "Rasterização",
        type: "select",
        int: true,
        options: [["0", "Nenhuma"], ["1", "Scanlines"], ["2", "Pixel"], ["3", "Subpixel"], ["4", "Moderna"]],
      },
      {
        ...o("virtualLines"),
        label: "Linhas virtuais",
        type: "range",
        min: 120,
        max: 1440,
        step: 10,
        int: true,
        hint: "Resolução da tela simulada; define a densidade das scanlines",
      },
      { ...o("pixelated"), label: "Pixelado", type: "switch" },
      { ...p("screenCurvature"), label: "Curvatura", type: "range" },
      { ...p("bloom"), label: "Bloom", type: "range" },
      { ...p("rgbShift"), label: "Aberração RGB", type: "range" },
      { ...p("burnIn"), label: "Burn-in", type: "range", hint: "Rastro de fósforo em movimento" },
      { ...p("ambientLight"), label: "Luz ambiente", type: "range" },
    ],
  },
  {
    id: "noise",
    title: "Ruído e instabilidade",
    icon: Radio,
    defaultOpen: true,
    controls: [
      { ...p("staticNoise"), label: "Ruído estático", type: "range" },
      { ...p("jitter"), label: "Jitter", type: "range" },
      { ...p("flickering"), label: "Flicker", type: "range" },
      { ...p("horizontalSync"), label: "Sync horizontal", type: "range" },
      { ...p("glowingLine"), label: "Linha de varredura", type: "range" },
    ],
  },
  {
    id: "frame",
    title: "Moldura",
    icon: Square,
    defaultOpen: false,
    controls: [
      { ...p("frameSize"), label: "Tamanho", type: "range" },
      { ...p("screenRadius"), label: "Raio da tela", type: "range" },
      { ...p("frameColor"), label: "Cor", type: "color" },
      { ...p("frameShininess"), label: "Brilho", type: "range" },
    ],
  },
  {
    id: "output",
    title: "Saída",
    icon: Settings2,
    defaultOpen: false,
    controls: [
      {
        ...o("outputSize"),
        label: "Resolução",
        type: "select",
        int: true,
        options: [["720", "720p"], ["1080", "1080p"], ["1440", "1440p"], ["2160", "2160p"], ["0", "Original"]],
      },
      {
        ...o("effectsFps"),
        label: "Taxa dos efeitos",
        type: "select",
        int: true,
        options: [["20", "20 Hz (como no app)"], ["30", "30 Hz"], ["60", "60 Hz"]],
      },
      {
        ...o("fullscreenRes"),
        label: "Tela cheia",
        type: "select",
        options: [["screen", "Resolução da tela"], ["output", "Resolução de saída"]],
      },
    ],
  },
];
