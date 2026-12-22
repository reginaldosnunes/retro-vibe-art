// Corte automático das bordas pretas da aba capturada.
//
// Um vídeo em tela cheia numa tela de outra proporção, ou um Reels/Shorts vertical,
// ocupa só parte da aba: o resto são faixas pretas que entrariam no CRT. Aqui o quadro
// é analisado em baixa resolução de tempos em tempos e o retângulo com conteúdo vira
// a imagem enviada para a GPU.

/** Faixa cortada de cada lado, em fração do quadro (0–0.5). O corte é sempre centralizado. */
export interface CropRect {
  x: number;
  y: number;
}

const PROBE_WIDTH = 160;   // largura da análise (px)
const INTERVAL_MS = 400;   // intervalo entre análises
const DARK = 28;           // canal máximo abaixo disto conta como preto
// Fração de pixels claros para a linha/coluna contar como imagem. Alta de propósito:
// controles, título e ícones do player por cima das faixas não as transformam em imagem.
const MIN_CONTENT = 0.2;
const MIN_BAR = 0.02;      // faixas menores que 2% do lado são ignoradas
const MIN_AREA = 0.12;     // conteúdo menor que isto = cena escura: mantém o corte atual
const FIRST_MS = 1200;     // primeiro corte: leitura estável por este tempo
const CHANGE_MS = 4000;    // mudar um corte já definido: estável por bem mais tempo (evita o aspecto "pulando")

// Em frações: o Chrome muda a resolução da captura conforme a carga, e o corte tem de sobreviver.
const TOL = 1.5 / PROBE_WIDTH;
const same = (a: CropRect | null, b: CropRect | null) =>
  a === b || (!!a && !!b && Math.abs(a.x - b.x) <= TOL && Math.abs(a.y - b.y) <= TOL);

export class AutoCrop {
  /** Corte atual; null = quadro inteiro. */
  rect: CropRect | null = null;
  private probe?: HTMLCanvasElement;
  private out?: HTMLCanvasElement;
  private lastRun = 0;
  private candidate: CropRect | null = null;
  private since = 0;        // desde quando o candidato se repete
  private decided = false;  // já houve uma decisão (com ou sem corte)?

  reset() {
    this.rect = null;
    this.candidate = null;
    this.since = 0;
    this.decided = false;
    this.lastRun = 0;
  }

  /** Analisa o quadro (no máximo a cada INTERVAL_MS). Retorna true se o corte mudou. */
  update(v: HTMLVideoElement, now: number): boolean {
    if (now - this.lastRun < INTERVAL_MS || !v.videoWidth || !v.videoHeight) return false;
    this.lastRun = now;
    const found = this.detect(v);
    if (found === undefined) return false; // cena escura: não decide nada

    if (!same(found, this.candidate) || !this.since) {
      this.candidate = found;
      this.since = now;
    }
    if (same(found, this.rect)) {
      this.decided = true;
      return false;
    }
    // Só troca depois de a mesma leitura se repetir pelo tempo todo: um overlay do player
    // ou uma cena escura passageira não mexe no aspecto.
    if (now - this.since < (this.decided ? CHANGE_MS : FIRST_MS)) return false;
    this.decided = true;
    this.rect = found;
    return true;
  }

  /** Retângulo do corte em pixels de um quadro w×h (dimensões pares). */
  box(w: number, h: number) {
    const even = (n: number) => Math.round(n / 2) * 2;
    const x = this.rect ? even(this.rect.x * w) : 0;
    const y = this.rect ? even(this.rect.y * h) : 0;
    return { x, y, w: Math.max(2, w - 2 * x), h: Math.max(2, h - 2 * y) };
  }

  /** Quadro recortado (ou o próprio vídeo, sem corte). */
  apply(v: HTMLVideoElement): CanvasImageSource {
    if (!this.rect || !v.videoWidth) return v;
    const r = this.box(v.videoWidth, v.videoHeight);
    const c = (this.out ??= document.createElement("canvas"));
    if (c.width !== r.w || c.height !== r.h) {
      c.width = r.w;
      c.height = r.h;
    }
    c.getContext("2d")!.drawImage(v, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h);
    return c;
  }

  /** Retângulo com conteúdo; null = sem faixas; undefined = quadro escuro demais para decidir. */
  private detect(v: HTMLVideoElement): CropRect | null | undefined {
    const vw = v.videoWidth;
    const vh = v.videoHeight;
    const pw = PROBE_WIDTH;
    const ph = Math.max(2, Math.round((PROBE_WIDTH * vh) / vw));
    const c = (this.probe ??= document.createElement("canvas"));
    if (c.width !== pw || c.height !== ph) {
      c.width = pw;
      c.height = ph;
    }
    const g = c.getContext("2d", { willReadFrequently: true })!;
    g.drawImage(v, 0, 0, pw, ph);
    const px = g.getImageData(0, 0, pw, ph).data;

    const rows = new Uint16Array(ph);
    const cols = new Uint16Array(pw);
    for (let y = 0; y < ph; y++) {
      for (let x = 0; x < pw; x++) {
        const i = (y * pw + x) * 4;
        if (Math.max(px[i], px[i + 1], px[i + 2]) > DARK) {
          rows[y]++;
          cols[x]++;
        }
      }
    }
    const first = (a: Uint16Array, min: number) => a.findIndex((n) => n > min);
    const last = (a: Uint16Array, min: number) => a.length - 1 - [...a].reverse().findIndex((n) => n > min);
    const top = first(rows, pw * MIN_CONTENT);
    if (top < 0) return undefined; // quadro todo preto
    const bottom = last(rows, pw * MIN_CONTENT);
    const left = first(cols, ph * MIN_CONTENT);
    const right = last(cols, ph * MIN_CONTENT);

    // Letterbox/pillarbox são centralizados: usa a menor faixa de cada eixo, assim
    // uma borda escura da própria cena não desloca o corte.
    let barX = Math.min(left, pw - 1 - right) / pw;
    let barY = Math.min(top, ph - 1 - bottom) / ph;
    if (barX < MIN_BAR) barX = 0;
    if (barY < MIN_BAR) barY = 0;
    if ((1 - 2 * barX) * (1 - 2 * barY) < MIN_AREA) return undefined;
    if (!barX && !barY) return null;
    // Meio pixel da análise a mais: a borda borrada pela redução não vira um fio preto.
    if (barX) barX += 0.5 / pw;
    if (barY) barY += 0.5 / ph;

    return { x: barX, y: barY };
  }
}
