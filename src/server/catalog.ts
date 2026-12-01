/**
 * What GET /tools returns: the tools the agent can run, described for people (the web UI's
 * catalog and suggestions), plus how values are formatted. SQL is included only when SHOW_SQL is
 * on, the same rule as step events. Connection strings and environment variable names never are.
 */

import type { MergeOptions } from '../merge/merge.ts';
import type { OutputField, ToolParameter, ToolSet } from '../tools/database/definitions.ts';

export interface CatalogTool {
  name: string;
  description: string;
  source: string;
  engine: string;
  parameters: ToolParameter[];
  output: OutputField[];
  resultDescription: string | null;
  maxRows: number | null;
  example: Record<string, string | number | boolean | null> | null;
  questions: string[];
  /** Present only when SHOW_SQL is on. */
  sql?: string;
}

export interface Catalog {
  tools: CatalogTool[];
  /** How merge fields and the UI format values (LOCALE, CURRENCY, TIMEZONE). */
  format: MergeOptions;
  showSql: boolean;
  documents: { enabled: boolean; description: string };
}

export function buildCatalog(
  tools: ToolSet | null,
  options: { format: MergeOptions; showSql: boolean; documents: { enabled: boolean; description: string } },
): Catalog {
  const engines = new Map(tools?.sources.map((s) => [s.name, s.engine]) ?? []);
  return {
    tools: (tools?.tools ?? []).map((tool) => {
      const entry: CatalogTool = {
        name: tool.name,
        description: tool.description.trim(),
        source: tool.source,
        engine: engines.get(tool.source) ?? 'unknown',
        parameters: tool.parameters,
        output: tool.output,
        resultDescription: tool.resultDescription ?? null,
        maxRows: tool.maxRows ?? null,
        example: tool.example ?? null,
        questions: tool.questions ?? [],
      };
      if (options.showSql) entry.sql = tool.sql.trim();
      return entry;
    }),
    format: options.format,
    showSql: options.showSql,
    documents: options.documents,
  };
}
