import { AlignmentLevel, AlignmentLink, AlignmentNode } from '../../lib/strategy-alignment'

/**
 * Pure reading of an alignment for the screens: the story of each EA goal (what it serves, how it is
 * measured, the value it realizes and the services/procedures that deliver it) and the coverage of
 * services against goals. When the alignment was imported from the organization's workbook, its rows
 * (`paths`) are the agreed context: a goal shows only the services and procedures written with it.
 * Otherwise the live links (proposed or confirmed) are followed.
 */

export type AlignmentPath = Partial<Record<AlignmentLevel, string[]>>

/** "G1- text" -> { code: "G1", text: "text" }; titles without a code keep their text. */
export function splitCode(title: string): { code: string; text: string } {
  const m = String(title || '').match(/^\s*([A-Za-z]{1,3}-?\d{1,3}|\d{1,2})\s*[-–.)]?\s*(.*)$/s)
  if (!m || !m[2]) return { code: '', text: String(title || '').trim() }
  return { code: m[1].toUpperCase(), text: m[2].trim() }
}

export const byCode = (a: AlignmentNode, b: AlignmentNode) => a.title.localeCompare(b.title, undefined, { numeric: true })

export interface ServiceStory { service: AlignmentNode; functions: AlignmentNode[]; procedures: Array<{ procedure: AlignmentNode; kpis: AlignmentNode[] }> }
export interface GoalStory {
  goal: AlignmentNode
  kpis: AlignmentNode[]
  dtGoals: AlignmentNode[]
  businessGoals: AlignmentNode[]
  values: AlignmentNode[]
  services: ServiceStory[]
  /** true when the story comes from the organization's agreed workbook rows. */
  agreed: boolean
}

const live = (links: AlignmentLink[]) => links.filter(l => l.status === 'PROPOSED' || l.status === 'CONFIRMED')

function index(nodes: AlignmentNode[], links: AlignmentLink[]) {
  const byKey = new Map(nodes.map(n => [n.key, n]))
  const ok = live(links)
  const get = (keys: Iterable<string>) => [...new Set(keys)].map(k => byKey.get(k)).filter((n): n is AlignmentNode => !!n).sort(byCode)
  /** Elements of `level` linked into `key` (they serve it). */
  const into = (key: string, level: AlignmentLevel) => get(ok.filter(l => l.toKey === key && l.fromLevel === level).map(l => l.fromKey))
  /** Elements of `level` that `key` serves. */
  const outOf = (key: string, level: AlignmentLevel) => get(ok.filter(l => l.fromKey === key && l.toLevel === level).map(l => l.toKey))
  return { byKey, get, into, outOf }
}

export function usablePaths(paths: AlignmentPath[] | undefined, nodes: AlignmentNode[]): AlignmentPath[] {
  if (!Array.isArray(paths) || !paths.length) return []
  const keys = new Set(nodes.map(n => n.key))
  return paths.map(p => Object.fromEntries(Object.entries(p).map(([level, list]) => [level, (list || []).filter(k => keys.has(k))])) as AlignmentPath)
}

export function goalStories(nodes: AlignmentNode[], links: AlignmentLink[], rawPaths?: AlignmentPath[]): GoalStory[] {
  const { get, into, outOf } = index(nodes, links)
  const paths = usablePaths(rawPaths, nodes)
  // Goals keep the order the strategy (or workbook) gives them: G1..G7 before the enablers E1, E2.
  const goals = nodes.filter(n => n.level === 'EA_GOAL')
  return goals.map(goal => {
    const rows = paths.filter(p => p.EA_GOAL?.includes(goal.key))
    if (rows.length) {
      const all = (level: AlignmentLevel, from = rows) => get(from.flatMap(r => r[level] || []))
      const services = all('EA_SERVICE').map(service => {
        const withService = rows.filter(r => r.EA_SERVICE?.includes(service.key))
        return {
          service,
          functions: all('EA_FUNCTION', withService),
          procedures: all('EA_PROCEDURE', withService).map(procedure => ({ procedure, kpis: all('OP_KPI', withService.filter(r => r.EA_PROCEDURE?.includes(procedure.key))) })),
        }
      })
      return { goal, kpis: all('EA_KPI').length ? all('EA_KPI') : into(goal.key, 'EA_KPI'), dtGoals: all('DT_GOAL'), businessGoals: all('BUSINESS_GOAL'), values: all('EA_VALUE'), services, agreed: true }
    }
    const values = into(goal.key, 'EA_VALUE')
    const functions = get(values.flatMap(v => into(v.key, 'EA_FUNCTION').map(f => f.key)))
    const services = get(functions.flatMap(f => into(f.key, 'EA_SERVICE').map(s => s.key))).map(service => ({
      service,
      functions: outOf(service.key, 'EA_FUNCTION').filter(f => functions.some(x => x.key === f.key)),
      procedures: into(service.key, 'EA_PROCEDURE').map(procedure => ({ procedure, kpis: into(procedure.key, 'OP_KPI') })),
    }))
    const dtGoals = outOf(goal.key, 'DT_GOAL')
    const businessGoals = get(dtGoals.flatMap(d => outOf(d.key, 'BUSINESS_GOAL').map(b => b.key)))
    return { goal, kpis: into(goal.key, 'EA_KPI'), dtGoals, businessGoals, values, services, agreed: false }
  })
}

export type Coverage = 'DIRECT' | 'INDIRECT' | 'NONE'
export interface CoverageMatrix {
  goals: AlignmentNode[]
  services: AlignmentNode[]
  cell: (serviceKey: string, goalKey: string) => { coverage: Coverage; procedures: number }
  /** Services that reach no EA goal at all. */
  orphanServices: AlignmentNode[]
  /** EA goals no service delivers. */
  uncoveredGoals: AlignmentNode[]
}

/**
 * Services x EA goals. DIRECT = the service delivers the goal (on the goal's agreed rows, or through
 * function -> value -> goal links when there are no rows); INDIRECT = only through a function it shares
 * with the goal's delivery (the links reach the goal, no agreed row does).
 */
export function coverageMatrix(nodes: AlignmentNode[], links: AlignmentLink[], rawPaths?: AlignmentPath[]): CoverageMatrix {
  const { into, outOf } = index(nodes, links)
  const paths = usablePaths(rawPaths, nodes)
  const goals = nodes.filter(n => n.level === 'EA_GOAL')
  const services = nodes.filter(n => n.level === 'EA_SERVICE').sort(byCode)
  const reach = new Map<string, Set<string>>()
  for (const s of services) {
    const set = new Set<string>()
    for (const f of outOf(s.key, 'EA_FUNCTION')) for (const v of outOf(f.key, 'EA_VALUE')) for (const g of outOf(v.key, 'EA_GOAL')) set.add(g.key)
    reach.set(s.key, set)
  }
  const cells = new Map<string, { coverage: Coverage; procedures: number }>()
  for (const s of services) for (const g of goals) {
    const rows = paths.filter(p => p.EA_SERVICE?.includes(s.key) && p.EA_GOAL?.includes(g.key))
    const procedures = new Set(rows.flatMap(r => r.EA_PROCEDURE || []))
    const linked = reach.get(s.key)!.has(g.key)
    const coverage: Coverage = paths.length ? (rows.length ? 'DIRECT' : linked ? 'INDIRECT' : 'NONE') : linked ? 'DIRECT' : 'NONE'
    cells.set(`${s.key}|${g.key}`, { coverage, procedures: paths.length ? procedures.size : into(s.key, 'EA_PROCEDURE').length })
  }
  const cell = (serviceKey: string, goalKey: string) => cells.get(`${serviceKey}|${goalKey}`) || { coverage: 'NONE' as Coverage, procedures: 0 }
  return {
    goals, services, cell,
    orphanServices: services.filter(s => goals.every(g => cell(s.key, g.key).coverage === 'NONE')),
    uncoveredGoals: goals.filter(g => services.every(s => cell(s.key, g.key).coverage !== 'DIRECT')),
  }
}

/** EA functions with the services that carry them out (service -> function links). */
export function functionCoverage(nodes: AlignmentNode[], links: AlignmentLink[]): Array<{ fn: AlignmentNode; services: AlignmentNode[] }> {
  const { into } = index(nodes, links)
  return nodes.filter(n => n.level === 'EA_FUNCTION').sort(byCode).map(fn => ({ fn, services: into(fn.key, 'EA_SERVICE') }))
}

export const CHAIN_LEVELS: AlignmentLevel[] = ['BUSINESS_GOAL', 'DT_GOAL', 'EA_GOAL', 'EA_VALUE', 'EA_FUNCTION', 'EA_SERVICE', 'EA_PROCEDURE']
const KPI_LEVELS: AlignmentLevel[] = ['BUSINESS_KPI', 'DT_KPI', 'EA_KPI', 'OP_KPI']

export function alignmentStats(nodes: AlignmentNode[], links: AlignmentLink[]) {
  const count = (level: AlignmentLevel) => nodes.filter(n => n.level === level).length
  const ok = live(links)
  return {
    levels: CHAIN_LEVELS.map(level => ({ level, count: count(level) })),
    kpis: KPI_LEVELS.reduce((sum, level) => sum + count(level), 0),
    kpisWithFormula: nodes.filter(n => KPI_LEVELS.includes(n.level) && n.formula).length,
    initiatives: count('DT_INITIATIVE'),
    links: ok.length,
    confirmed: ok.filter(l => l.status === 'CONFIRMED').length,
  }
}
