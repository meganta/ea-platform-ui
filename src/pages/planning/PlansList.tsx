import { useCallback, useEffect, useMemo, useState } from 'react'
import { useLang } from '../../contexts/LangContext'
import HelpTip from '../../components/HelpTip'
import { PlanCategoryIcon, groupPlansByYear, planCategory } from './planCategories'
import { fill, longDate } from './planLibraryModel'
import './PlanLibrary.css'

interface ListedPlan {
  id: string; nameEn: string; nameAr?: string | null; status: string; frequency?: string; periodLabel?: string | null
  periodStart?: string | null; periodEnd?: string | null; issuedAt?: string | null; createdAt?: string | null; progressPct?: number | null
  version?: string | null; planType?: { code?: string; nameEn?: string; nameAr?: string | null } | null
}
interface Api { get: (path: string) => Promise<any>; del: (path: string) => Promise<any> }

const STATUSES = ['DRAFT', 'ACTIVE', 'COMPLETED', 'CANCELLED']

/** EA Planning > All plans: grouped by year (newest first), each plan with its category icon. */
export default function PlansList({ api, onOpen }: { api: Api; onOpen: (id: string) => void }) {
  const { t, isAR } = useLang()
  const [plans, setPlans] = useState<ListedPlan[]>([])
  const [status, setStatus] = useState('')
  const [category, setCategory] = useState('')
  const [loaded, setLoaded] = useState(false)

  const load = useCallback(() => {
    api.get(`/ea-planning/plans${status ? `?status=${status}` : ''}`)
      .then((d: any) => setPlans(Array.isArray(d) ? d : []))
      .catch(() => setPlans([]))
      .finally(() => setLoaded(true))
  }, [api, status])
  useEffect(() => { load() }, [load])

  const typeName = (p: ListedPlan) => (isAR ? p.planType?.nameAr || p.planType?.nameEn : p.planType?.nameEn) || t('planlib.list.no_type')
  const categories = useMemo(() => {
    const m = new Map<string, { code: string; label: string; n: number }>()
    for (const p of plans) {
      const code = p.planType?.code || ''
      const cur = m.get(code) || { code, label: typeName(p), n: 0 }
      cur.n++; m.set(code, cur)
    }
    return [...m.values()].sort((a, b) => b.n - a.n)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plans, isAR])
  const shown = category ? plans.filter(p => (p.planType?.code || '') === category) : plans
  const years = groupPlansByYear(shown)

  const remove = async (e: React.MouseEvent, p: ListedPlan) => {
    e.stopPropagation()
    if (!window.confirm(fill(t('planlib.list.delete_confirm'), { name: isAR ? p.nameAr || p.nameEn : p.nameEn }))) return
    await api.del(`/ea-planning/plans/${p.id}`); load()
  }

  return (
    <div className="pl-root" dir={isAR ? 'rtl' : 'ltr'}>
      <div className="pl-head">
        <h2>{t('planlib.list.title')}<HelpTip text={t('planlib.list.help')} /></h2>
      </div>
      <div className="pl-filters">
        <label className="pl-sr" htmlFor="pl-list-status">{t('planlib.list.status')}</label>
        <select id="pl-list-status" className="form-input" value={status} onChange={e => setStatus(e.target.value)}>
          <option value="">{t('planlib.list.all_statuses')}</option>
          {STATUSES.map(s => <option key={s} value={s}>{t(`planlib.status.${s}`)}</option>)}
        </select>
      </div>
      {categories.length > 1 && (
        <div className="pl-cat-filter" role="group" aria-label={t('planlib.list.category')}>
          <button className={`pl-chip${category === '' ? ' active' : ''}`} aria-pressed={category === ''} onClick={() => setCategory('')}>{t('planlib.list.all_categories')}</button>
          {categories.map(c => (
            <button key={c.code || 'none'} className={`pl-chip${category === c.code ? ' active' : ''}`} aria-pressed={category === c.code} onClick={() => setCategory(c.code)}>
              <span aria-hidden="true">{planCategory(c.code).icon}</span> {c.label} <small>({c.n})</small>
            </button>
          ))}
        </div>
      )}
      {loaded && !shown.length && <div className="pl-empty">{t('planlib.list.empty')}</div>}
      <div className="pl-ylist">
        {years.map(y => (
          <section key={y.year ?? 'none'} className="pl-year pl-lyear">
            <div className="pl-year-head">
              <span className="pl-year-dot" aria-hidden="true" />
              <h3 className="pl-year-label">{y.year ?? t('planlib.list.no_year')}</h3>
              <span className="pl-muted">{fill(t('planlib.year_plans'), { n: y.plans.length })}</span>
            </div>
            <div className="pl-list">
              {y.plans.map(p => {
                const label = typeName(p)
                const pct = Math.max(0, Math.min(100, p.progressPct || 0))
                return (
                  <div key={p.id} className="pl-row" role="button" tabIndex={0} onClick={() => onOpen(p.id)}
                    onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen(p.id) } }}
                    style={{ borderInlineStartColor: planCategory(p.planType?.code).tone }}>
                    <PlanCategoryIcon code={p.planType?.code} label={label} />
                    <div className="pl-row-main">
                      <div className="pl-plan-name">{isAR ? p.nameAr || p.nameEn : p.nameEn}</div>
                      <div className="pl-muted">
                        {label}
                        {p.periodLabel ? ` · ${p.periodLabel}` : ''}
                        {p.issuedAt ? ` · ${fill(t('planlib.list.issued'), { date: longDate(p.issuedAt, isAR) })}` : ''}
                        {p.version ? ` · ${p.version}` : ''}
                      </div>
                    </div>
                    <div className="pl-row-progress" title={`${pct}%`}>
                      <div className="pl-bar"><i style={{ width: `${pct}%` }} /></div>
                      <small className="pl-muted">{pct}%</small>
                    </div>
                    <span className={`pl-status pl-status-${p.status}`}>{t(`planlib.status.${p.status}`)}</span>
                    <button className="btn btn-danger pl-row-del" onClick={e => remove(e, p)}>{t('planlib.list.delete')}</button>
                  </div>
                )
              })}
            </div>
          </section>
        ))}
      </div>
    </div>
  )
}
