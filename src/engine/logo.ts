// Logo de emissora ("bug") no canto superior direito do vídeo.
// É desenhada sobre cada quadro ANTES do pipeline CRT, como numa transmissão de TV:
// recebe scanlines, cor do fósforo, curvatura e ruído, e sai no PNG e no vídeo exportados.

const LOGO_KEY = "retrovibe.videoLogo";
/** Limite do arquivo guardado no localStorage (data URL). */
export const MAX_LOGO_BYTES = 1_000_000;

/** Altura da logo e margens, em fração da altura do quadro. */
const HEIGHT = 0.13;
const MAX_WIDTH = 0.22; // fração da largura
const MARGIN_Y = 0.075;
const MARGIN_X = 0.075; // + uma parte da largura, por causa da curvatura nos cantos
const MARGIN_X_W = 0.03;
const ALPHA = 0.8;

/** Logo padrão (original): uma TV estilizada com "RV" em VT323, com sombra para ler sobre fundos claros. */
async function drawDefaultLogo(): Promise<HTMLCanvasElement> {
  await document.fonts.load("150px VT323").catch(() => {});
  const c = document.createElement("canvas");
  c.width = 300;
  c.height = 280;
  const g = c.getContext("2d")!;
  g.shadowColor = "rgba(0, 0, 0, 0.55)";
  g.shadowBlur = 10;
  g.shadowOffsetX = 3;
  g.shadowOffsetY = 4;
  g.strokeStyle = g.fillStyle = "#fff";
  g.lineCap = "round";
  g.lineJoin = "round";

  // Antenas
  g.lineWidth = 12;
  g.beginPath();
  g.moveTo(120, 72);
  g.lineTo(82, 18);
  g.moveTo(180, 72);
  g.lineTo(218, 18);
  g.stroke();

  // Gabinete
  g.lineWidth = 16;
  g.beginPath();
  g.roundRect(28, 76, 244, 180, 34);
  g.stroke();

  // "RV"
  g.font = "150px VT323, monospace";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText("RV", 150, 170);
  return c;
}

async function loadImage(src: string) {
  const img = new Image();
  img.src = src;
  await img.decode();
  return img;
}

export class VideoLogo {
  private image: HTMLImageElement | HTMLCanvasElement | null = null;
  private canvas: HTMLCanvasElement | null = null;
  /** true quando a imagem é a escolhida pelo usuário. */
  custom = false;

  async init() {
    const saved = localStorage.getItem(LOGO_KEY);
    if (saved) {
      try {
        this.image = await loadImage(saved);
        this.custom = true;
        return;
      } catch {
        localStorage.removeItem(LOGO_KEY); // imagem corrompida: volta à padrão
      }
    }
    this.image = await drawDefaultLogo();
    this.custom = false;
  }

  /** Troca pela imagem do usuário e a guarda neste navegador. */
  async setCustom(file: File) {
    if (!file.type.startsWith("image/")) throw new Error("not-image");
    if (file.size > MAX_LOGO_BYTES) throw new Error("too-large");
    const dataUrl = await new Promise<string>((ok, fail) => {
      const r = new FileReader();
      r.onload = () => ok(String(r.result));
      r.onerror = () => fail(r.error);
      r.readAsDataURL(file);
    });
    this.image = await loadImage(dataUrl);
    this.custom = true;
    try {
      localStorage.setItem(LOGO_KEY, dataUrl);
    } catch {
      // Sem espaço: vale para esta sessão, mas não fica salva.
    }
  }

  async reset() {
    localStorage.removeItem(LOGO_KEY);
    this.image = await drawDefaultLogo();
    this.custom = false;
  }

  /** Devolve um canvas com o quadro e a logo por cima (ou o próprio quadro, se não houver logo). */
  compose(frame: CanvasImageSource, w: number, h: number): CanvasImageSource {
    const logo = this.image;
    if (!logo || !w || !h) return frame;
    const c = (this.canvas ??= document.createElement("canvas"));
    if (c.width !== w || c.height !== h) {
      c.width = w;
      c.height = h;
    }
    const g = c.getContext("2d")!;
    g.globalAlpha = 1;
    g.drawImage(frame, 0, 0, w, h);

    const lw = logo instanceof HTMLImageElement ? logo.naturalWidth : logo.width;
    const lh = logo instanceof HTMLImageElement ? logo.naturalHeight : logo.height;
    const scale = Math.min((h * HEIGHT) / lh, (w * MAX_WIDTH) / lw);
    const dw = lw * scale;
    const dh = lh * scale;
    const x = w - dw - h * MARGIN_X - w * MARGIN_X_W;
    const y = h * MARGIN_Y;
    g.globalAlpha = ALPHA;
    g.imageSmoothingQuality = "high";
    g.drawImage(logo, x, y, dw, dh);
    return c;
  }
}
