// Adaptador do jsnes (https://github.com/bfirsh/jsnes, Apache-2.0).
// Usa só o núcleo (NES): o "Browser" do jsnes instala listeners de teclado no
// documento inteiro, o que brigaria com os atalhos do app. Aqui o loop, o
// desenho e o áudio são nossos; a entrada chega pelo engine via setButton().
import { Controller, NES } from "jsnes";

import type { EmulatorAdapter, PadButton } from "./types";

const WIDTH = 256;
const HEIGHT = 240;
const NES_FPS = 60.0988; // NTSC
const FRAME_MS = 1000 / NES_FPS;
const MAX_FRAMES_PER_TICK = 4; // recupera atrasos curtos sem "acelerar" após travadas longas
const AUDIO_BATCH = 512;

const BUTTONS: Record<PadButton, number> = {
  a: Controller.BUTTON_A,
  b: Controller.BUTTON_B,
  select: Controller.BUTTON_SELECT,
  start: Controller.BUTTON_START,
  up: Controller.BUTTON_UP,
  down: Controller.BUTTON_DOWN,
  left: Controller.BUTTON_LEFT,
  right: Controller.BUTTON_RIGHT,
};

// Buffer circular de áudio no AudioWorklet. Espera juntar ~40 ms antes de tocar
// (e de novo após um esvaziamento), para não estalar.
const WORKLET = `
class RetroVibeNesAudio extends AudioWorkletProcessor {
  constructor() {
    super();
    this.cap = 8192;
    this.l = new Float32Array(this.cap);
    this.r = new Float32Array(this.cap);
    this.read = 0; this.write = 0; this.count = 0; this.playing = false;
    this.port.onmessage = (e) => {
      const { l, r } = e.data;
      for (let i = 0; i < l.length; i++) {
        if (this.count === this.cap) { this.read = (this.read + 1) % this.cap; this.count--; }
        this.l[this.write] = l[i];
        this.r[this.write] = r[i];
        this.write = (this.write + 1) % this.cap;
        this.count++;
      }
    };
  }
  process(_inputs, outputs) {
    const [outL, outR] = outputs[0];
    if (!this.playing && this.count >= 2048) this.playing = true;
    for (let i = 0; i < outL.length; i++) {
      if (this.playing && this.count > 0) {
        outL[i] = this.l[this.read];
        outR[i] = this.r[this.read];
        this.read = (this.read + 1) % this.cap;
        this.count--;
      } else {
        outL[i] = 0;
        outR[i] = 0;
        this.playing = false;
      }
    }
    return true;
  }
}
registerProcessor("retro-vibe-nes-audio", RetroVibeNesAudio);
`;

export class JsnesAdapter implements EmulatorAdapter {
  readonly system = "NES";
  readonly nativeLines = HEIGHT;
  readonly displayAspect = 4 / 3; // pixels do NES são mais largos que altos (8:7)
  readonly canvas: HTMLCanvasElement;
  audio: { ctx: AudioContext; node: AudioNode } | null = null;
  onFrame: (() => void) | null = null;
  onError: ((e: Error) => void) | null = null;

  private ctx2d: CanvasRenderingContext2D;
  private image: ImageData;
  private pixels: Uint32Array;
  private frameReady = false;
  private nes: NES | null = null;
  private worklet: AudioWorkletNode | null = null;
  private batchL = new Float32Array(AUDIO_BATCH);
  private batchR = new Float32Array(AUDIO_BATCH);
  private batchPos = 0;
  private pressed = new Set<string>();
  private raf = 0;
  private last = 0;
  private acc = 0;
  private _paused = true;
  private resumeOnGesture = () => this.audio?.ctx.state === "suspended" && !this._paused && this.audio.ctx.resume();

  constructor() {
    this.canvas = document.createElement("canvas");
    this.canvas.width = WIDTH;
    this.canvas.height = HEIGHT;
    this.ctx2d = this.canvas.getContext("2d")!;
    this.image = this.ctx2d.createImageData(WIDTH, HEIGHT);
    this.pixels = new Uint32Array(this.image.data.buffer);
    this.pixels.fill(0xff000000);
    this.ctx2d.putImageData(this.image, 0, 0);
  }

  get paused() {
    return this._paused;
  }

  async load(rom: Uint8Array) {
    await this.initAudio();
    const nes = new NES({
      onFrame: (buf) => this.writeFrame(buf),
      onAudioSample: (l, r) => this.writeSample(l, r),
      emulateSound: !!this.audio,
      sampleRate: this.audio?.ctx.sampleRate ?? 48000,
    });
    nes.loadROM(rom); // lança erro se o arquivo não for uma ROM válida
    this.nes = nes;
  }

  /** AudioWorklet exige contexto seguro (https/localhost); sem ele, roda mudo. */
  private async initAudio() {
    if (this.audio || typeof AudioWorkletNode === "undefined") return;
    const ctx = new AudioContext({ latencyHint: "interactive" });
    try {
      const url = URL.createObjectURL(new Blob([WORKLET], { type: "application/javascript" }));
      try {
        await ctx.audioWorklet.addModule(url);
      } finally {
        URL.revokeObjectURL(url);
      }
      this.worklet = new AudioWorkletNode(ctx, "retro-vibe-nes-audio", { outputChannelCount: [2] });
      const gain = ctx.createGain();
      this.worklet.connect(gain);
      gain.connect(ctx.destination);
      this.audio = { ctx, node: gain };
      // O navegador só libera o áudio após um gesto do usuário.
      window.addEventListener("pointerdown", this.resumeOnGesture);
      window.addEventListener("keydown", this.resumeOnGesture);
    } catch (e) {
      console.warn("Áudio do emulador indisponível:", e);
      ctx.close();
    }
  }

  private writeFrame(buf: Uint32Array | number[]) {
    // jsnes entrega 0xBBGGRR; em little-endian, com alfa, vira RGBA no ImageData.
    const px = this.pixels;
    for (let i = 0; i < px.length; i++) px[i] = 0xff000000 | buf[i];
    this.frameReady = true;
  }

  private writeSample(l: number, r: number) {
    this.batchL[this.batchPos] = l;
    this.batchR[this.batchPos] = r;
    if (++this.batchPos === AUDIO_BATCH) this.flushAudio();
  }

  private flushAudio() {
    if (!this.batchPos) return;
    this.worklet?.port.postMessage({ l: this.batchL.slice(0, this.batchPos), r: this.batchR.slice(0, this.batchPos) });
    this.batchPos = 0;
  }

  private tick = (now: number) => {
    this.raf = requestAnimationFrame(this.tick);
    this.acc += Math.min(now - this.last, 250);
    this.last = now;
    let n = 0;
    while (this.acc >= FRAME_MS && n < MAX_FRAMES_PER_TICK) {
      if (!this.step()) return;
      this.acc -= FRAME_MS;
      n++;
    }
    if (n === MAX_FRAMES_PER_TICK) this.acc = 0;
    if (this.frameReady) {
      this.frameReady = false;
      this.ctx2d.putImageData(this.image, 0, 0);
      this.onFrame?.();
    }
  };

  private step() {
    try {
      this.nes!.frame();
      this.flushAudio();
      return true;
    } catch (e) {
      this.pause();
      this.onError?.(e instanceof Error ? e : new Error(String(e)));
      return false;
    }
  }

  start() {
    if (!this.nes || !this._paused) return;
    this._paused = false;
    this.last = performance.now();
    this.acc = 0;
    this.raf = requestAnimationFrame(this.tick);
    this.audio?.ctx.resume();
  }

  pause() {
    if (this._paused) return;
    this._paused = true;
    cancelAnimationFrame(this.raf);
    this.releaseAll();
    this.audio?.ctx.suspend();
  }

  reset() {
    this.releaseAll();
    this.nes?.reset();
  }

  setButton(player: 1 | 2, button: PadButton, down: boolean) {
    if (!this.nes) return;
    const key = `${player}:${button}`;
    if (down === this.pressed.has(key)) return;
    if (down) {
      this.pressed.add(key);
      this.nes.buttonDown(player, BUTTONS[button] as never);
    } else {
      this.pressed.delete(key);
      this.nes.buttonUp(player, BUTTONS[button] as never);
    }
  }

  releaseAll() {
    for (const key of [...this.pressed]) {
      const [player, button] = key.split(":");
      this.setButton(Number(player) as 1 | 2, button as PadButton, false);
    }
  }

  destroy() {
    this.pause();
    window.removeEventListener("pointerdown", this.resumeOnGesture);
    window.removeEventListener("keydown", this.resumeOnGesture);
    this.worklet?.disconnect();
    this.audio?.ctx.close();
    this.audio = null;
    this.nes = null;
    this.onFrame = this.onError = null;
  }
}
