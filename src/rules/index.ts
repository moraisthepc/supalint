import type { Rule, RuleMeta } from '../types.js';
import { supa011 } from '../live/probe.js';
import { supa001 } from './supa001-service-role-in-client.js';
import { supa002 } from './supa002-hardcoded-service-jwt.js';
import { supa003 } from './supa003-env-not-ignored.js';
import { supa004 } from './supa004-table-without-rls.js';
import { supa005 } from './supa005-permissive-policy.js';
import { supa006 } from './supa006-security-definer-search-path.js';
import { supa007 } from './supa007-public-storage-bucket.js';
import { supa008 } from './supa008-route-without-auth.js';
import { supa009 } from './supa009-missing-security-headers.js';
import { supa010 } from './supa010-service-client-in-component.js';
import { supa012 } from './supa012-server-action-without-auth.js';

/** Static rules, run on every scan. Add new rules here. */
export const rules: Rule[] = [
  supa001,
  supa002,
  supa003,
  supa004,
  supa005,
  supa006,
  supa007,
  supa008,
  supa009,
  supa010,
  supa012,
];

/** Metadata for every rule, including the ones that only run with --live. */
export const allRuleMeta: RuleMeta[] = [...rules, supa011].sort((a, b) => a.id.localeCompare(b.id));

export const DOCS_BASE = 'https://github.com/moraisthepc/supalint/blob/main/docs/rules';

export function docsUrl(ruleId: string): string {
  return `${DOCS_BASE}/${ruleId}.md`;
}

export function getRuleMeta(ruleId: string): RuleMeta | undefined {
  return allRuleMeta.find((r) => r.id === ruleId);
}
