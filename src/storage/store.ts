/** Liest einen JSON-Wert. Gibt `fallback` zurück bei fehlendem Schlüssel, kaputtem JSON oder wenn localStorage wirft. */
export function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

/** Speichert einen JSON-Wert. Fehler (z. B. QuotaExceeded, Privatmodus) werden verschluckt. */
export function saveJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Speichern ist best effort.
  }
}

