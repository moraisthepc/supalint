import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { allRuleMeta } from '../src/rules/index.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = (file: string) => readFileSync(root + file, 'utf8');

describe('documentation', () => {
  it.each(allRuleMeta.map((r) => [r.id]))('%s has a docs page with a matching title', (id) => {
    const path = `docs/rules/${id}.md`;
    expect(existsSync(root + path), `${path} is missing`).toBe(true);
    expect(read(path).split('\n')[0]).toMatch(new RegExp(`^# ${id}: `));
  });

  it.each(['README.md', 'README.pt-BR.md'])('%s lists every rule in the rules table', (file) => {
    const readme = read(file);
    for (const rule of allRuleMeta) {
      expect(readme, `${rule.id} missing from ${file}`).toContain(
        `[${rule.id}](docs/rules/${rule.id}.md)`,
      );
    }
  });

  it('rule IDs are unique and sequential', () => {
    const ids = allRuleMeta.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
    ids.forEach((id, i) => expect(id).toBe(`SUPA${String(i + 1).padStart(3, '0')}`));
  });

  it('every rule has a title, description and fix', () => {
    for (const rule of allRuleMeta) {
      expect(rule.title.length, rule.id).toBeGreaterThan(5);
      expect(rule.description.length, rule.id).toBeGreaterThan(40);
      expect(rule.fix.length, rule.id).toBeGreaterThan(20);
    }
  });
});
