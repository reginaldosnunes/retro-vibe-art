// Página de renderização headless: expõe window.retroRender() para a CLI/MCP.
// Usa exatamente o mesmo CRTRenderer e as mesmas fórmulas do app, então a saída é idêntica.
import { CRTRenderer } from "@/lib/crt/renderer.js";
import { OUTPUT_DEFAULTS, PROFILE_KEYS, computeState, normalizeProfile } from "@/lib/crt/settings.js";

type ProfileEntry = { id: string; name: string; group: string; profile: Record<string, unknown> };

export type RenderRequest = {
  /** Imagem como data URL (ou URL acessível pela página). */
  image: string;
  /** Nome de um perfil embutido ou um perfil no formato do cool-retro-term. */
  profile?: string | Record<string, unknown>;
  /** Ajustes que sobrescrevem chaves do perfil (ex.: { bloom: 0.8 }). */
  params?: Record<string, unknown>;
  /** virtualLines, pixelated, originalColors, effectsFps, outputSize, effectOpacity. */
  output?: Partial<typeof OUTPUT_DEFAULTS>;
  /** Tempo em segundos (ruído, flicker, jitter): fixo = resultado reproduzível. */
  time?: number;
  /** "image/png" (padrão), "image/jpeg" ou "image/webp". */
  format?: string;
  quality?: number;
};

export type RenderResult = { dataUrl: string; width: number; height: number; profile: string };

declare global {
  interface Window {
    retroReady: Promise<void>;
    retroRender: (req: RenderRequest) => Promise<RenderResult>;
    retroProfiles: () => Promise<{ name: string; group: string }[]>;
  }
}

const canvas = document.getElementById("crt") as HTMLCanvasElement;
const renderer = new CRTRenderer(canvas);
let profiles: ProfileEntry[] = [];

window.retroReady = (async () => {
  await renderer.loadNoise("assets/allNoise512.png");
  profiles = await (await fetch("profiles/profiles.json")).json();
})();

window.retroProfiles = async () => {
  await window.retroReady;
  return profiles.map(({ name, group }) => ({ name, group }));
};

function resolveProfile(p: RenderRequest["profile"]) {
  if (p && typeof p === "object") {
    // Aceita tanto o perfil "cru" quanto uma entrada { name, profile }.
    const raw = (p.profile && typeof p.profile === "object" ? p.profile : p) as Record<string, unknown>;
    return { name: String(p.name ?? "custom"), raw };
  }
  const wanted = (p ?? profiles[0].name).trim().toLowerCase();
  const found = profiles.find((e) => e.name.toLowerCase() === wanted);
  if (!found) throw new Error(`Unknown profile "${p}". Run "retro-vibe-art profiles" to list them.`);
  return { name: found.name, raw: found.profile };
}

async function loadImage(src: string) {
  const img = new Image();
  img.decoding = "async";
  img.src = src;
  await img.decode();
  return img;
}

/** Mesmo cálculo de Engine.resizeOutput (sem o caso de tela cheia). */
function outputSize(w: number, h: number, target: number) {
  let scale = target > 0 ? target / Math.min(w, h) : 1;
  scale = Math.min(scale, 4096 / Math.max(w, h));
  const even = (v: number) => Math.max(2, Math.round(v / 2) * 2);
  return [even(w * scale), even(h * scale)] as const;
}

window.retroRender = async (req) => {
  await window.retroReady;
  const { name, raw } = resolveProfile(req.profile);
  const overrides = Object.fromEntries(Object.entries(req.params ?? {}).filter(([k]) => PROFILE_KEYS.includes(k)));
  const params = normalizeProfile({ ...raw, ...overrides });
  const output = { ...OUTPUT_DEFAULTS, ...req.output };

  const img = await loadImage(req.image);
  const [w, h] = outputSize(img.naturalWidth, img.naturalHeight, output.outputSize);
  renderer.setSize(w, h);
  renderer.uploadSource(img);
  renderer.resetBurnIn();

  const fps = output.effectsFps || OUTPUT_DEFAULTS.effectsFps;
  const t = Math.floor((req.time ?? 0) * fps) / fps;
  renderer.render(computeState(params, output, w, h), t, true);

  const format = req.format ?? "image/png";
  return { dataUrl: canvas.toDataURL(format, req.quality), width: w, height: h, profile: name };
};
