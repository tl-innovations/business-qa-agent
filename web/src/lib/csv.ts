/** Rows → CSV (RFC 4180): raw values, one column per output field, headers from the labels. */

import type { OutputField } from '../../../src/tools/database/definitions.ts';
import { toText } from '../../../src/text.ts';

export function toCsv(fields: OutputField[], rows: Array<Record<string, unknown>>): string {
  const header = fields.map((f) => cell(f.label ?? f.name)).join(',');
  const body = rows.map((row) => fields.map((f) => cell(row[f.name])).join(','));
  return [header, ...body].join('\r\n') + '\r\n';
}

function cell(value: unknown): string {
  if (value === null || value === undefined) return '';
  const text = toText(value);
  // Formula injection: a cell starting with = + - @ runs as a formula in spreadsheet apps.
  const safe = /^[=+\-@\t\r]/.test(text) && !/^-?\d+(\.\d+)?$/.test(text) ? `'${text}` : text;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** A file name from a call id: "open_pipeline_by_rep" → "open_pipeline_by_rep.csv". */
export function csvFileName(callId: string): string {
  return `${callId.replace(/[^a-z0-9_-]+/gi, '_') || 'data'}.csv`;
}
