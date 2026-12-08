import type { RawFinding, Rule } from '../types.js';
import { isEnvFile, isEnvTemplate } from './helpers.js';

export const supa003: Rule = {
  id: 'SUPA003',
  title: '.env file not ignored by git',
  category: 'secrets',
  severity: 'high',
  description:
    'Environment files usually contain database passwords, the Supabase service role key and payment provider secrets. If .gitignore does not cover them, one `git add .` is enough to publish them.',
  fix: 'Add `.env*` to .gitignore (keep `!.env.example` if you commit a template). If the file was already committed, remove it with `git rm --cached <file>` and rotate every secret it contained.',
  check(ctx) {
    const findings: RawFinding[] = [];
    for (const file of ctx.files) {
      if (!isEnvFile(file) || isEnvTemplate(file)) continue;
      if (ctx.isGitIgnored(file)) continue;
      findings.push({
        file,
        line: 1,
        message: `${file} is not covered by any .gitignore and can be committed by accident.`,
      });
    }
    return findings;
  },
};
