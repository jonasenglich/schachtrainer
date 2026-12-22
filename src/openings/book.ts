import type { Opening } from './types';

export interface OpeningBook {
  all: Opening[];
  /** Name (englisch oder deutsch), ECO-Code oder Zugfolge (deutsche/englische Kürzel); Hauptlinien zuerst. */
  search(query: string, limit?: number): Opening[];
  byId(id: string): Opening | null;
  /** Benannte Eröffnung am weitesten entlang der Zugfolge (UCI ab Grundstellung); null, wenn keine passt. */
  nameOf(history: string[]): Opening | null;
  /** Liegt die ganze Zugfolge auf einer Buchlinie? (Zugumstellungen zählen über die Stellung.) */
  isTheory(history: string[]): boolean;
  /** Buchzüge in der Stellung nach `history`, häufigste (meiste Varianten) zuerst. */
  continuations(history: string[]): { uci: string; count: number }[];
  /** Alle Varianten derselben Familie (gleicher Name vor dem Doppelpunkt). */
  family(name: string): Opening[];
}

/** STUB: lädt die Daten als eigenes Paket (dynamischer Import, offline mit zwischengespeichert). */
export function loadBook(): Promise<OpeningBook> {
  return Promise.resolve({
    all: [], search: () => [], byId: () => null, nameOf: () => null,
    isTheory: () => false, continuations: () => [], family: () => [],
  });
}

/** STUB: deutscher Anzeigename, sonst der englische. */
export function displayName(o: Opening): string {
  return o.name;
}
