// One icon and colour per plan category (plan type code), shared by the plan
// library and the plans list so a development-cycle plan never looks like a
// team-development or awareness plan.

export interface PlanCategory { icon: string; tone: string }

export const PLAN_CATEGORIES: Record<string, PlanCategory> = {
  ANNUAL_MASTER: { icon: '🧭', tone: '#1f4e79' },
  ADM_CYCLE: { icon: '🔄', tone: '#2e86c1' },
  MATURITY_IMPROVEMENT: { icon: '📈', tone: '#7d3c98' },
  GOVERNANCE_COMPLIANCE: { icon: '⚖️', tone: '#566573' },
  REPO_ENABLEMENT: { icon: '🗄️', tone: '#117a65' },
  CAPABILITY_MATURITY: { icon: '🧱', tone: '#a04000' },
  APP_RATIONALIZATION: { icon: '🧩', tone: '#1a5276' },
  DATA_INTEGRATION: { icon: '🔗', tone: '#148f77' },
  AWARENESS_CAPABILITY: { icon: '📣', tone: '#d35400' },
  PERFORMANCE_VALUE: { icon: '🎯', tone: '#b03a2e' },
  COMMUNICATION_ENGAGEMENT: { icon: '🤝', tone: '#239b56' },
  TEAM_DEVELOPMENT: { icon: '🎓', tone: '#6c3483' },
}
export const OTHER_CATEGORY: PlanCategory = { icon: '📄', tone: '#7f8c8d' }

export const planCategory = (code?: string | null): PlanCategory => (code && PLAN_CATEGORIES[code]) || OTHER_CATEGORY

/** The category icon in a tinted circle; the type name is its accessible label. */
export function PlanCategoryIcon({ code, label, size = 34 }: { code?: string | null; label?: string; size?: number }) {
  const c = planCategory(code)
  return (
    <span className="pl-cat" role="img" aria-label={label || code || ''} title={label}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.5), background: `${c.tone}1f`, borderColor: `${c.tone}66` }}>
      {c.icon}
    </span>
  )
}

/** The plan's year: period start, else issue date, else a year in its period label, else when it was entered (as the library does). */
export function planYearOf(p: { periodStart?: string | null; issuedAt?: string | null; periodLabel?: string | null; createdAt?: string | null }): number | null {
  for (const d of [p.periodStart, p.issuedAt]) {
    if (d) { const y = new Date(d).getUTCFullYear(); if (Number.isFinite(y)) return y }
  }
  const m = /(20\d{2})/.exec(p.periodLabel || '')
  if (m) return Number(m[1])
  if (p.createdAt) { const y = new Date(p.createdAt).getUTCFullYear(); if (Number.isFinite(y)) return y }
  return null
}

/** Plans grouped by year, newest first; plans with no year last. */
export function groupPlansByYear<T extends Parameters<typeof planYearOf>[0]>(plans: T[]): Array<{ year: number | null; plans: T[] }> {
  const m = new Map<number | null, T[]>()
  for (const p of plans) { const y = planYearOf(p); m.set(y, [...(m.get(y) || []), p]) }
  return [...m.entries()].sort((a, b) => (b[0] ?? -1) - (a[0] ?? -1)).map(([year, list]) => ({ year, plans: list }))
}
