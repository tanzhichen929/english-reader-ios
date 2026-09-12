export function read(key, fallback) { try { return localStorage.getItem(key) ?? fallback; } catch { return fallback; } }
export function save(key, value) { try { localStorage.setItem(key, value); return true; } catch { return false; } }
export function lines(text) { return text.split(/\r?\n/).map(s => s.trim()).filter(Boolean); }
