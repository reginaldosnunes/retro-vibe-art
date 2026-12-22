// Núcleo imperativo: fonte de mídia, loop de renderização, exportação e tela cheia.
// A UI (React) só lê o snapshot via subscribe/getSnapshot e chama os métodos públicos.
import { toast } from "sonner";

import { systemForFile, type EmulatorAdapter, type PadButton } from "@/emulators";
import type { EmulatorSystem } from "@/emulators/types";
import { t, type MessageKey, type Vars } from "@/i18n";
import { CRTRenderer } from "@/lib/crt/renderer.js";
import { AutoCrop, type CropRect } from "./autocrop";
import { MAX_LOGO_BYTES, VideoLogo } from "./logo";
import {
  OUTPUT_DEFAULTS,
  PROFILE_DEFAULTS,
  computeState,
  normalizeProfile,
  toCrtProfile,
} from "@/lib/crt/settings.js";

export type Profile = typeof PROFILE_DEFAULTS;
export type ProfileKey = keyof Profile;
export type FullscreenRes = "screen" | "output";
export type OutputOptions = typeof OUTPUT_DEFAULTS & typeof PREF_DEFAULTS;
export type OutputKey = keyof OutputOptions;

export interface ProfileEntry {
  id: string;
  name: string;
  group: string;
  profile: Record<string, unknown>;
}

/** CaptureController (Chrome/Edge 109+), ainda fora dos tipos do TypeScript. */
interface CaptureControllerLike {
  setFocusBehavior(b: "focus-captured-surface" | "no-focus-change"): void;
}

type SourceEl = HTMLImageElement | HTMLVideoElement | HTMLCanvasElement;
interface Source {
  kind: "image" | "video" | "camera" | "screen" | "emulator";
  el: SourceEl;
  url?: string;
  w: number;
  h: number;
  name: string;
  audio?: { ctx: AudioContext; dest: MediaStreamAudioDestinationNode };
  stream?: MediaStream; // câmera ou captura de aba
  emu?: EmulatorAdapter; // emulador
}

export interface CameraDevice {
  deviceId: string;
  label: string;
}

export interface EngineState {
  ready: boolean;
  profiles: ProfileEntry[];
  profileId: string | null;
  params: Profile;
  output: OutputOptions;
  animate: boolean;
  source: { kind: Source["kind"]; name: string; width: number; height: number; system?: string } | null;
  cameras: CameraDevice[];
  /** Início da gravação ao vivo (câmera/emulador, performance.now), para o contador. */
  recordingSince: number | null;
  playing: boolean;
  currentTime: number;
  duration: number;
  exporting: boolean;
  progress: number | null;
  canvasSize: { width: number; height: number };
  fullscreen: boolean;
  comparing: boolean;
  /** A logo do vídeo é uma imagem escolhida pelo usuário (e não a padrão). */
  customLogo: boolean;
  /** Proporção forçada ("4:3", "2.39:1"…) ou "auto" (a da mídia). Vale para qualquer fonte. */
  aspect: string;
  /** Mensagem traduzível (key + vars) ou texto pronto (erros vindos do navegador). */
  status: EngineStatus;
}

export type EngineStatus = { key?: MessageKey; vars?: Vars; text?: string; error: boolean };

/** Texto da mensagem de status no idioma atual. */
export const statusText = (s: EngineStatus) => (s.key ? t(s.key, s.vars) : (s.text ?? ""));

const IMPORTED_KEY = "retrovibe.importedProfiles";
const PREFS_KEY = "retrovibe.prefs";
// Preferências de uso (não fazem parte do perfil), lembradas entre sessões.
const PREF_DEFAULTS = {
  fullscreenRes: "screen" as FullscreenRes,
  loop: true,
  cameraId: "",          // "" = câmera padrão do sistema
  cameraMirror: true,    // espelhar a câmera (como um espelho/selfie)
  cameraMic: false,      // incluir o microfone na gravação da câmera
  videoLogo: true,       // logo de emissora no canto do vídeo
  screenAutoCrop: true,  // cortar as faixas pretas da captura de tela
};
const PREF_KEYS = Object.keys(PREF_DEFAULTS) as (keyof typeof PREF_DEFAULTS)[];
const LOOP_EXPORT_SECONDS = 6;
const EXPORT_FPS = 30;

function loadPrefs(): typeof PREF_DEFAULTS {
  try {
    const saved = JSON.parse(localStorage.getItem(PREFS_KEY) || "{}");
    const prefs = { ...PREF_DEFAULTS } as Record<string, unknown>;
    for (const k of PREF_KEYS) {
      if (typeof saved[k] === typeof PREF_DEFAULTS[k]) prefs[k] = saved[k];
    }
    return prefs as typeof PREF_DEFAULTS;
  } catch {
    return { ...PREF_DEFAULTS };
  }
}

function loadImported(): ProfileEntry[] {
  try {
    return JSON.parse(localStorage.getItem(IMPORTED_KEY) || "[]");
  } catch {
    return [];
  }
}

export const fmtTime = (s: number) => {
  if (!Number.isFinite(s)) return "--:--";
  return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
};

const slug = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[^\w]+/g, "-").replace(/^-|-$/g, "");

function download(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

function makeTestPattern(): Source {
  const c = document.createElement("canvas");
  c.width = 1280;
  c.height = 720;
  const g = c.getContext("2d")!;
  const bars = ["#c0c0c0", "#c0c000", "#00c0c0", "#00c000", "#c000c0", "#c00000", "#0000c0"];
  bars.forEach((col, i) => {
    g.fillStyle = col;
    g.fillRect((i * c.width) / 7, 0, c.width / 7 + 1, c.height * 0.62);
  });
  const grad = g.createLinearGradient(0, 0, c.width, 0);
  grad.addColorStop(0, "#000");
  grad.addColorStop(1, "#fff");
  g.fillStyle = grad;
  g.fillRect(0, c.height * 0.62, c.width, c.height * 0.12);
  g.fillStyle = "#111";
  g.fillRect(0, c.height * 0.74, c.width, c.height * 0.26);
  g.fillStyle = "#fff";
  g.font = "bold 84px monospace";
  g.textAlign = "center";
  g.fillText("RETRO VIBE ART", c.width / 2, c.height * 0.9);
  g.strokeStyle = "#fff";
  g.lineWidth = 4;
  g.beginPath();
  g.arc(c.width / 2, c.height * 0.31, 150, 0, Math.PI * 2);
  g.stroke();
  return { kind: "image", el: c, w: c.width, h: c.height, name: "padrao-de-teste" };
}

/** Proporções da lista (largura:altura). Outros valores entram como personalizados. */
export const ASPECT_PRESETS = ["4:3", "16:9", "16:10", "1:1", "5:4", "3:2", "21:9", "2.39:1", "9:16", "3:4", "4:5"];

/** "16:9", "2.39:1" ou "1.85" → largura/altura; null se inválido ou "auto". */
export function parseAspect(value: string): number | null {
  const m = /^\s*(\d+(?:[.,]\d+)?)\s*(?:[:/x×]\s*(\d+(?:[.,]\d+)?))?\s*$/i.exec(value);
  if (!m) return null;
  const w = parseFloat(m[1].replace(",", "."));
  const h = m[2] ? parseFloat(m[2].replace(",", ".")) : 1;
  const r = w / h;
  return Number.isFinite(r) && r >= 0.1 && r <= 10 ? r : null;
}

const sizeOf = ({ w, h }: { w: number; h: number }) => ({ width: w, height: h });

function cameraErrorMessage(e: unknown) {
  switch ((e as DOMException)?.name) {
    case "NotAllowedError":
    case "SecurityError":
      return t("msg.cameraDenied");
    case "NotFoundError":
    case "OverconstrainedError":
      return t("msg.deviceNotFound");
    case "NotReadableError":
      return t("msg.deviceBusy");
    default:
      return e instanceof Error ? e.message : String(e);
  }
}

function pickMime() {
  const candidates = [
    "video/mp4;codecs=avc1.640028,mp4a.40.2",
    "video/mp4;codecs=avc1,mp4a.40.2",
    "video/mp4",
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm",
  ];
  return candidates.find((m) => MediaRecorder.isTypeSupported(m)) || "";
}

export class Engine {
  private state: EngineState = {
    ready: false,
    profiles: [],
    profileId: null,
    params: { ...PROFILE_DEFAULTS },
    output: { ...OUTPUT_DEFAULTS, ...loadPrefs() },
    animate: true,
    source: null,
    playing: false,
    currentTime: 0,
    duration: 0,
    exporting: false,
    progress: null,
    cameras: [],
    recordingSince: null,
    canvasSize: { width: 0, height: 0 },
    fullscreen: false,
    comparing: false,
    customLogo: false,
    aspect: "auto",
    status: { key: "msg.loading", error: false },
  };
  private listeners = new Set<() => void>();

  private canvas: HTMLCanvasElement | null = null;
  private container: HTMLElement | null = null;
  private renderer: CRTRenderer | null = null;
  private source: Source | null = null;
  private initPromise: Promise<void> | null = null;
  private raf = 0;
  private dirty = true;
  private lastTime = -1;
  private lastTimelineEmit = 0;
  private videoFrameReady = false;
  private logo = new VideoLogo();
  private autoCrop = new AutoCrop();
  private stopRecording: (() => void) | null = null;
  private pauseClock = { wall: 0 };
  /** Linhas virtuais antes do emulador ajustá-las à resolução do console. */
  private emuLines: { before: number; native: number } | null = null;

  // ---------------------------------------------------------------- store
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getSnapshot = () => this.state;

  private set(patch: Partial<EngineState>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((l) => l());
  }

  private setStatus(key: MessageKey, vars?: Vars) {
    this.set({ status: { key, vars, error: false } });
  }

  /** Texto sem tradução (ex.: nome do arquivo e dimensões). */
  private setStatusText(text: string, error = false) {
    this.set({ status: { text, error } });
  }

  private fail(e: unknown, prefix = "") {
    console.error(e);
    const msg = prefix + (e instanceof Error ? e.message : String(e));
    this.setStatusText(msg, true);
    toast.error(msg);
  }

  // ---------------------------------------------------------------- ciclo de vida
  /** Liga o motor a um canvas e ao elemento que vai para tela cheia. Retorna a função de limpeza. */
  attach(canvas: HTMLCanvasElement, container: HTMLElement) {
    this.container = container;
    if (this.canvas !== canvas) {
      this.canvas = canvas;
      try {
        this.renderer = new CRTRenderer(canvas);
      } catch (e) {
        this.fail(e);
        return () => {};
      }
      this.initPromise = null;
    }
    this.initPromise ??= this.init();

    const onFullscreen = () => {
      this.set({ fullscreen: this.isFullscreen() });
      this.resizeOutput();
    };
    const onResize = () => this.isFullscreen() && this.resizeOutput();
    const onDeviceChange = () => this.refreshCameras();
    navigator.mediaDevices?.addEventListener("devicechange", onDeviceChange);
    document.addEventListener("fullscreenchange", onFullscreen);
    window.addEventListener("resize", onResize);

    const tick = () => {
      this.raf = requestAnimationFrame(tick);
      this.renderFrame(false);
    };
    this.raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(this.raf);
      document.removeEventListener("fullscreenchange", onFullscreen);
      window.removeEventListener("resize", onResize);
      navigator.mediaDevices?.removeEventListener("devicechange", onDeviceChange);
    };
  }

  private async init() {
    try {
      await this.renderer!.loadNoise("assets/allNoise512.png");
      await this.logo.init();
      this.set({ customLogo: this.logo.custom });
      const builtin: ProfileEntry[] = await (await fetch("profiles/profiles.json")).json();
      this.set({ profiles: [...builtin, ...loadImported()] });
      this.selectProfile(this.state.profiles[0].id);
      this.setSource(makeTestPattern());
      this.set({ ready: true });
      this.setStatus("msg.start");
    } catch (e) {
      this.fail(e);
    }
  }

  // ---------------------------------------------------------------- perfis e parâmetros
  selectProfile(id: string) {
    const p = this.state.profiles.find((x) => x.id === id) ?? this.state.profiles[0];
    if (!p) return;
    this.set({ profileId: p.id, params: normalizeProfile(p.profile) });
    this.renderer?.resetBurnIn();
    this.dirty = true;
  }

  /** Perfis na ordem em que aparecem na lista (agrupados, na ordem de chegada dos grupos). */
  orderedProfiles(): ProfileEntry[] {
    const groups = new Map<string, ProfileEntry[]>();
    for (const p of this.state.profiles) {
      if (!groups.has(p.group)) groups.set(p.group, []);
      groups.get(p.group)!.push(p);
    }
    return [...groups.values()].flat();
  }

  /** Vai para o perfil seguinte/anterior da lista; para nas pontas. Retorna o perfil atual. */
  stepProfile(dir: 1 | -1): ProfileEntry | undefined {
    const ordered = this.orderedProfiles();
    const i = ordered.findIndex((p) => p.id === this.state.profileId);
    const next = ordered[i + dir];
    if (next && !this.state.exporting) this.selectProfile(next.id);
    return next ?? ordered[i];
  }

  resetProfile() {
    if (this.state.profileId) this.selectProfile(this.state.profileId);
  }

  setParam<K extends ProfileKey>(key: K, value: Profile[K]) {
    this.set({ params: { ...this.state.params, [key]: value } });
    if (key === "burnIn") this.renderer?.resetBurnIn();
    this.dirty = true;
  }

  setOutput<K extends OutputKey>(key: K, value: OutputOptions[K]) {
    const output = { ...this.state.output, [key]: value };
    this.set({ output });
    if (key === "outputSize" || key === "fullscreenRes") this.resizeOutput();
    if (key === "loop" && this.source?.kind === "video") (this.source.el as HTMLVideoElement).loop = !!value;
    if (key === "cameraMirror") this.renderer?.setMirror(this.source?.kind === "camera" && !!value);
    if (key === "cameraId" && this.source?.kind === "camera") this.openCamera();
    if (key === "videoLogo") this.refreshLogo();
    if (key === "screenAutoCrop") {
      this.autoCrop.reset();
      this.refreshCrop();
    }
    if ((PREF_KEYS as string[]).includes(key)) {
      localStorage.setItem(PREFS_KEY, JSON.stringify(Object.fromEntries(PREF_KEYS.map((k) => [k, output[k]]))));
    }
    this.dirty = true;
  }

  setAnimate(on: boolean) {
    this.set({ animate: on });
    this.dirty = true;
  }

  setComparing(on: boolean) {
    if (this.state.comparing === on) return;
    this.set({ comparing: on });
    this.dirty = true;
  }

  importProfiles(data: unknown, fileName: string) {
    const list = Array.isArray(data) ? data : [data];
    const imported = loadImported();
    let lastId: string | null = null;
    for (const raw of list as Record<string, unknown>[]) {
      if (!raw || typeof raw !== "object") continue;
      const obj = (raw.profile && typeof raw.profile === "object" ? raw.profile : raw) as Record<string, unknown>;
      const name = String(raw.name || obj.name || fileName.replace(/\.json$/i, ""));
      const entry: ProfileEntry = { id: "imported:" + name, name, group: "Importados", profile: obj };
      const i = imported.findIndex((x) => x.id === entry.id);
      if (i >= 0) imported[i] = entry;
      else imported.push(entry);
      lastId = entry.id;
    }
    if (!lastId) throw new Error(t("msg.noValidProfile", { file: fileName }));
    this.storeImported(imported);
    this.selectProfile(lastId);
    toast.success(
      list.length > 1 ? t("msg.profilesImported", { count: list.length }) : t("msg.profileImported", { name: lastId.slice(9) }),
    );
  }

  /** Grava os importados no localStorage e atualiza a lista do seletor. */
  private storeImported(list: ProfileEntry[]) {
    localStorage.setItem(IMPORTED_KEY, JSON.stringify(list));
    this.set({ profiles: this.state.profiles.filter((p) => p.group !== "Importados").concat(list) });
  }

  isImported(id: string | null) {
    return !!id && this.state.profiles.some((p) => p.id === id && p.group === "Importados");
  }

  /** Exclui um perfil importado deste navegador, com "Desfazer" no aviso. */
  deleteImported(id: string) {
    const list = loadImported();
    const index = list.findIndex((p) => p.id === id);
    if (index < 0) return;
    const [removed] = list.splice(index, 1);

    // Se era o selecionado, passa para o vizinho na lista (o anterior, ou o seguinte).
    let nextId: string | null = null;
    if (this.state.profileId === id) {
      const ordered = this.orderedProfiles();
      const j = ordered.findIndex((p) => p.id === id);
      nextId = (ordered[j - 1] ?? ordered[j + 1])?.id ?? null;
    }
    this.storeImported(list);
    if (nextId) this.selectProfile(nextId);

    toast.success(t("msg.profileDeleted", { name: removed.name }), {
      action: {
        label: t("msg.undo"),
        onClick: () => {
          const current = loadImported().filter((p) => p.id !== removed.id);
          current.splice(Math.min(index, current.length), 0, removed);
          this.storeImported(current);
          this.selectProfile(removed.id);
        },
      },
    });
  }

  /** Baixa todos os importados num único .json (reimportável por "Importar perfis" ou arrastando). */
  exportImported() {
    const list = loadImported();
    if (!list.length) {
      toast.info(t("msg.nothingToExport"));
      return;
    }
    const data = list.map((p) => ({ name: p.name, profile: p.profile }));
    download(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }), "retro-vibe-art-perfis.json");
    toast.success(list.length > 1 ? t("msg.profilesExported", { count: list.length }) : t("msg.profileExported"));
  }

  /** Baixa o perfil atual (compatível com o cool-retro-term) e o adiciona aos importados. */
  saveProfile(name: string) {
    const data = toCrtProfile(this.state.params, name);
    download(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }), slug(name) + ".json");
    this.importProfiles(data, name + ".json");
  }

  currentProfileName() {
    return this.state.profiles.find((p) => p.id === this.state.profileId)?.name ?? "Perfil";
  }

  // ---------------------------------------------------------------- logo do vídeo
  /**
   * Quadro a enviar para a GPU: recortado (proporção ou faixas pretas) e, no vídeo
   * (arquivo ou captura de tela) com a logo ligada, com a logo por cima.
   */
  private frameSource(src: Source, el: SourceEl = src.el): SourceEl | CanvasImageSource {
    const frame = this.cropFrame(el, this.cropRect(src));
    if ((src.kind !== "video" && src.kind !== "screen") || !this.state.output.videoLogo) return frame;
    const { w, h } = this.viewSize(src);
    return this.logo.compose(frame, w, h);
  }

  // ---------------------------------------------------------------- proporção e corte
  /** Proporção escolhida (largura/altura) ou null = a da mídia. */
  private get aspectRatio(): number | null {
    return parseAspect(this.state.aspect);
  }

  /**
   * Corte centralizado a aplicar, em fração do quadro (src.w/src.h é o tamanho de exibição,
   * que no emulador difere dos pixels do canvas): a proporção escolhida tem prioridade; sem
   * ela, na captura de tela, vale o corte automático das faixas pretas.
   */
  private cropRect(src: Source): CropRect | null {
    const ratio = this.aspectRatio;
    if (ratio) {
      const a = src.w / src.h;
      if (Math.abs(a - ratio) < 0.005) return null;
      return a > ratio ? { x: (1 - ratio / a) / 2, y: 0 } : { x: 0, y: (1 - a / ratio) / 2 };
    }
    if (src.kind === "screen" && this.state.output.screenAutoCrop) return this.autoCrop.rect;
    return null;
  }

  /** Tamanho de exibição depois do corte. */
  private viewSize(src: Source) {
    const r = this.cropRect(src);
    return {
      w: Math.max(2, Math.round(src.w * (1 - 2 * (r?.x ?? 0)))),
      h: Math.max(2, Math.round(src.h * (1 - 2 * (r?.y ?? 0)))),
    };
  }

  private cropCanvas?: HTMLCanvasElement;

  /** Recorta o quadro (em pixels do próprio elemento) num canvas reaproveitado. */
  private cropFrame(el: SourceEl, r: CropRect | null): SourceEl | HTMLCanvasElement {
    if (!r) return el;
    const [fw, fh] =
      el instanceof HTMLVideoElement ? [el.videoWidth, el.videoHeight]
      : el instanceof HTMLImageElement ? [el.naturalWidth, el.naturalHeight]
      : [el.width, el.height];
    if (!fw || !fh) return el;
    const x = Math.round(r.x * fw);
    const y = Math.round(r.y * fh);
    const w = Math.max(1, fw - 2 * x);
    const h = Math.max(1, fh - 2 * y);
    const c = (this.cropCanvas ??= document.createElement("canvas"));
    if (c.width !== w || c.height !== h) {
      c.width = w;
      c.height = h;
    }
    const g = c.getContext("2d")!;
    g.imageSmoothingEnabled = false; // cópia 1:1: pixels do emulador continuam nítidos
    g.drawImage(el, x, y, w, h, 0, 0, w, h);
    return c;
  }

  /** O corte mudou (proporção, faixas detectadas, resolução): novo tamanho e quadro reenviado. */
  private refreshCrop() {
    const src = this.source;
    if (!src || !this.renderer) return;
    const { w, h } = this.viewSize(src);
    const s = this.state.source;
    if (s && (s.width !== w || s.height !== h)) {
      this.set({ source: { ...s, width: w, height: h } });
      this.renderer.resetBurnIn();
    }
    this.resizeOutput();
    // Fontes paradas (foto, padrão de teste) não reenviam quadros sozinhas.
    if (this.liveEl || src.kind === "emulator") this.videoFrameReady = true;
    else this.renderer.uploadSource(this.frameSource(src));
    this.dirty = true;
  }

  /** Escolhe a proporção ("auto" = a da mídia). Desliga, na prática, o corte automático. */
  setAspect(value: string) {
    if (this.state.exporting || value === this.state.aspect) return;
    if (value !== "auto" && !parseAspect(value)) return;
    this.set({ aspect: value });
    this.autoCrop.reset(); // de volta ao "auto", a detecção recomeça do zero
    this.refreshCrop();
  }

  /** Reenvia o quadro atual (inclusive com o vídeo pausado) para a logo aparecer ou sumir. */
  private refreshLogo() {
    this.set({ customLogo: this.logo.custom });
    if (this.source?.kind === "video" || this.source?.kind === "screen") this.videoFrameReady = true;
    this.dirty = true;
  }

  async setLogoImage(file: File) {
    try {
      await this.logo.setCustom(file);
    } catch (e) {
      const msg = (e as Error).message;
      if (msg === "too-large") toast.error(t("logo.tooLarge", { max: `${MAX_LOGO_BYTES / 1_000_000} MB` }));
      else if (msg === "not-image") toast.error(t("logo.notImage"));
      else this.fail(e);
      return;
    }
    if (!this.state.output.videoLogo) this.setOutput("videoLogo", true);
    this.refreshLogo();
    toast.success(t("logo.changed"));
  }

  async resetLogoImage() {
    await this.logo.reset();
    this.refreshLogo();
  }

  // ---------------------------------------------------------------- mídia
  async openFiles(files: File[]) {
    for (const f of files) {
      try {
        await this.openFile(f);
      } catch (e) {
        this.fail(e);
      }
    }
  }

  private async openFile(file: File) {
    const name = file.name.replace(/\.[^.]+$/, "");
    const system = systemForFile(file.name);
    if (system) return this.openRom(file, system);
    if (/\.json$/i.test(file.name) || file.type === "application/json") {
      this.importProfiles(JSON.parse(await file.text()), file.name);
      return;
    }
    const isVideo = file.type.startsWith("video/");
    if (!isVideo && !file.type.startsWith("image/")) {
      throw new Error(t("msg.unsupportedFile", { type: file.type || file.name }));
    }
    const url = URL.createObjectURL(file);
    try {
      if (isVideo) {
        const v = document.createElement("video");
        v.src = url;
        v.loop = this.state.output.loop;
        v.playsInline = true;
        v.preload = "auto";
        await new Promise<void>((ok, fail) => {
          v.addEventListener("loadeddata", () => ok(), { once: true });
          v.addEventListener("error", () => fail(new Error(t("msg.videoOpenFailed"))), {
            once: true,
          });
        });
        this.watchVideo(v);
        this.setSource({ kind: "video", el: v, url, w: v.videoWidth, h: v.videoHeight, name });
        this.setStatusText(`${file.name} — ${v.videoWidth}×${v.videoHeight}, ${fmtTime(v.duration)}`);
      } else {
        const img = new Image();
        img.src = url;
        await img.decode();
        this.setSource({ kind: "image", el: img, url, w: img.naturalWidth, h: img.naturalHeight, name });
        this.setStatusText(`${file.name} — ${img.naturalWidth}×${img.naturalHeight}`);
      }
    } catch (e) {
      URL.revokeObjectURL(url); // arquivo inválido: não deixa a URL presa na memória
      throw e;
    }
  }

  /** Libera tudo que a mídia anterior ocupava (URL blob, decodificador de vídeo, áudio). */
  private releaseSource(src: Source | null) {
    if (!src) return;
    if (src.kind === "video") {
      const v = src.el as HTMLVideoElement;
      v.pause();
      v.removeAttribute("src");
      v.load();
      src.audio?.ctx.close();
    } else if (src.kind === "camera" || src.kind === "screen") {
      // Para os tracks: a luz da câmera apaga e o dispositivo fica livre.
      src.stream?.getTracks().forEach((t) => t.stop());
      (src.el as HTMLVideoElement).srcObject = null;
    } else if (src.kind === "emulator") {
      src.emu?.destroy();
    } else if (src.el instanceof HTMLImageElement) {
      src.el.removeAttribute("src");
    }
    if (src.url) URL.revokeObjectURL(src.url);
  }

  private setSource(src: Source) {
    this.releaseSource(this.source);
    this.source = src;
    const isVideo = src.kind === "video";
    // Saindo do emulador: devolve as linhas virtuais, se o usuário não as mudou durante o jogo.
    if (src.kind !== "emulator" && this.emuLines) {
      const { before, native } = this.emuLines;
      this.emuLines = null;
      if (this.state.output.virtualLines === native) {
        this.set({ output: { ...this.state.output, virtualLines: before } });
      }
    }
    this.set({
      source: { kind: src.kind, name: src.name, ...sizeOf(this.viewSize(src)), system: src.emu?.system },
      playing: false,
      currentTime: 0,
      duration: isVideo ? (src.el as HTMLVideoElement).duration : 0,
    });
    this.renderer!.setMirror(src.kind === "camera" && this.state.output.cameraMirror);
    this.resizeOutput();
    this.renderer!.uploadSource(this.frameSource(src));
    this.renderer!.resetBurnIn();
    this.dirty = true;
  }

  private watchVideo(v: HTMLVideoElement) {
    if ("requestVideoFrameCallback" in v) {
      const cb = () => {
        if (this.source?.el !== v) return; // vídeo antigo: para de agendar
        this.videoFrameReady = true;
        v.requestVideoFrameCallback(cb);
      };
      v.requestVideoFrameCallback(cb);
    } else {
      (v as HTMLVideoElement).addEventListener("timeupdate", () => (this.videoFrameReady = true));
    }
    const syncPlaying = () => this.source?.el === v && this.set({ playing: !v.paused && !v.ended });
    for (const ev of ["play", "pause", "ended"]) v.addEventListener(ev, syncPlaying);
    v.addEventListener("seeked", () => {
      this.videoFrameReady = true;
      this.renderer?.resetBurnIn();
    });
  }

  /** Elemento que gera frames continuamente: arquivo de vídeo, câmera ou captura de aba. */
  private get liveEl() {
    const k = this.source?.kind;
    return k === "video" || k === "camera" || k === "screen" ? (this.source!.el as HTMLVideoElement) : null;
  }

  private get video() {
    return this.source?.kind === "video" ? (this.source.el as HTMLVideoElement) : null;
  }

  togglePlay() {
    if (this.source?.kind === "emulator") return this.toggleEmulatorPause();
    const v = this.video;
    if (!v || this.state.exporting) return;
    if (v.paused) v.play();
    else v.pause();
  }

  seek(fraction: number) {
    const v = this.video;
    if (v?.duration) v.currentTime = fraction * v.duration;
  }

  // ---------------------------------------------------------------- emulador
  private get emu() {
    return this.source?.kind === "emulator" ? this.source.emu! : null;
  }

  /** Carrega uma ROM no emulador do sistema e passa a usá-lo como fonte. */
  private async openRom(file: File, system: EmulatorSystem) {
    if (this.state.exporting) return;
    this.setStatus("msg.emuLoading", { system: system.name });
    const emu = await system.create();
    try {
      await emu.load(new Uint8Array(await file.arrayBuffer()));
    } catch (e) {
      emu.destroy();
      throw new Error(t("msg.romInvalid", { file: file.name, error: e instanceof Error ? e.message : String(e) }));
    }
    emu.onFrame = () => {
      if (this.source?.emu === emu) this.videoFrameReady = true;
    };
    emu.onError = (e) => {
      if (this.source?.emu !== emu) return;
      this.set({ playing: false });
      this.fail(e, t("msg.emuStopped"));
    };

    // Uma linha virtual por linha do console: scanlines no lugar certo.
    const before = this.emuLines?.before ?? this.state.output.virtualLines;
    this.setSource({
      kind: "emulator",
      el: emu.canvas,
      emu,
      w: Math.round(emu.nativeLines * emu.displayAspect),
      h: emu.nativeLines,
      name: file.name.replace(/\.[^.]+$/, ""),
    });
    this.emuLines = { before, native: emu.nativeLines };
    this.set({ output: { ...this.state.output, virtualLines: emu.nativeLines } });
    emu.start();
    this.set({ playing: true });
    this.setStatus("msg.emuReady", { system: system.name, file: file.name });
  }

  toggleEmulatorPause() {
    const emu = this.emu;
    if (!emu) return;
    if (emu.paused) emu.start();
    else emu.pause();
    this.set({ playing: !emu.paused });
  }

  resetEmulator() {
    this.emu?.reset();
    this.renderer?.resetBurnIn();
  }

  closeEmulator() {
    if (!this.emu || this.state.exporting) return;
    this.setSource(makeTestPattern());
    this.setStatus("msg.emuOff");
  }

  emuButton(button: PadButton, down: boolean, player: 1 | 2 = 1) {
    this.emu?.setButton(player, button, down);
  }

  emuReleaseAll() {
    this.emu?.releaseAll();
  }

  // ---------------------------------------------------------------- câmera
  /** Abre (ou troca para) a câmera escolhida em output.cameraId. */
  async openCamera(): Promise<void> {
    if (this.state.exporting) return;
    const md = navigator.mediaDevices;
    if (!window.isSecureContext || !md?.getUserMedia) {
      return this.fail(new Error(t("msg.cameraInsecure")));
    }
    // Alguns aparelhos não abrem duas câmeras ao mesmo tempo: solta a atual antes.
    if (this.source?.kind === "camera") this.source.stream?.getTracks().forEach((t) => t.stop());

    const cameraId = this.state.output.cameraId;
    const constraints = (id: string): MediaStreamConstraints => ({
      audio: false,
      video: { width: { ideal: 1920 }, height: { ideal: 1080 }, ...(id ? { deviceId: { exact: id } } : {}) },
    });
    this.setStatus("msg.cameraOpening");
    let stream: MediaStream;
    try {
      stream = await md.getUserMedia(constraints(cameraId));
    } catch (e) {
      const name = (e as DOMException).name;
      if (cameraId && (name === "OverconstrainedError" || name === "NotFoundError")) {
        // A câmera salva não existe mais: volta para a padrão.
        this.savePref("cameraId", "");
        return this.openCamera();
      }
      if (this.source?.kind === "camera") this.setSource(makeTestPattern());
      return this.fail(new Error(cameraErrorMessage(e)));
    }

    const v = document.createElement("video");
    v.muted = true;
    v.playsInline = true;
    v.srcObject = stream;
    await v.play();
    if (!v.videoWidth) await new Promise((ok) => v.addEventListener("loadedmetadata", ok, { once: true }));
    this.watchVideo(v);

    const track = stream.getVideoTracks()[0];
    const label = track?.label || t("camera.default");
    // Resolução pode mudar (ex.: celular girado).
    v.addEventListener("resize", () => {
      const src = this.source;
      if (src?.el !== v || !v.videoWidth) return;
      src.w = v.videoWidth;
      src.h = v.videoHeight;
      this.refreshCrop();
    });
    track?.addEventListener("ended", () => {
      if (this.source?.el !== v) return;
      this.stopRecording?.();
      toast.error(t("msg.cameraDisconnected"));
      this.closeCamera();
    });

    this.setSource({ kind: "camera", el: v, stream, w: v.videoWidth, h: v.videoHeight, name: "camera" });
    this.setStatus("msg.cameraOn", { label, w: v.videoWidth, h: v.videoHeight });
    await this.refreshCameras(); // os nomes só aparecem depois da permissão
  }

  closeCamera() {
    if (this.source?.kind !== "camera" || this.state.exporting) return;
    this.setSource(makeTestPattern());
    this.setStatus("msg.cameraOff");
  }

  async refreshCameras() {
    const md = navigator.mediaDevices;
    if (!md?.enumerateDevices) return;
    const devices = (await md.enumerateDevices()).filter((d) => d.kind === "videoinput" && d.deviceId);
    this.set({ cameras: devices.map((d, i) => ({ deviceId: d.deviceId, label: d.label || t("camera.numbered", { n: i + 1 }) })) });
  }

  // ---------------------------------------------------------------- captura de aba
  /** Navegador oferece captura de tela/aba? (não existe nos navegadores de celular) */
  get canCaptureScreen() {
    return !!navigator.mediaDevices?.getDisplayMedia;
  }

  /**
   * Captura uma aba (ou janela/tela) escolhida pelo usuário: assim vídeos do YouTube, Vimeo,
   * Reels etc. passam pelo efeito sem acessar a plataforma, que bloqueia a leitura dos pixels.
   */
  async openScreen(): Promise<void> {
    if (this.state.exporting) return;
    const md = navigator.mediaDevices;
    if (!window.isSecureContext || !md?.getDisplayMedia) {
      return this.fail(new Error(t("msg.screenUnsupported")));
    }
    this.setStatus("msg.screenOpening");
    // Por padrão o Chrome passa o foco para a aba escolhida; aí esta aba fica em segundo
    // plano, o requestAnimationFrame para e nada é desenhado nem gravado. Mantém o foco aqui.
    const Controller = (window as { CaptureController?: new () => CaptureControllerLike }).CaptureController;
    const controller = Controller ? new Controller() : undefined;
    let stream: MediaStream;
    try {
      // Opções não padronizadas (Chrome/Edge): sugerir abas, esconder esta própria aba
      // e permitir trocar de aba sem reiniciar. O áudio da aba vai só para a gravação.
      stream = await md.getDisplayMedia({
        video: { frameRate: { ideal: 60 }, width: { ideal: 1920 }, height: { ideal: 1080 } },
        audio: true,
        preferCurrentTab: false,
        selfBrowserSurface: "exclude",
        surfaceSwitching: "include",
        systemAudio: "include",
        controller,
      } as DisplayMediaStreamOptions);
      try {
        controller?.setFocusBehavior("no-focus-change");
      } catch {
        // tela inteira/janela não aceitam; só abas
      }
    } catch (e) {
      // Cancelar o seletor não é erro: só volta ao estado anterior.
      if ((e as DOMException)?.name === "NotAllowedError") return this.setStatus("msg.screenCancelled");
      return this.fail(new Error(cameraErrorMessage(e)));
    }

    const v = document.createElement("video");
    v.muted = true; // o som continua saindo da aba original; evita eco
    v.playsInline = true;
    v.srcObject = stream;
    await v.play();
    if (!v.videoWidth) await new Promise((ok) => v.addEventListener("loadedmetadata", ok, { once: true }));
    this.watchVideo(v);

    const track = stream.getVideoTracks()[0];
    // O label da aba é um id interno do Chrome: mostra o tipo do que foi capturado.
    const surface = (track?.getSettings() as { displaySurface?: string }).displaySurface;
    const label = t(surface === "window" ? "screen.window" : surface === "monitor" ? "screen.monitor" : "screen.source");
    // A resolução muda ao trocar de aba, redimensionar a janela ou entrar em tela cheia.
    v.addEventListener("resize", () => {
      const src = this.source;
      if (src?.el !== v || !v.videoWidth) return;
      src.w = v.videoWidth;
      src.h = v.videoHeight;
      this.refreshCrop();
    });
    // Usuário clicou em "Parar compartilhamento" na barra do navegador.
    track?.addEventListener("ended", () => {
      if (this.source?.el !== v) return;
      this.stopRecording?.();
      this.closeScreen();
    });

    this.autoCrop.reset();
    this.setSource({ kind: "screen", el: v, stream, w: v.videoWidth, h: v.videoHeight, name: "aba" });
    this.setStatus("msg.screenOn", { label, w: v.videoWidth, h: v.videoHeight });
  }

  closeScreen() {
    if (this.source?.kind !== "screen") return;
    this.setSource(makeTestPattern());
    this.setStatus("msg.screenOff");
  }

  /** Fontes ao vivo (câmera/aba/emulador): inicia ou para a gravação. */
  toggleRecording() {
    const k = this.source?.kind;
    if (k !== "camera" && k !== "screen" && k !== "emulator") return;
    if (this.stopRecording) this.stopRecording();
    else if (!this.state.exporting) this.exportVideo();
  }

  /** Atualiza uma preferência salva sem disparar efeitos colaterais. */
  private savePref<K extends keyof typeof PREF_DEFAULTS>(key: K, value: (typeof PREF_DEFAULTS)[K]) {
    const output = { ...this.state.output, [key]: value };
    this.set({ output });
    localStorage.setItem(PREFS_KEY, JSON.stringify(Object.fromEntries(PREF_KEYS.map((k) => [k, output[k]]))));
  }

  // ---------------------------------------------------------------- tamanho / tela cheia
  isFullscreen() {
    return !!this.container && document.fullscreenElement === this.container;
  }

  toggleFullscreen() {
    if (this.state.exporting || !this.container) return;
    if (this.isFullscreen()) document.exitFullscreen();
    else this.container.requestFullscreen().catch((e) => this.fail(e, t("msg.fullscreenUnavailable")));
  }

  private resizeOutput() {
    // Mudar o tamanho do canvas no meio de uma gravação quebraria o vídeo; aplica ao terminar.
    if (!this.source || !this.renderer || this.state.exporting) return;
    const { w, h } = this.viewSize(this.source);
    const target = this.state.output.outputSize;
    let scale = target > 0 ? target / Math.min(w, h) : 1;
    if (this.isFullscreen() && this.state.output.fullscreenRes === "screen") {
      // Cabe na tela em pixels físicos: scanlines/pixels nítidos, sem reescala do navegador.
      const dpr = window.devicePixelRatio || 1;
      scale = Math.min((window.innerWidth * dpr) / w, (window.innerHeight * dpr) / h);
    }
    scale = Math.min(scale, 4096 / Math.max(w, h));
    const even = (v: number) => Math.max(2, Math.round(v / 2) * 2);
    const width = even(w * scale);
    const height = even(h * scale);
    this.renderer.setSize(width, height);
    if (width !== this.state.canvasSize.width || height !== this.state.canvasSize.height) {
      this.set({ canvasSize: { width, height } });
    }
    this.dirty = true;
  }

  // ---------------------------------------------------------------- renderização
  private currentTime() {
    const wall = performance.now() / 1000;
    const animate = this.state.animate || this.state.exporting;
    const v = this.video;
    if (v) {
      if (!v.paused) {
        this.pauseClock = { wall };
        return v.currentTime;
      }
      return animate ? v.currentTime + (wall - this.pauseClock.wall) : v.currentTime;
    }
    if (!animate) return this.lastTime >= 0 ? this.lastTime : 0;
    return wall;
  }

  private renderFrame(force: boolean) {
    const s = this.source;
    const r = this.renderer;
    if (!s || !r || !this.canvas) return;

    let newFrame = false;
    const v = this.liveEl;
    const frameEl = s.kind === "emulator" ? s.el : v && v.readyState >= 2 ? v : null;
    // Aba capturada: procura faixas pretas (parado durante a gravação, que tem tamanho fixo).
    // Com uma proporção escolhida a detecção fica desligada.
    const detect = this.state.output.screenAutoCrop && !this.aspectRatio && !this.state.exporting;
    if (s.kind === "screen" && v && frameEl && detect) {
      if (this.autoCrop.update(v, performance.now())) this.refreshCrop();
    }
    if (frameEl && this.videoFrameReady) {
      r.uploadSource(this.frameSource(s, frameEl));
      this.videoFrameReady = false;
      newFrame = true;
      const now = performance.now();
      if (v && s.kind === "video" && now - this.lastTimelineEmit > 100) {
        this.lastTimelineEmit = now;
        this.set({ currentTime: v.currentTime, duration: v.duration });
      }
    }

    const fps = this.state.output.effectsFps;
    const t = Math.floor(this.currentTime() * fps) / fps;
    if (!force && !newFrame && !this.dirty && t === this.lastTime) return;
    this.lastTime = t;
    this.dirty = false;

    if (this.state.comparing) {
      r.renderOriginal();
      return;
    }
    try {
      const st = computeState(this.state.params, this.state.output, this.canvas.width, this.canvas.height);
      r.render(st, t, newFrame);
    } catch (e) {
      this.fail(e);
    }
  }

  // ---------------------------------------------------------------- exportação
  private exportName(ext: string) {
    return `${slug(this.source!.name)}-${slug(this.currentProfileName())}.${ext}`;
  }

  exportPng() {
    const canvas = this.canvas;
    if (!this.source || !canvas || this.state.exporting) return;
    this.renderFrame(true);
    canvas.toBlob((b) => {
      if (!b) return this.fail(new Error(t("msg.pngFailed")));
      download(b, this.exportName("png"));
      toast.success(t("msg.pngSaved", { w: canvas.width, h: canvas.height }));
    }, "image/png");
  }

  private audioTracks(src: Source) {
    if (!src.audio) {
      const ctx = new AudioContext();
      const node = ctx.createMediaElementSource(src.el as HTMLVideoElement);
      const dest = ctx.createMediaStreamDestination();
      node.connect(dest);
      node.connect(ctx.destination);
      src.audio = { ctx, dest };
    }
    src.audio.ctx.resume();
    return src.audio.dest.stream.getAudioTracks();
  }

  async exportVideo() {
    const src = this.source;
    const canvas = this.canvas;
    if (!src || !canvas || this.state.exporting) return;
    if (typeof MediaRecorder === "undefined") return this.fail(new Error(t("msg.noMediaRecorder")));

    // Marca como ocupado já aqui: o pedido de permissão do microfone é assíncrono
    // e um segundo clique não pode iniciar outra gravação.
    this.set({ exporting: true, progress: 0 });
    const mimeType = pickMime();
    const stream = canvas.captureStream(EXPORT_FPS);
    let mic: MediaStream | null = null;
    let emuDest: MediaStreamAudioDestinationNode | null = null;
    let rec: MediaRecorder;
    try {
      if (src.kind === "video") this.audioTracks(src).forEach((t) => stream.addTrack(t));
      // Emulador: o som do jogo vai para os alto-falantes e também para o arquivo.
      if (src.kind === "emulator" && src.emu?.audio) {
        const { ctx, node } = src.emu.audio;
        emuDest = ctx.createMediaStreamDestination();
        node.connect(emuDest);
        emuDest.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
      }
      // Aba capturada: o áudio dela (se o usuário marcou "compartilhar áudio") vai para o arquivo.
      if (src.kind === "screen") src.stream?.getAudioTracks().forEach((t) => stream.addTrack(t.clone()));
      // Microfone: vai só para a gravação, nunca para os alto-falantes (evita eco/microfonia).
      if (src.kind === "camera" && this.state.output.cameraMic) {
        try {
          mic = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
          mic.getAudioTracks().forEach((t) => stream.addTrack(t));
        } catch (e) {
          toast.warning(t("msg.micUnavailable", { error: cameraErrorMessage(e) }));
        }
      }
      rec = new MediaRecorder(stream, {
        mimeType,
        videoBitsPerSecond: Math.round(canvas.width * canvas.height * EXPORT_FPS * 0.25),
      });
    } catch (e) {
      stream.getTracks().forEach((t) => t.stop());
      mic?.getTracks().forEach((t) => t.stop());
      if (emuDest) src.emu?.audio?.node.disconnect(emuDest);
      this.set({ exporting: false, progress: null });
      return this.fail(e, t("msg.recordStartFailed"));
    }
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    const done = new Promise((ok) => (rec.onstop = ok));

    let timer: ReturnType<typeof setInterval> | undefined;
    try {
      if (src.kind === "video") {
        const v = src.el as HTMLVideoElement;
        v.pause();
        v.loop = false;
        v.currentTime = 0;
        await new Promise((ok) => v.addEventListener("seeked", ok, { once: true }));
        this.renderer!.resetBurnIn();
        rec.start(250);
        await v.play();
        timer = setInterval(() => {
          const progress = v.currentTime / v.duration;
          this.set({ progress });
          this.setStatus("msg.recordingVideo", { percent: Math.round(progress * 100) });
        }, 300);
        await new Promise((ok) => v.addEventListener("ended", ok, { once: true }));
      } else if (src.kind === "camera" || src.kind === "screen" || src.kind === "emulator") {
        rec.start(250);
        this.set({ progress: null, recordingSince: performance.now() });
        this.setStatus(
          src.kind === "camera" ? "msg.recordingCamera" : src.kind === "screen" ? "msg.recordingScreen" : "msg.recordingGame",
        );
        await new Promise<void>((ok) => (this.stopRecording = ok));
      } else {
        const t0 = performance.now();
        rec.start(250);
        timer = setInterval(() => {
          const progress = Math.min(1, (performance.now() - t0) / (LOOP_EXPORT_SECONDS * 1000));
          this.set({ progress });
          this.setStatus("msg.recordingLoop", { percent: Math.round(progress * 100) });
        }, 300);
        await new Promise((ok) => setTimeout(ok, LOOP_EXPORT_SECONDS * 1000));
      }
      rec.stop();
      await done;
      const ext = mimeType.includes("mp4") ? "mp4" : "webm";
      download(new Blob(chunks, { type: mimeType.split(";")[0] || "video/webm" }), this.exportName(ext));
      const vars = { format: ext.toUpperCase(), w: canvas.width, h: canvas.height };
      this.setStatus("msg.videoExported", vars);
      toast.success(t("msg.videoExported", vars));
    } catch (e) {
      this.fail(e, t("msg.exportFailed"));
      if (rec.state !== "inactive") rec.stop();
    } finally {
      clearInterval(timer);
      this.stopRecording = null;
      stream.getVideoTracks().forEach((t) => t.stop());
      if (src.kind === "screen") stream.getAudioTracks().forEach((t) => t.stop()); // são clones
      mic?.getTracks().forEach((t) => t.stop());
      if (emuDest) {
        try {
          src.emu?.audio?.node.disconnect(emuDest);
        } catch {
          // o emulador já foi desligado
        }
      }
      if (src.kind === "video") (src.el as HTMLVideoElement).loop = this.state.output.loop;
      this.set({ exporting: false, progress: null, recordingSince: null });
      this.resizeOutput(); // aplica mudanças de tamanho adiadas durante a gravação
    }
  }
}

export const LOOP_SECONDS = LOOP_EXPORT_SECONDS;
export const engine = new Engine();
