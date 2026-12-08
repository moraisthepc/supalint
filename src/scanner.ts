import { resolve } from 'node:path';
import picomatch from 'picomatch';
import { loadConfig } from './config.js';
import { createDiskContext } from './context.js';
import { probeLive, supa011, type LiveOptions, type LiveResult } from './live/probe.js';
import { collectTables } from './rules/supa004-table-without-rls.js';
import { docsUrl, rules as defaultRules } from './rules/index.js';
import { sortFindings } from './severity.js';
import type {
  Finding,
  ProjectContext,
  RawFinding,
  Rule,
  RuleMeta,
  ScanResult,
  SupalintConfig,
} from './types.js';
import { splitLines } from './utils/text.js';

export interface ScanOptions {
  /** Config object. When omitted, supalint.config.json is loaded from the root. */
  config?: SupalintConfig;
  /** Path to a config file (ignored when `config` is given). */
  configPath?: string;
  /** Run the live API probe as well. */
  live?: LiveOptions;
  /** Override the rule set (used by tests). */
  rules?: Rule[];
}

export interface FullScanResult extends ScanResult {
  /** Rules that threw. A crashing rule never aborts the scan. */
  errors: { ruleId: string; message: string }[];
  live?: Omit<LiveResult, 'findings'>;
}

const IGNORE_COMMENT = /supalint-ignore\b([^\n]*)/;

/**
 * True when the finding's line (or the line above it) carries `supalint-ignore`, optionally
 * followed by rule IDs: `// supalint-ignore SUPA001 SUPA010`. No IDs means "ignore all rules".
 */
export function isSuppressedByComment(lines: string[], line: number, ruleId: string): boolean {
  for (const candidate of [lines[line - 1], lines[line - 2]]) {
    if (candidate === undefined) continue;
    const m = IGNORE_COMMENT.exec(candidate);
    if (!m) continue;
    const ids = (m[1] ?? '').match(/\bSUPA\d{3}\b/g);
    if (!ids || ids.includes(ruleId)) return true;
  }
  return false;
}

function toFinding(rule: RuleMeta, raw: RawFinding, config: SupalintConfig): Finding {
  const finding: Finding = {
    ruleId: rule.id,
    severity: config.severity?.[rule.id] ?? raw.severity ?? rule.severity,
    message: raw.message,
    fix: raw.fix ?? rule.fix,
    docsUrl: docsUrl(rule.id),
  };
  if (raw.file !== undefined) finding.file = raw.file;
  if (raw.line !== undefined) finding.line = raw.line;
  return finding;
}

/** Runs the static rules against a context. Pure: no file system or network access of its own. */
export function runRules(
  ctx: ProjectContext,
  config: SupalintConfig = {},
  ruleSet: Rule[] = defaultRules,
): { findings: Finding[]; errors: FullScanResult['errors'] } {
  const ignoredRules = new Set(config.ignoreRules ?? []);
  const isIgnoredPath = config.ignorePaths?.length
    ? picomatch(config.ignorePaths, { dot: true })
    : () => false;
  const findings: Finding[] = [];
  const errors: FullScanResult['errors'] = [];

  const seen = new Set<string>();

  for (const rule of ruleSet) {
    if (ignoredRules.has(rule.id)) continue;
    let raws: RawFinding[];
    try {
      raws = rule.check(ctx);
    } catch (err) {
      errors.push({ ruleId: rule.id, message: (err as Error).message });
      continue;
    }
    for (const raw of raws) {
      const key = `${rule.id}|${raw.file ?? ''}|${raw.line ?? ''}|${raw.message}`;
      if (seen.has(key)) continue;
      seen.add(key);
      if (raw.file) {
        if (isIgnoredPath(raw.file)) continue;
        if (raw.line && isSuppressedByComment(splitLines(ctx.read(raw.file)), raw.line, rule.id)) {
          continue;
        }
      }
      findings.push(toFinding(rule, raw, config));
    }
  }
  return { findings: sortFindings(findings), errors };
}

/** Scans a project directory. This is what the CLI calls. */
export async function scan(rootDir: string, options: ScanOptions = {}): Promise<FullScanResult> {
  const started = Date.now();
  const root = resolve(rootDir);
  const config = options.config ?? loadConfig(root, options.configPath);
  const ctx = await createDiskContext(root, config.ignorePaths);
  const { findings, errors } = runRules(ctx, config, options.rules);

  const result: FullScanResult = {
    root,
    findings,
    errors,
    filesScanned: ctx.files.length,
    durationMs: 0,
  };

  if (options.live && !config.ignoreRules?.includes(supa011.id)) {
    const localTables = [...collectTables(ctx).keys()]
      .filter((t) => t.startsWith('public.'))
      .map((t) => t.slice('public.'.length));
    const live = await probeLive(options.live, localTables);
    result.findings = sortFindings([
      ...result.findings,
      ...live.findings.map((raw) => toFinding(supa011, raw, config)),
    ]);
    result.live = { tablesChecked: live.tablesChecked, source: live.source };
  }

  result.durationMs = Date.now() - started;
  return result;
}
