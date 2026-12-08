import pc from 'picocolors';
import { countBySeverity } from '../severity.js';
import { getRuleMeta } from '../rules/index.js';
import { SEVERITIES, type Finding, type Severity } from '../types.js';
import type { FullScanResult } from '../scanner.js';

type Colors = ReturnType<typeof pc.createColors>;

const ICONS: Record<Severity, string> = { critical: '✖', high: '✖', medium: '▲', low: '●' };

function paint(c: Colors, severity: Severity, text: string): string {
  switch (severity) {
    case 'critical':
      return c.bold(c.red(text));
    case 'high':
      return c.red(text);
    case 'medium':
      return c.yellow(text);
    case 'low':
      return c.blue(text);
  }
}

export interface PrettyOptions {
  color?: boolean;
  /** Reads a source line for the snippet. Omit to skip snippets. */
  readLine?: (file: string, line: number) => string | undefined;
}

export function formatPretty(result: FullScanResult, options: PrettyOptions = {}): string {
  const c = pc.createColors(options.color ?? pc.isColorSupported);
  const out: string[] = [''];

  for (const severity of SEVERITIES) {
    const group = result.findings.filter((f) => f.severity === severity);
    if (group.length === 0) continue;
    out.push(paint(c, severity, ` ${severity.toUpperCase()} (${group.length}) `));
    out.push('');
    for (const f of group) out.push(...formatFinding(c, f, options));
  }

  for (const err of result.errors) {
    out.push(c.yellow(`  ! Rule ${err.ruleId} crashed and was skipped: ${err.message}`));
    out.push('');
  }

  out.push(formatSummary(c, result));
  return out.join('\n') + '\n';
}

function formatFinding(c: Colors, f: Finding, options: PrettyOptions): string[] {
  const title = getRuleMeta(f.ruleId)?.title ?? '';
  const lines = [`  ${paint(c, f.severity, ICONS[f.severity])} ${c.bold(f.ruleId)}  ${title}`];
  if (f.file) {
    const location = f.line ? `${f.file}:${f.line}` : f.file;
    lines.push(`    ${c.cyan(location)}`);
    const source = f.line ? options.readLine?.(f.file, f.line) : undefined;
    if (source !== undefined && source.trim()) {
      const snippet =
        source.trim().length > 110 ? source.trim().slice(0, 107) + '...' : source.trim();
      lines.push(`    ${c.dim(`${f.line} │`)} ${c.dim(snippet)}`);
    }
  }
  lines.push(`    ${f.message}`);
  lines.push(`    ${c.green('Fix:')} ${f.fix}`);
  lines.push(`    ${c.dim(`Docs: ${f.docsUrl}`)}`);
  lines.push('');
  return lines;
}

function formatSummary(c: Colors, result: FullScanResult): string {
  const counts = countBySeverity(result.findings);
  const total = result.findings.length;
  const scanned = `${result.filesScanned} file${result.filesScanned === 1 ? '' : 's'} scanned in ${result.durationMs}ms`;
  const live = result.live
    ? `\n  Live check: ${result.live.tablesChecked.length} table(s) probed with the anon key (source: ${result.live.source}).`
    : '';
  if (total === 0) {
    return `${c.green(c.bold('✔ No problems found.'))} ${c.dim(scanned)}${live}\n`;
  }
  const parts = SEVERITIES.filter((s) => counts[s] > 0).map((s) =>
    paint(c, s, `${counts[s]} ${s}`),
  );
  const word = total === 1 ? 'problem' : 'problems';
  return `${c.bold(`✖ ${total} ${word}`)} (${parts.join(', ')}) ${c.dim(`· ${scanned}`)}${live}\n`;
}
