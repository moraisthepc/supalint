export { formatJson } from './json.js';
export { formatPretty, type PrettyOptions } from './pretty.js';
export { formatSarif } from './sarif.js';

export const FORMATS = ['pretty', 'json', 'sarif'] as const;
export type Format = (typeof FORMATS)[number];
