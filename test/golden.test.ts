import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { loadTools } from '../src/tools/database/definitions.ts';

// The golden questions (evals/golden.json) must only name tools, parameters and enum values that
// exist in testdb/tools.json, or the eval would fail for the wrong reason.
const toolsPath = fileURLToPath(new URL('../testdb/tools.json', import.meta.url));
const goldenPath = fileURLToPath(new URL('../evals/golden.json', import.meta.url));

interface Golden {
  id: string;
  question: string;
  route?: string;
  tools?: string[];
  anyTools?: string[];
  arguments?: Record<string, Record<string, unknown>>;
}

describe('golden questions', () => {
  it('reference real tools, parameters and enum values, with unique ids', async () => {
    const set = await loadTools(toolsPath);
    const { questions } = JSON.parse(await readFile(goldenPath, 'utf8')) as { questions: Golden[] };
    assert.ok(questions.length >= 10);
    assert.equal(new Set(questions.map((q) => q.id)).size, questions.length, 'ids must be unique');

    for (const q of questions) {
      assert.ok(q.question.trim(), `${q.id} has no question`);
      if (q.route) assert.ok(['database', 'documents', 'general', 'clarify'].includes(q.route), `${q.id} route`);
      for (const name of [...(q.tools ?? []), ...(q.anyTools ?? []), ...Object.keys(q.arguments ?? {})]) {
        assert.ok(
          set.tools.some((t) => t.name === name),
          `${q.id} names unknown tool ${name}`,
        );
      }
      for (const [toolName, args] of Object.entries(q.arguments ?? {})) {
        const tool = set.tools.find((t) => t.name === toolName)!;
        for (const [param, value] of Object.entries(args)) {
          const p = tool.parameters.find((x) => x.name === param);
          assert.ok(p, `${q.id}: ${toolName} has no parameter ${param}`);
          if (p.enum) assert.ok(p.enum.includes(value as never), `${q.id}: ${param}=${String(value)} isn't allowed`);
        }
      }
    }
  });

  it('cover every tool at least once', async () => {
    const set = await loadTools(toolsPath);
    const { questions } = JSON.parse(await readFile(goldenPath, 'utf8')) as { questions: Golden[] };
    const covered = new Set(questions.flatMap((q) => (q.tools ?? []).concat(q.anyTools ?? [])));
    const missing = set.tools.filter((t) => !covered.has(t.name)).map((t) => t.name);
    assert.deepEqual(missing, []);
  });
});
