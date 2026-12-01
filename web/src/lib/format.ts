/** Display helpers. Cell values use the server's own formatter, so tables match the answer text. */

export { EMPTY_VALUE, formatValue } from '../../../src/merge/merge.ts';
export type { MergeOptions } from '../../../src/merge/merge.ts';

export function formatDuration(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || !Number.isFinite(ms)) return '';
  if (ms < 1000) return `${Math.round(ms)} ms`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(ms < 10_000 ? 1 : 0)} s`;
  const minutes = Math.floor(ms / 60_000);
  return `${minutes} min ${Math.round((ms % 60_000) / 1000)} s`;
}

export function formatPercent(probability: number | null | undefined): string {
  if (probability === null || probability === undefined || !Number.isFinite(probability)) return '–';
  return `${Math.round(probability * 100)}%`;
}

export function timeAgo(iso: string, now: number = Date.now()): string {
  const seconds = Math.round((now - Date.parse(iso)) / 1000);
  if (!Number.isFinite(seconds)) return '';
  if (seconds < 45) return 'just now';
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  return days === 1 ? 'yesterday' : `${days} days ago`;
}

/** Argument values as short text: null → "any", strings as they are. */
export function formatArg(value: unknown): string {
  if (value === null || value === undefined) return 'any';
  if (typeof value === 'string') return value;
  return JSON.stringify(value);
}

export const NUMERIC_FORMATS = new Set(['currency', 'number', 'integer', 'percent']);

/**
 * The value a column sorts and filters on: numbers for numeric formats (Postgres sends numeric
 * columns as strings), text otherwise, undefined for empty cells so they sort last.
 */
export function sortableValue(value: unknown, format: string | undefined): number | string | undefined {
  if (value === null || value === undefined || value === '') return undefined;
  if (format && NUMERIC_FORMATS.has(format)) {
    const num = typeof value === 'number' ? value : Number(value);
    return Number.isFinite(num) ? num : undefined;
  }
  if (format === 'boolean') return value === true || value === 1 || value === 't' || value === 'true' ? 1 : 0;
  return typeof value === 'string' ? value : JSON.stringify(value);
}

/** Ascending comparison of two sortable values; the table reverses it for descending. */
export function compareSortable(a: number | string | undefined, b: number | string | undefined): number {
  if (a === b) return 0;
  if (a === undefined) return 1;
  if (b === undefined) return -1;
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' });
}
