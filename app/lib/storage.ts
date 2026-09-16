import type { SignatureGraphic } from './types';

const KEY = 'palm-sign-history-v1';

export function loadHistory(): SignatureGraphic[] {
  if (typeof window === 'undefined') return [];
  try {
    const value = window.localStorage.getItem(KEY);
    if (!value) return [];
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.filter(isGraphic) : [];
  } catch { return []; }
}

export function saveHistory(items: SignatureGraphic[]): void {
  if (typeof window === 'undefined') return;
  try { window.localStorage.setItem(KEY, JSON.stringify(items.slice(0, 12))); } catch { /* storage may be disabled */ }
}

function isGraphic(value: unknown): value is SignatureGraphic {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return typeof v.id === 'string' && typeof v.createdAt === 'string' && typeof v.svg === 'string' && typeof v.style === 'string' && typeof v.color === 'string';
}
