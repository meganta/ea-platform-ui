// Modules taken out of ArchMind for now (Mohamed's decision): no menu entry, no
// page (their addresses open the dashboard), no link or card leading to them.
// Their code stays in place; remove a path here to bring the module back.
export const HIDDEN_MODULES = ['/adm', '/governance', '/financial-value', '/decision-evaluation', '/glossary'] as const

/** Pages that belong to a hidden module although they live elsewhere (the review policy settings belong to Governance).
 * The savings report stays: it reads Financial Value's records but is its own page. */
const HIDDEN_PAGES = ['/settings/governance']

/** True when the address (path, optionally with a query) belongs to a hidden module. */
export function isHiddenPath(path: string | null | undefined): boolean {
  if (!path) return false
  const p = path.split(/[?#]/)[0].replace(/\/+$/, '') || '/'
  return [...HIDDEN_MODULES, ...HIDDEN_PAGES].some(m => p === m || p.startsWith(`${m}/`))
}
