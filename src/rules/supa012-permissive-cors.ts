import type { RawFinding, Rule } from '../types.js';
import { stripJsComments } from '../utils/js.js';
import { lineOf } from '../utils/text.js';
import { hasAuthCheck } from './supa008-route-without-auth.js';

const TARGET_FILE =
  /(^|\/)(?:app\/(?:.+\/)?route|pages\/api\/.+|(?:src\/)?(?:middleware|proxy)|next\.config)\.[cm]?[jt]sx?$/;

const ALLOW_ORIGIN_WILDCARD =
  /(?:['"`]Access-Control-Allow-Origin['"`]\s*:\s*['"`]\*['"`]|set(?:Header)?\s*\(\s*['"`]Access-Control-Allow-Origin['"`]\s*,\s*['"`]\*['"`]|key\s*:\s*['"`]Access-Control-Allow-Origin['"`]\s*,\s*value\s*:\s*['"`]\*['"`])/i;

const ALLOW_ORIGIN_REFLECT =
  /(?:['"`]Access-Control-Allow-Origin['"`]\s*:\s*[^,\n}]+|set(?:Header)?\s*\(\s*['"`]Access-Control-Allow-Origin['"`]\s*,\s*[^)\n]+)(?:headers(?:\(\))?\s*\.\s*get\s*\(\s*['"`]origin['"`]|\.\s*headers(?:\s*\.\s*origin\b|\s*\[\s*['"`]origin['"`]\s*\]))/i;

const ALLOW_CREDENTIALS_TRUE =
  /(?:['"`]Access-Control-Allow-Credentials['"`]\s*:\s*(?:['"`]true['"`]|true\b)|set(?:Header)?\s*\(\s*['"`]Access-Control-Allow-Credentials['"`]\s*,\s*(?:['"`]true['"`]|true\b)|key\s*:\s*['"`]Access-Control-Allow-Credentials['"`]\s*,\s*value\s*:\s*['"`]true['"`])/i;

export const supa012: Rule = {
  id: 'SUPA012',
  title: 'Permissive CORS in route handlers',
  category: 'nextjs',
  severity: 'low',
  description:
    'Access-Control-Allow-Origin: * allows any website to call an endpoint from a visitor browser. Combined with Access-Control-Allow-Credentials: true or reflecting the request Origin header, any site can make authenticated requests and read the response.',
  fix: 'Restrict Access-Control-Allow-Origin to an explicit allowlist of trusted origins instead of "*" or reflecting the request Origin header.',
  check(ctx) {
    const findings: RawFinding[] = [];
    for (const file of ctx.files) {
      if (!TARGET_FILE.test(file)) continue;
      const code = ctx.read(file);
      const stripped = stripJsComments(code);

      const wildcardMatch = ALLOW_ORIGIN_WILDCARD.exec(stripped);
      const reflectMatch = ALLOW_ORIGIN_REFLECT.exec(stripped);
      const match = wildcardMatch ?? reflectMatch;
      if (!match) continue;

      const hasCredentials = ALLOW_CREDENTIALS_TRUE.test(stripped);
      const line = lineOf(stripped, match.index);

      if (hasCredentials) {
        findings.push({
          file,
          line,
          severity: 'high',
          message: reflectMatch
            ? 'Access-Control-Allow-Origin reflects the request Origin with Access-Control-Allow-Credentials: true.'
            : 'Access-Control-Allow-Origin: * combined with Access-Control-Allow-Credentials: true.',
        });
      } else if (hasAuthCheck(code)) {
        findings.push({
          file,
          line,
          severity: 'medium',
          message: 'Access-Control-Allow-Origin: * on an authenticated route.',
        });
      } else {
        findings.push({
          file,
          line,
          severity: 'low',
          message: 'Access-Control-Allow-Origin: * allows any origin to read responses.',
        });
      }
    }
    return findings;
  },
};
