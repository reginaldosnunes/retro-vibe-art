import { useEffect } from "react";

import { AppSidebar } from "@/components/app-sidebar";
import { Preview } from "@/components/preview";
import { PreviewToolbar } from "@/components/preview-toolbar";
import { StatusBar } from "@/components/status-bar";
import { SIDEBAR_COOKIE_NAME, SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { Toaster } from "@/components/ui/sonner";
import { engine } from "@/engine/engine";
import { useLang } from "@/i18n";

// Estado aberto/recolhido do painel, salvo em cookie pelo SidebarProvider.
const sidebarDefaultOpen = !document.cookie.includes(`${SIDEBAR_COOKIE_NAME}=false`);

const isTyping = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
// Espaço tem uso próprio nesses elementos (abrir select, digitar).
const ownsSpace = (t: EventTarget | null) =>
  t instanceof HTMLElement && (isTyping(t) || !!t.closest("[role=combobox], [role=listbox], [role=dialog]"));

function useShortcuts() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === "KeyF" && !isTyping(e.target)) {
        e.preventDefault();
        engine.toggleFullscreen();
      } else if (e.code === "KeyR" && !isTyping(e.target)) {
        e.preventDefault();
        engine.toggleRecording(); // só age com câmera, captura de tela ou emulador
      } else if (e.code === "Space" && !ownsSpace(e.target)) {
        // Como num player: Espaço é play/pause mesmo com um botão focado.
        e.preventDefault();
        engine.togglePlay();
      }
    };
    // Impede que o botão focado também seja "clicado" pelo Espaço (ativação ocorre no keyup).
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space" && !ownsSpace(e.target)) e.preventDefault();
    };
    // Soltar arquivo fora da área de preview não deve abrir o arquivo no navegador.
    const block = (e: DragEvent) => e.preventDefault();
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("dragover", block);
    window.addEventListener("drop", block);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("dragover", block);
      window.removeEventListener("drop", block);
    };
  }, []);
}

export default function App() {
  useShortcuts();
  // Re-renderiza a árvore inteira ao trocar de idioma (nenhum componente é memoizado).
  useLang();

  return (
    <SidebarProvider defaultOpen={sidebarDefaultOpen} className="h-svh overflow-hidden">
      <AppSidebar />
      <SidebarInset className="h-svh min-w-0 overflow-hidden">
        <PreviewToolbar />
        <Preview />
        <StatusBar />
      </SidebarInset>
      <Toaster position="bottom-right" />
    </SidebarProvider>
  );
}
