# Contributing to supalint

Thanks for helping. supalint is only as good as the mistakes it knows about, so every new rule, false-positive fix and doc improvement makes it more useful.

Issues and pull requests in English or Portuguese are both welcome.

- [Set up](#set-up)
- [Adding a new rule (step by step)](#adding-a-new-rule-step-by-step)
- [Fixing a false positive or a false negative](#fixing-a-false-positive-or-a-false-negative)
- [Pull request checklist](#pull-request-checklist)
- [Project layout](#project-layout)
- [Releasing](#releasing)

## Set up

You need Node.js 22 or newer for development (the published CLI runs on Node.js 20+).

```bash
git clone https://github.com/<your-user>/supalint.git
cd supalint
npm install
npm test          # vitest
npm run lint      # eslint + prettier --check
npm run typecheck # tsc
npm run build     # tsup -> dist/
```

Try the CLI on the fixtures:

```bash
npm run build
node dist/cli.js test/fixtures/vulnerable   # should report every rule
node dist/cli.js test/fixtures/secure       # should report nothing
```

## Adding a new rule (step by step)

This is the main way to contribute. As a running example, we will add a rule that flags a Stripe secret key used in client code.

### 1. Pick an issue (or open one)

Look for issues labelled [`new rule`](https://github.com/moraisthepc/supalint/labels/new%20rule) or [`good first issue`](https://github.com/moraisthepc/supalint/labels/good%20first%20issue), and leave a comment so nobody else starts the same one. For a rule that is not in the tracker yet, open a [new rule request](https://github.com/moraisthepc/supalint/issues/new?template=new_rule.yml) first: it is quicker to agree on scope and severity before writing code.

A good rule:

- catches a mistake that **leaks data or grants access** in real apps,
- can be detected from files alone (or with the anon key, for live rules),
- has few false positives, or reports at a low severity when it is a heuristic.

### 2. Choose the next ID

Rule IDs are sequential and never reused. Look at [`src/rules/index.ts`](src/rules/index.ts) (and `src/live/probe.ts`) for the highest ID and take the next one, e.g. `SUPA012`.

Severity guide:

| Severity   | Use when                                                                            |
| ---------- | ----------------------------------------------------------------------------------- |
| `critical` | Anyone on the internet can read or change other users' data, or get admin access.   |
| `high`     | Serious exposure that needs one more condition (a logged-in account, a second bug). |
| `medium`   | Risky pattern that is sometimes intentional, or a heuristic that may be wrong.      |
| `low`      | Hardening and defence in depth.                                                     |

### 3. Create the rule file

Create `src/rules/supa012-stripe-key-in-client.ts`:

```ts
import type { RawFinding, Rule } from '../types.js';
import { isClientFile, stripJsComments } from '../utils/js.js';
import { matchLines } from './helpers.js';

const STRIPE_SECRET = /\b(?:sk|rk)_live_[A-Za-z0-9]{10,}/g;

export const supa012: Rule = {
  id: 'SUPA012',
  title: 'Stripe secret key in client code',
  category: 'secrets',
  severity: 'critical',
  description:
    'Stripe secret and restricted keys can create charges, issue refunds and read customer data. In client code they are shipped to every visitor.',
  fix: 'Move Stripe calls to a route handler or server action, keep the key in a server-only environment variable and roll the key in the Stripe dashboard.',
  check(ctx) {
    const findings: RawFinding[] = [];
    for (const file of ctx.files) {
      const code = ctx.read(file);
      if (!isClientFile(file, code)) continue;
      for (const { line } of matchLines(stripJsComments(code), STRIPE_SECRET)) {
        findings.push({ file, line, message: 'Stripe secret key in a client component.' });
      }
    }
    return findings;
  },
};
```

What you get for free from the scanner, so you do not need to handle it in the rule:

- `supalint-ignore` comments, `ignorePaths`, `ignoreRules` and severity overrides,
- `docsUrl` and the default `fix` text (override `fix` or `severity` per finding only when it adds something),
- deduplication and sorting,
- error isolation: if your rule throws, the scan continues and reports the error.

Useful helpers:

| Helper                        | What it does                                                                                                                                                     |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ctx.files`, `ctx.read(file)` | Every scannable file (relative path, forward slashes) and its content                                                                                            |
| `ctx.isGitIgnored(file)`      | Whether `.gitignore` covers the file                                                                                                                             |
| `schemaStatements(ctx)`       | Every SQL statement in `supabase/migrations` and `supabase/schema.sql`, with file and line, comments removed; `normalized` is lowercased with `$$` bodies masked |
| `matchLines(text, regex)`     | Line number of every match                                                                                                                                       |
| `isClientFile(file, code)`    | Heuristic for code that ends up in the browser                                                                                                                   |
| `stripJsComments(code)`       | Blanks out comments, keeping line numbers                                                                                                                        |
| `matchParen`, `splitTopLevel` | Small parsing helpers for arguments and SQL value lists                                                                                                          |

Rules must be **pure**: read files through `ctx` only, no network, no `fs`, no global state. That keeps them fast and testable.

### 4. Register it

Add it to the list in [`src/rules/index.ts`](src/rules/index.ts):

```ts
import { supa012 } from './supa012-stripe-key-in-client.js';

export const rules: Rule[] = [
  // ...
  supa012,
];
```

### 5. Write the tests

Create `test/rules/supa012.test.ts`. Each rule needs **positive cases** (what it must catch) and **obvious false positives** (what it must not catch):

```ts
import { describe, expect, it } from 'vitest';
import { check } from '../helpers.js';

const KEY = ['sk', 'live', 'FAKEFAKEFAKEFAKE1234'].join('_');

describe('SUPA012 Stripe secret key in client code', () => {
  it('flags a live secret key in a "use client" file', () => {
    const findings = check('SUPA012', { 'app/pay.tsx': `'use client';\nconst k = '${KEY}';` });
    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({ line: 2, severity: 'critical' });
  });

  it('does not flag publishable keys', () => {
    expect(
      check('SUPA012', { 'app/pay.tsx': `'use client';\nconst k = 'pk_live_abc123abc123';` }),
    ).toEqual([]);
  });

  it('does not flag server code', () => {
    expect(check('SUPA012', { 'app/api/pay/route.ts': `const k = '${KEY}';` })).toEqual([]);
  });
});
```

`check(ruleId, files)` runs one rule against an in-memory project, so tests do not touch the disk.

**Never commit anything that looks like a real secret.** Build fake keys at runtime, as above, so GitHub push protection and secret scanners do not fire on the repository.

### 6. Update the fixtures

- Add something to [`test/fixtures/vulnerable`](test/fixtures/vulnerable) that triggers the new rule. `test/fixtures.test.ts` fails until every rule fires there.
- Add a tricky but correct example to [`test/fixtures/secure`](test/fixtures/secure) if it helps guard against a false positive. That project must stay at zero findings.
- Update the inline snapshot: `npx vitest run -u`, then check the diff is what you expect.

### 7. Document it

1. Copy an existing page, e.g. [`docs/rules/SUPA007.md`](docs/rules/SUPA007.md), to `docs/rules/SUPA012.md`. Keep the sections: what it detects, why it matters, vulnerable code, fixed code, false positives, references.
2. Add a row to the rules table in [`README.md`](README.md) and [`README.pt-BR.md`](README.pt-BR.md). (If you do not speak Portuguese, copy the English line; a maintainer will translate it.)
3. Add a line under `Unreleased` in [`CHANGELOG.md`](CHANGELOG.md).

`test/docs.test.ts` checks that every rule has a docs page and a README row.

### 8. Run everything and open the PR

```bash
npm run lint && npm run typecheck && npm test && npm run build
node dist/cli.js test/fixtures/vulnerable --fail-on none
```

Then open a pull request. The template has a short checklist.

## Fixing a false positive or a false negative

1. Reproduce it with the smallest possible test in the rule's test file (`test/rules/supa00X.test.ts`).
2. Watch the test fail, fix the rule, watch it pass.
3. If the pattern is common in real projects, also add it to a fixture.

When a precise fix is not possible, prefer missing a rare case over flagging common correct code. Noisy rules get disabled, and then they catch nothing.

## Pull request checklist

- [ ] `npm run lint`, `npm run typecheck`, `npm test` and `npm run build` pass
- [ ] New behaviour has tests, including at least one false positive case
- [ ] Docs page, README tables and CHANGELOG updated (for rules)
- [ ] No real secrets, tokens or personal data anywhere in the diff

Keep pull requests focused: one rule or one fix per PR is easiest to review.

## Project layout

```text
src/
  cli.ts              entry point for the `supalint` binary
  run.ts              argument parsing and exit codes
  scanner.ts          loads files, runs rules, applies config and ignore comments
  context.ts          file listing and .gitignore handling
  config.ts           supalint.config.json loading and validation
  rules/              one file per rule + index.ts (the registry) + helpers.ts
  live/probe.ts       the optional --live check (SUPA011)
  reporters/          pretty, json and sarif output
  utils/              SQL, JS, JWT and text helpers
test/
  rules/              one test file per rule
  fixtures/           vulnerable and secure sample projects
docs/rules/           one page per rule
action.yml            the GitHub Action
```

## Releasing

Maintainers only:

1. Move the `Unreleased` entries in `CHANGELOG.md` under a new version heading.
2. `npm version <patch|minor|major>` (creates the commit and the `vX.Y.Z` tag).
3. `git push --follow-tags`. The release workflow runs the tests and publishes to npm with provenance.
4. Move the major tag used by the GitHub Action: `git tag -f v1 && git push -f origin v1`.

## Code of conduct

This project follows the [Contributor Covenant](CODE_OF_CONDUCT.md). Be kind, assume good intent, and remember that everyone here is volunteering their time.
