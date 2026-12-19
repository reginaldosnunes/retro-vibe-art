import { Monitor, Palette, Radio, Settings2, Square, type LucideIcon } from "lucide-react";

import type { MessageKey } from "@/i18n";

import type { OutputKey, ProfileKey } from "./engine";

// label/hint/title são chaves de tradução (src/i18n); opções aceitam chave ou texto literal ("720p").
type Common = { label: MessageKey; hint?: MessageKey };
type Target = { target: "param"; key: ProfileKey } | { target: "output"; key: OutputKey };

export type ControlDef = Common &
  Target &
  (
    | { type: "range"; min?: number; max?: number; step?: number; int?: boolean }
    | { type: "color" }
    | { type: "switch" }
    | { type: "select"; options: [string, MessageKey | (string & {})][]; int?: boolean }
  );

export interface ControlGroup {
  id: string;
  title: MessageKey;
  icon: LucideIcon;
  defaultOpen: boolean;
  controls: ControlDef[];
}

const p = (key: ProfileKey) => ({ target: "param" as const, key });
const o = (key: OutputKey) => ({ target: "output" as const, key });

export const CONTROL_GROUPS: ControlGroup[] = [
  {
    id: "color",
    title: "group.color",
    icon: Palette,
    defaultOpen: true,
    controls: [
      { ...p("fontColor"), label: "ctl.fontColor", type: "color" },
      { ...p("backgroundColor"), label: "ctl.backgroundColor", type: "color" },
      { ...p("saturationColor"), label: "ctl.saturationColor", type: "range" },
      { ...p("chromaColor"), label: "ctl.chromaColor", type: "range", hint: "ctl.chromaColor.hint" },
      { ...p("contrast"), label: "ctl.contrast", type: "range" },
      { ...p("brightness"), label: "ctl.brightness", type: "range" },
      { ...o("originalColors"), label: "ctl.originalColors", type: "switch", hint: "ctl.originalColors.hint" },
    ],
  },
  {
    id: "screen",
    title: "group.screen",
    icon: Monitor,
    defaultOpen: true,
    controls: [
      {
        ...p("rasterization"),
        label: "ctl.rasterization",
        type: "select",
        int: true,
        options: [["0", "ctl.rasterization.0"], ["1", "ctl.rasterization.1"], ["2", "ctl.rasterization.2"], ["3", "ctl.rasterization.3"], ["4", "ctl.rasterization.4"]],
      },
      {
        ...o("virtualLines"),
        label: "ctl.virtualLines",
        type: "range",
        min: 120,
        max: 1440,
        step: 10,
        int: true,
        hint: "ctl.virtualLines.hint",
      },
      { ...o("pixelated"), label: "ctl.pixelated", type: "switch" },
      { ...p("screenCurvature"), label: "ctl.screenCurvature", type: "range" },
      { ...p("bloom"), label: "ctl.bloom", type: "range" },
      { ...p("rgbShift"), label: "ctl.rgbShift", type: "range" },
      { ...p("burnIn"), label: "ctl.burnIn", type: "range", hint: "ctl.burnIn.hint" },
      { ...p("ambientLight"), label: "ctl.ambientLight", type: "range" },
    ],
  },
  {
    id: "noise",
    title: "group.noise",
    icon: Radio,
    defaultOpen: true,
    controls: [
      { ...p("staticNoise"), label: "ctl.staticNoise", type: "range" },
      { ...p("jitter"), label: "ctl.jitter", type: "range" },
      { ...p("flickering"), label: "ctl.flickering", type: "range" },
      { ...p("horizontalSync"), label: "ctl.horizontalSync", type: "range" },
      { ...p("glowingLine"), label: "ctl.glowingLine", type: "range" },
    ],
  },
  {
    id: "frame",
    title: "group.frame",
    icon: Square,
    defaultOpen: false,
    controls: [
      { ...p("frameSize"), label: "ctl.frameSize", type: "range" },
      { ...p("screenRadius"), label: "ctl.screenRadius", type: "range" },
      { ...p("frameColor"), label: "ctl.frameColor", type: "color" },
      { ...p("frameShininess"), label: "ctl.frameShininess", type: "range" },
    ],
  },
  {
    id: "output",
    title: "group.output",
    icon: Settings2,
    defaultOpen: false,
    controls: [
      {
        ...o("outputSize"),
        label: "ctl.outputSize",
        type: "select",
        int: true,
        options: [["720", "720p"], ["1080", "1080p"], ["1440", "1440p"], ["2160", "2160p"], ["0", "ctl.outputSize.0"]],
      },
      {
        ...o("effectsFps"),
        label: "ctl.effectsFps",
        type: "select",
        int: true,
        options: [["20", "ctl.effectsFps.20"], ["30", "30 Hz"], ["60", "60 Hz"]],
      },
      {
        ...o("fullscreenRes"),
        label: "ctl.fullscreenRes",
        type: "select",
        options: [["screen", "ctl.fullscreenRes.screen"], ["output", "ctl.fullscreenRes.output"]],
      },
    ],
  },
];
