import { join, relative } from 'node:path';
import { allRuleMeta, docsUrl } from '../rules/index.js';
import type { FullScanResult } from '../scanner.js';
import type { Severity } from '../types.js';

/** SARIF levels understood by GitHub code scanning. */
const LEVEL: Record<Severity, 'error' | 'warning' | 'note'> = {
  critical: 'error',
  high: 'error',
  medium: 'warning',
  low: 'note',
};

/** GitHub maps this 0–10 score to its Critical/High/Medium/Low security severity labels. */
const SECURITY_SEVERITY: Record<Severity, string> = {
  critical: '9.5',
  high: '8.0',
  medium: '5.5',
  low: '3.0',
};

export interface SarifOptions {
  /**
   * Directory that artifact URIs are relative to. GitHub code scanning resolves them from the
   * repository root, so the CLI passes the current directory. Defaults to the scanned root.
   */
  baseDir?: string;
}

export function formatSarif(
  result: FullScanResult,
  version: string,
  options: SarifOptions = {},
): string {
  const toUri = (file: string) =>
    relative(options.baseDir ?? result.root, join(result.root, file)).replaceAll('\\', '/');
  const sarif = {
    $schema: 'https://json.schemastore.org/sarif-2.1.0.json',
    version: '2.1.0',
    runs: [
      {
        tool: {
          driver: {
            name: 'supalint',
            version,
            semanticVersion: version,
            informationUri: 'https://github.com/moraisthepc/supalint',
            rules: allRuleMeta.map((rule) => ({
              id: rule.id,
              name: rule.title
                .replace(/[^A-Za-z0-9]+/g, ' ')
                .trim()
                .replace(/ (\w)/g, (_, ch: string) => ch.toUpperCase()),
              shortDescription: { text: rule.title },
              fullDescription: { text: rule.description },
              help: {
                text: rule.fix,
                markdown: `${rule.fix}\n\n[Rule documentation](${docsUrl(rule.id)})`,
              },
              helpUri: docsUrl(rule.id),
              defaultConfiguration: { level: LEVEL[rule.severity] },
              properties: {
                tags: ['security', rule.category],
                precision: rule.id === 'SUPA008' ? 'medium' : 'high',
                'security-severity': SECURITY_SEVERITY[rule.severity],
              },
            })),
          },
        },
        results: result.findings.map((f) => ({
          ruleId: f.ruleId,
          ruleIndex: allRuleMeta.findIndex((r) => r.id === f.ruleId),
          level: LEVEL[f.severity],
          message: { text: `${f.message} ${f.fix}` },
          ...(f.file
            ? {
                locations: [
                  {
                    physicalLocation: {
                      artifactLocation: { uri: toUri(f.file), uriBaseId: '%SRCROOT%' },
                      region: { startLine: f.line ?? 1 },
                    },
                  },
                ],
              }
            : {}),
          properties: { 'security-severity': SECURITY_SEVERITY[f.severity] },
        })),
      },
    ],
  };
  return JSON.stringify(sarif, null, 2) + '\n';
}
