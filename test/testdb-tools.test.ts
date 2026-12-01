import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { validateArguments } from '../src/tools/database/arguments.ts';
import { loadTools } from '../src/tools/database/definitions.ts';

// The tools for the field-service test database in testdb/. No database is needed here;
// `npm run tools:check -- --run` runs them against the real thing.
const path = fileURLToPath(new URL('../testdb/tools.json', import.meta.url));

describe('testdb tools file', () => {
  it('validates with the tools loader and uses the one postgres source', async () => {
    const set = await loadTools(path);
    assert.deepEqual(
      set.sources.map((s) => [s.name, s.engine, s.connectionEnv]),
      [['service', 'postgres', 'SERVICE_DATABASE_URL']],
    );
    assert.ok(set.tools.length >= 10, `expected at least 10 tools, found ${set.tools.length}`);
  });

  it('gives every tool an example whose arguments are valid', async () => {
    const set = await loadTools(path);
    for (const tool of set.tools) {
      assert.ok(tool.example, `${tool.name} has no example`);
      assert.doesNotThrow(() => validateArguments(tool, tool.example), `${tool.name}'s example arguments are invalid`);
    }
  });

  it('states result order and formats every output field', async () => {
    const set = await loadTools(path);
    for (const tool of set.tools) {
      assert.ok(tool.resultDescription?.trim(), `${tool.name} has no resultDescription`);
      for (const field of tool.output) assert.ok(field.format, `${tool.name}.${field.name} has no format`);
    }
  });
});
