const CODE_EXTENSIONS = /\.(?:[cm]?[jt]sx?)$/;

export function isCodeFile(file: string): boolean {
  return CODE_EXTENSIONS.test(file);
}

/**
 * Replaces // and /* *\/ comments with spaces, keeping every newline so offsets and line numbers
 * stay valid. String and template literals are left untouched.
 */
export function stripJsComments(code: string): string {
  let out = '';
  let i = 0;
  while (i < code.length) {
    const ch = code[i] as string;
    const next = code[i + 1];
    if (ch === '"' || ch === "'" || ch === '`') {
      const start = i;
      i++;
      while (i < code.length && code[i] !== ch) {
        if (code[i] === '\\') i++;
        i++;
      }
      out += code.slice(start, i + 1);
      i++;
      continue;
    }
    if (ch === '/' && next === '/') {
      while (i < code.length && code[i] !== '\n') {
        out += ' ';
        i++;
      }
      continue;
    }
    if (ch === '/' && next === '*') {
      const end = code.indexOf('*/', i + 2);
      const stop = end === -1 ? code.length : end + 2;
      out += code.slice(i, stop).replace(/[^\n]/g, ' ');
      i = stop;
      continue;
    }
    out += ch;
    i++;
  }
  return out;
}

/** True when the file starts with a "use client" directive (comments and blank lines allowed before it). */
export function hasUseClientDirective(code: string): boolean {
  const stripped = stripJsComments(code).trimStart();
  return /^(['"])use client\1/.test(stripped);
}

/** True when the file starts with a "use server" directive (comments and blank lines allowed before it). */
export function hasUseServerDirective(code: string): boolean {
  const stripped = stripJsComments(code).trimStart();
  return /^(['"])use server\1/.test(stripped);
}

const REACT_HOOK =
  /\buse(?:State|Effect|LayoutEffect|Reducer|Ref|Context|Transition|Optimistic)\s*\(/;

/**
 * Heuristic for "this code ends up in the browser bundle":
 * - files with a "use client" directive, or
 * - files inside a `components/` folder that use React hooks and are not marked server-only.
 */
export function isClientFile(file: string, code: string): boolean {
  if (!isCodeFile(file)) return false;
  if (hasUseClientDirective(code)) return true;
  const inComponents = /(^|\/)components\//.test(file);
  if (!inComponents) return false;
  const stripped = stripJsComments(code);
  if (/^\s*(['"])use server\1/.test(stripped) || /['"]server-only['"]/.test(stripped)) return false;
  return REACT_HOOK.test(stripped);
}
