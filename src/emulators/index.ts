// Sistemas disponíveis. Para testar outra biblioteca, basta um novo adaptador aqui.
import type { EmulatorSystem } from "./types";

export type { EmulatorAdapter, PadButton } from "./types";

export const SYSTEMS: EmulatorSystem[] = [
  {
    id: "nes",
    name: "NES",
    extensions: [".nes"],
    create: async () => new (await import("./jsnes-adapter")).JsnesAdapter(),
  },
];

/** Valor para o atributo accept de um <input type=file>. */
export const ROM_ACCEPT = SYSTEMS.flatMap((s) => s.extensions).join(",");

export function systemForFile(name: string): EmulatorSystem | undefined {
  const lower = name.toLowerCase();
  return SYSTEMS.find((s) => s.extensions.some((ext) => lower.endsWith(ext)));
}
