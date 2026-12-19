import { useSyncExternalStore } from "react";

import { engine, type EngineState } from "./engine";

/** Estado do motor para a UI. Re-renderiza só quando o snapshot muda. */
export function useEngine(): EngineState {
  return useSyncExternalStore(engine.subscribe, engine.getSnapshot);
}
