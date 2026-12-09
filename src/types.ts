export const SEVERITIES = ['critical', 'high', 'medium', 'low'] as const;
export type Severity = (typeof SEVERITIES)[number];

export type RuleCategory = 'secrets' | 'database' | 'nextjs' | 'live';

/** A single problem reported by a rule. */
export interface Finding {
  ruleId: string;
  severity: Severity;
  /** One-sentence description of what is wrong at this location. */
  message: string;
  /** Path relative to the scanned root, always with forward slashes. Absent for live findings. */
  file?: string;
  /** 1-based line number. */
  line?: number;
  /** How to fix this specific occurrence. */
  fix: string;
  docsUrl: string;
}

/** What a rule returns: a Finding without the fields the scanner fills in from the rule metadata. */
export interface RawFinding {
  message: string;
  file?: string;
  line?: number;
  /** Overrides the rule's default severity for this occurrence. */
  severity?: Severity;
  /** Overrides the rule's default fix text for this occurrence. */
  fix?: string;
}

export interface RuleMeta {
  /** Stable identifier, e.g. SUPA001. Never reuse an ID. */
  id: string;
  /** Short human title, e.g. "Service role key used in client code". */
  title: string;
  category: RuleCategory;
  /** Default severity. Individual findings may override it. */
  severity: Severity;
  /** One paragraph explaining the risk. Shown in SARIF and `--list-rules`. */
  description: string;
  /** Default fix suggestion. */
  fix: string;
}

export interface Rule extends RuleMeta {
  check(ctx: ProjectContext): RawFinding[];
}

/** Read-only view of the project being scanned. Rules only see files through this interface. */
export interface ProjectContext {
  /** Every scannable file, relative to the root, with forward slashes. Sorted. */
  readonly files: readonly string[];
  read(file: string): string;
  /** True if `file` is ignored by the project's .gitignore files. */
  isGitIgnored(file: string): boolean;
  /** True if Git currently tracks `file`; false when tracking information is unavailable. */
  isGitTracked(file: string): boolean;
}

export interface SupalintConfig {
  /** Rule IDs to disable entirely. */
  ignoreRules?: string[];
  /** Glob patterns (relative to the root) whose files are never scanned. */
  ignorePaths?: string[];
  /** Change the severity of a rule, e.g. { "SUPA008": "low" }. */
  severity?: Record<string, Severity>;
  /** Default for --fail-on. */
  failOn?: Severity | 'none';
}

export interface ScanResult {
  root: string;
  findings: Finding[];
  filesScanned: number;
  durationMs: number;
}
