import { countBySeverity } from '../severity.js';
import type { FullScanResult } from '../scanner.js';

export function formatJson(result: FullScanResult, version: string): string {
  return (
    JSON.stringify(
      {
        tool: { name: 'supalint', version },
        summary: {
          total: result.findings.length,
          ...countBySeverity(result.findings),
          filesScanned: result.filesScanned,
          durationMs: result.durationMs,
        },
        findings: result.findings,
        errors: result.errors,
        ...(result.live ? { live: result.live } : {}),
      },
      null,
      2,
    ) + '\n'
  );
}
