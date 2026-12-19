// i18n mínimo, sem dependências: dicionários pt/en, t() com variáveis e um hook
// para a UI re-renderizar ao trocar de idioma.
import { useSyncExternalStore } from "react";

import { en } from "./en";
import { pt, type MessageKey } from "./pt";

export type { MessageKey };
export type Lang = "pt" | "en";
export type Vars = Record<string, string | number>;

export const LANGS: { id: Lang; label: string; name: string }[] = [
  { id: "pt", label: "PT", name: "Português" },
  { id: "en", label: "EN", name: "English" },
];

const STORAGE_KEY = "retrovibe.lang";
const DICTS: Record<Lang, Record<MessageKey, string>> = { pt, en };

/** Escolha salva; senão o idioma do navegador (pt* → português, qualquer outro → inglês). */
function detect(): Lang {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved === "pt" || saved === "en") return saved;
  const prefs = navigator.languages?.length ? navigator.languages : [navigator.language];
  return prefs.some((l) => l?.toLowerCase().startsWith("pt")) ? "pt" : "en";
}

let lang: Lang = detect();
const listeners = new Set<() => void>();

export function t(key: MessageKey, vars?: Vars): string {
  const text: string = DICTS[lang][key] ?? pt[key] ?? key;
  return vars ? text.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : text;
}

/** Testa se uma string é uma chave conhecida (ex.: rótulos de grupos vindos de dados). */
export function hasKey(key: string): key is MessageKey {
  return key in pt;
}

export function getLang() {
  return lang;
}

function applyToDocument() {
  document.documentElement.lang = lang === "pt" ? "pt-BR" : "en";
  document.title = t("app.title");
}

export function setLang(next: Lang) {
  if (next === lang) return;
  lang = next;
  localStorage.setItem(STORAGE_KEY, next);
  applyToDocument();
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Idioma atual; o componente re-renderiza quando ele muda. */
export function useLang() {
  return useSyncExternalStore(subscribe, getLang);
}

applyToDocument();
