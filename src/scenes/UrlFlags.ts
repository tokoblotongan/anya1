// Saklar uji lewat query URL (tanpa menyentuh main.ts). Contoh: ?shadow=low&fx=off
export function urlParam(name: string): string | null {
  try {
    return typeof location === "undefined" ? null : new URLSearchParams(location.search).get(name);
  } catch {
    return null;
  }
}
