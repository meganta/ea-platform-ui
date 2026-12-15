import { useCallback, useEffect, useMemo, useState } from 'react'
import { useLang } from '../../contexts/LangContext'
import { useAuth } from '../../contexts/AuthContext'
import HelpTip from '../../components/HelpTip'
import { DocumentForm, DocumentViewer } from './PlanDocumentDialogs'
import {
  DOCUMENT_KINDS, Library, LibraryPlan, PlanDocument, PlanLibraryApi, docDate, docTitle, fileSize, fill, filterLibrary,
  longDate, makePlanLibraryApi, monthLabel, planName, saveBlob, spanOf, timelineMonths,
} from './planLibraryModel'
import { PlanCategoryIcon } from './planCategories'
import './PlanLibrary.css'

const EDIT_ROLES = ['ARCHITECT', 'TENANT_ADMIN', 'SUPERADMIN']
export const useCanEditPlanDocuments = () => {
  const { user } = useAuth() as any
  return EDIT_ROLES.includes(user?.role)
}

/** One document row: kind, title, its own date, stated achievement, view / download / edit / delete. */
export function DocumentRow({ api, doc, plansById, canEdit, onView, onEdit, onChanged }: {
  api: PlanLibraryApi; doc: PlanDocument; plansById: Map<string, string>; canEdit: boolean
  onView: (d: PlanDocument) => void; onEdit: (d: PlanDocument) => void; onChanged: () => void
}) {
  const { t, isAR } = useLang()
  const date = longDate(docDate(doc), isAR)
  const also = doc.relatedPlanIds.map(id => plansById.get(id)).filter(Boolean)
  const remove = async () => {
    if (!window.confirm(fill(t('planlib.delete_confirm'), { title: docTitle(doc, isAR) }))) return
    await api.remove(doc.id)
    onChanged()
  }
  return (
    <div className={`pl-doc pl-kind-${doc.kind}`}>
      <span className="pl-doc-kind">{t(`planlib.kind.${doc.kind}`)}</span>
      <div className="pl-doc-main">
        <button className="pl-link" onClick={() => onView(doc)}>{docTitle(doc, isAR)}</button>
        <div className="pl-muted">
          {date || t('planlib.not_dated')}
          {doc.version ? ` · ${t('planlib.version')} ${doc.version}` : ''}
          {doc.approvedBy ? ` · ${t('planlib.approved_by')}: ${doc.approvedBy}` : ''}
          {doc.pageCount ? ` · ${fill(t('planlib.pages'), { n: doc.pageCount })}` : ''}
          {doc.size ? ` · ${fileSize(doc.size)}` : ''}
        </div>
        {also.length > 0 && <div className="pl-muted">{fill(t('planlib.also_reports_on'), { plans: also.join('، ') })}</div>}
        {doc.summary && <div className="pl-doc-summary">{doc.summary}</div>}
      </div>
      {doc.achievementPct !== null && doc.achievementPct !== undefined && <span className="pl-pct" title={t('planlib.reported')}>{doc.achievementPct}%</span>}
      <div className="pl-actions">
        <button className="pl-btn" onClick={() => onView(doc)}>{t('planlib.view')}</button>
        <button className="pl-btn" onClick={async () => saveBlob(await api.file(doc.id), doc.fileName)}>⬇ {t('planlib.download')}</button>
        {canEdit && <button className="pl-btn" onClick={() => onEdit(doc)}>{t('planlib.edit')}</button>}
        {canEdit && <button className="pl-btn pl-danger" onClick={remove}>{t('planlib.delete')}</button>}
      </div>
    </div>
  )
}

/** Monthly timeline of a plan's scheduled activities. */
export function PlanTimeline({ plan }: { plan: Pick<LibraryPlan, 'schedule' | 'years'> }) {
  const { t, isAR } = useLang()
  const months = useMemo(() => timelineMonths(plan), [plan])
  if (!months.length) return null
  return (
    <div className="pl-timeline-wrap">
      <div className="pl-subhead">{t('planlib.schedule')} <HelpTip text={t('planlib.schedule_help')} /></div>
      <div className="pl-timeline" style={{ gridTemplateColumns: `minmax(140px, 1.4fr) repeat(${months.length}, minmax(34px, 1fr))` }}>
        <div />
        {months.map(m => <div key={m} className="pl-tl-month">{monthLabel(m, isAR)}{m.endsWith('-01') ? ` ${m.slice(2, 4)}` : ''}</div>)}
        {plan.schedule.map((a, i) => {
          const span = spanOf(a, months)
          return [
            <div key={`n${i}`} className="pl-tl-name" title={a.name}>{a.name}</div>,
            span ? <div key={`b${i}`} className={`pl-tl-bar pl-act-${a.status}`} style={{ gridColumn: `${span.from + 1} / ${span.to + 1}` }} title={`${a.name} · ${t(`planlib.act.${a.status}`)}`} /> : <div key={`b${i}`} style={{ gridColumn: '2 / -1' }} />,
            span && span.to + 1 <= months.length + 1 ? <div key={`f${i}`} style={{ gridColumn: `${span.to + 1} / -1` }} /> : null,
          ]
        })}
      </div>
      <div className="pl-legend">{['DONE', 'IN_PROGRESS', 'DELAYED', 'PLANNED', 'CANCELLED'].map(s => <span key={s}><i className={`pl-act-${s}`} />{t(`planlib.act.${s}`)}</span>)}</div>
    </div>
  )
}

function PlanCard({ api, plan, year, plansById, canEdit, onOpenPlan, onView, onEdit, onChanged }: {
  api: PlanLibraryApi; plan: LibraryPlan; year: number; plansById: Map<string, string>; canEdit: boolean
  onOpenPlan?: (id: string) => void; onView: (d: PlanDocument) => void; onEdit: (d: PlanDocument) => void; onChanged: () => void
}) {
  const { t, isAR } = useLang()
  const [open, setOpen] = useState(true)
  const ap = plan.activityProgress
  const typeName = isAR ? plan.planType?.nameAr || plan.planType?.nameEn : plan.planType?.nameEn
  return (
    <article className="pl-plan">
      <header className="pl-plan-head">
        <button className="pl-toggle" aria-expanded={open} onClick={() => setOpen(o => !o)}>{open ? '▾' : (isAR ? '◂' : '▸')}</button>
        <PlanCategoryIcon code={plan.planType?.code} label={typeName || undefined} />
        <div className="pl-plan-titles">
          <div className="pl-plan-name">{planName(plan, isAR)}</div>
          <div className="pl-muted">{typeName}{plan.periodLabel ? ` · ${plan.periodLabel}` : ''}</div>
        </div>
        <span className={`pl-status pl-status-${plan.status}`}>{t(`planlib.status.${plan.status}`)}</span>
      </header>
      <div className="pl-facts">
        <div><span>{t('planlib.issued')}</span><b>{longDate(plan.issuedAt, isAR) || t('planlib.not_dated')}</b></div>
        {plan.approvedAt && <div><span>{t('planlib.approved')}</span><b>{longDate(plan.approvedAt, isAR)}</b></div>}
        {plan.approvedBy && <div><span>{t('planlib.approved_by')}</span><b>{plan.approvedBy}</b></div>}
        {plan.version && <div><span>{t('planlib.version')}</span><b>{plan.version}</b></div>}
        {plan.years.length > 1 && <div><span>{t('planlib.period')}</span><b>{fill(t('planlib.spans'), { from: plan.years[0], to: plan.years[plan.years.length - 1] })}</b></div>}
        <div className="pl-achievement">
          <span>{t('planlib.reported')}</span>
          {plan.reportedAchievementPct !== null
            ? <><div className="pl-bar"><i style={{ width: `${plan.reportedAchievementPct}%` }} /></div><b>{plan.reportedAchievementPct}%</b><small className="pl-muted">{fill(t('planlib.reported_in'), { date: longDate(plan.reportedAt, isAR) })}</small></>
            : <b className="pl-muted">{t(plan.reports > 0 ? 'planlib.no_pct' : 'planlib.no_report')}</b>}
        </div>
      </div>
      {year !== plan.year && <div className="pl-muted">{fill(t('planlib.continues'), { year: plan.year })}</div>}
      {open && <>
        {ap.total > 0 && <div className="pl-muted">{fill(t('planlib.activities'), { done: ap.done, progress: ap.inProgress, delayed: ap.delayed, planned: ap.planned })}{ap.cancelled > 0 ? fill(t('planlib.activities_cancelled'), { n: ap.cancelled }) : ''}</div>}
        <PlanTimeline plan={plan} />
        <div className="pl-subhead">{t('planlib.documents')}</div>
        {plan.documents.length
          ? plan.documents.map(d => <DocumentRow key={d.id} api={api} doc={d} plansById={plansById} canEdit={canEdit} onView={onView} onEdit={onEdit} onChanged={onChanged} />)
          : <div className="pl-muted">{t('planlib.no_documents')}</div>}
        {onOpenPlan && <div className="pl-actions" style={{ marginTop: 8 }}><button className="pl-btn" onClick={() => onOpenPlan(plan.id)}>{t('planlib.open_plan')}</button></div>}
      </>}
    </article>
  )
}

/** EA Planning > Plans & reports: every plan and report by year, with their own dates. */
export default function PlanLibrary({ onOpenPlan }: { onOpenPlan?: (id: string) => void }) {
  const { t, isAR } = useLang()
  const api = useMemo(() => makePlanLibraryApi(), [])
  const canEdit = useCanEditPlanDocuments()
  const [lib, setLib] = useState<Library | null>(null)
  const [error, setError] = useState('')
  const [year, setYear] = useState<number | null>(null)
  const [kind, setKind] = useState('')
  const [search, setSearch] = useState('')
  const [viewing, setViewing] = useState<PlanDocument | null>(null)
  const [editing, setEditing] = useState<PlanDocument | null | 'new'>(null)

  const load = useCallback(() => {
    api.library().then(l => { setLib(l); setError('') }).catch(e => setError(e.message || 'error'))
  }, [api])
  useEffect(() => { load() }, [load])

  const allPlans = useMemo(() => (lib ? lib.years.flatMap(y => y.plans) : []), [lib])
  const plansById = useMemo(() => new Map(allPlans.map(p => [p.id, planName(p, isAR)])), [allPlans, isAR])
  const planOptions = useMemo(() => allPlans.map(p => ({ id: p.id, name: `${planName(p, isAR)} (${p.year})` })), [allPlans, isAR])
  const years = useMemo(() => (lib ? filterLibrary(lib, { year, kind, search }) : []), [lib, year, kind, search])

  return (
    <div className="pl-root" dir={isAR ? 'rtl' : 'ltr'}>
      <div className="pl-head">
        <h2>{t('planlib.title')} <HelpTip text={t('planlib.help')} /></h2>
        {canEdit && <button className="pl-btn pl-primary" onClick={() => setEditing('new')}>{t('planlib.add')}</button>}
      </div>
      {error && <div className="pl-error">{t('planlib.error')} ({error})</div>}
      {!lib && !error && <div className="pl-muted">{t('planlib.loading')}</div>}
      {lib && <>
        <div className="stat-grid-4 pl-tiles">
          <div className="pl-tile"><b>{lib.totals.plans}</b><span>{t('planlib.totals.plans')}</span></div>
          <div className="pl-tile"><b>{lib.totals.documents}</b><span>{t('planlib.totals.documents')}</span></div>
          <div className="pl-tile"><b>{lib.totals.reports}</b><span>{t('planlib.totals.reports')}</span></div>
          <div className="pl-tile"><b>{lib.totals.firstYear ? (lib.totals.firstYear === lib.totals.lastYear ? lib.totals.firstYear : `${lib.totals.firstYear} – ${lib.totals.lastYear}`) : '—'}</b><span>{t('planlib.totals.years')}</span></div>
        </div>
        <div className="pl-filters">
          <div className="pl-years" role="tablist" aria-label={t('planlib.year')}>
            <button role="tab" aria-selected={year === null} className={year === null ? 'on' : ''} onClick={() => setYear(null)}>{t('planlib.all_years')}</button>
            {lib.years.map(y => <button role="tab" key={y.year} aria-selected={year === y.year} className={year === y.year ? 'on' : ''} onClick={() => setYear(y.year)}>{y.year}</button>)}
          </div>
          <label htmlFor="pl-kind-filter" className="pl-sr">{t('planlib.form.kind')}</label>
          <select id="pl-kind-filter" value={kind} onChange={e => setKind(e.target.value)}>
            <option value="">{t('planlib.kind_all')}</option>
            {DOCUMENT_KINDS.map(k => <option key={k} value={k}>{t(`planlib.kind.${k}`)}</option>)}
          </select>
          <label htmlFor="pl-search" className="pl-sr">{t('planlib.search')}</label>
          <input id="pl-search" placeholder={t('planlib.search')} value={search} onChange={e => setSearch(e.target.value)} />
        </div>
        {!lib.years.length && <div className="pl-empty">{t('planlib.empty')}</div>}
        {years.map(y => (
          <section key={y.year} className="pl-year">
            <div className="pl-year-head">
              <span className="pl-year-dot" />
              <h3>{y.year}</h3>
              <span className="pl-muted">{fill(t('planlib.year_plans'), { n: y.plans.length })} · {fill(t('planlib.year_docs'), { n: y.plans.reduce((n, p) => n + p.documents.length, 0) + y.documents.length })}</span>
            </div>
            <div className="pl-year-body">
              {y.plans.map(p => <PlanCard key={p.id} api={api} plan={p} year={y.year} plansById={plansById} canEdit={canEdit} onOpenPlan={onOpenPlan} onView={setViewing} onEdit={d => setEditing(d)} onChanged={load} />)}
              {y.documents.length > 0 && (
                <article className="pl-plan pl-loose">
                  <div className="pl-plan-name">{fill(t('planlib.other_docs'), { year: y.year })}</div>
                  {y.documents.map(d => <DocumentRow key={d.id} api={api} doc={d} plansById={plansById} canEdit={canEdit} onView={setViewing} onEdit={doc => setEditing(doc)} onChanged={load} />)}
                </article>
              )}
            </div>
          </section>
        ))}
      </>}
      {viewing && <DocumentViewer api={api} doc={viewing} onClose={() => setViewing(null)} />}
      {editing && <DocumentForm api={api} plans={planOptions} doc={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load() }} />}
    </div>
  )
}

/** Plan page card: the plan's own documents and the reports that follow it up. */
export function PlanDocumentsCard({ planId, planOptions }: { planId: string; planOptions: Array<{ id: string; name: string }> }) {
  const { t, isAR } = useLang()
  const api = useMemo(() => makePlanLibraryApi(), [])
  const canEdit = useCanEditPlanDocuments()
  const [docs, setDocs] = useState<PlanDocument[] | null>(null)
  const [viewing, setViewing] = useState<PlanDocument | null>(null)
  const [editing, setEditing] = useState<PlanDocument | null | 'new'>(null)
  const load = useCallback(() => { api.list(planId).then(setDocs).catch(() => setDocs([])) }, [api, planId])
  useEffect(() => { load() }, [load])
  const plansById = useMemo(() => new Map(planOptions.map(p => [p.id, p.name])), [planOptions])
  return (
    <div className="pl-card" dir={isAR ? 'rtl' : 'ltr'}>
      <div className="pl-head">
        <div className="pl-subhead" style={{ margin: 0 }}>{t('planlib.documents')} <HelpTip text={t('planlib.help')} /></div>
        {canEdit && <button className="pl-btn" onClick={() => setEditing('new')}>{t('planlib.add')}</button>}
      </div>
      {!docs && <div className="pl-muted">{t('planlib.loading')}</div>}
      {docs && !docs.length && <div className="pl-muted">{t('planlib.no_documents')}</div>}
      {docs?.map(d => <DocumentRow key={d.id} api={api} doc={d} plansById={plansById} canEdit={canEdit} onView={setViewing} onEdit={doc => setEditing(doc)} onChanged={load} />)}
      {viewing && <DocumentViewer api={api} doc={viewing} onClose={() => setViewing(null)} />}
      {editing && <DocumentForm api={api} plans={planOptions} defaultPlanId={planId} doc={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load() }} />}
    </div>
  )
}
