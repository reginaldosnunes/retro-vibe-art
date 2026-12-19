// Contrato entre o engine e um emulador. Cada biblioteca (jsnes, e no futuro
// Nostalgist.js etc.) vive atrás de um adaptador; o engine só conhece isto.

export type PadButton = "up" | "down" | "left" | "right" | "a" | "b" | "start" | "select";

export interface EmulatorAdapter {
  /** Nome curto do sistema, para a interface ("NES"). */
  readonly system: string;
  /** Canvas com o quadro atual, no tamanho nativo do console. */
  readonly canvas: HTMLCanvasElement;
  /** Linhas de vídeo do console (ajusta as linhas virtuais do CRT). */
  readonly nativeLines: number;
  /** Proporção da imagem numa TV (largura / altura), corrigindo pixels não quadrados. */
  readonly displayAspect: number;
  /** Saída de áudio, para levar o som também à gravação. */
  readonly audio: { ctx: AudioContext; node: AudioNode } | null;
  readonly paused: boolean;

  /** Chamado sempre que um quadro novo é desenhado no canvas. */
  onFrame: (() => void) | null;
  /** Chamado se a emulação falhar (ROM corrompida, mapper não suportado em tempo de execução…). */
  onError: ((e: Error) => void) | null;

  /** Carrega a ROM e liga o console (pausado até start()). Lança erro se a ROM for inválida. */
  load(rom: Uint8Array): Promise<void>;
  start(): void;
  pause(): void;
  /** Reinicia o jogo (como o botão reset/power). */
  reset(): void;
  setButton(player: 1 | 2, button: PadButton, down: boolean): void;
  /** Solta todos os botões (ao perder o foco, para nada ficar "preso"). */
  releaseAll(): void;
  destroy(): void;
}

export interface EmulatorSystem {
  id: string;
  name: string;
  /** Extensões de arquivo aceitas, com ponto (".nes"). */
  extensions: string[];
  /** Cria o adaptador; carregado sob demanda (a biblioteca só é baixada aqui). */
  create(): Promise<EmulatorAdapter>;
}
