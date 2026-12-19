import { useCallback, useEffect, useState } from 'react'
import { useLang } from '../../contexts/LangContext'
import HelpTip from '../../components/HelpTip'
import { Content, Cycle, CycleStatus, Options, Rights, admApi } from './admCyclesApi'
import { ErrorBox, Ltr, day } from './shared'
import { CharterTab, DomainsTab, FutureTab, GapsTab, RequirementsTab } from './ContentTabs'
import InitiativesTab from './InitiativesTab'
import { DeliverablesTab, ImpactTab } from './CycleTabs'
import { OverviewTab } from './Overview'

export const WS_TABS = ['overview', 'charter', 'domains', 'future', 'gaps', 'initiatives', 'requirements', 'impact', 'deliverables'] as const
export type WsTab = typeof WS_TABS[number]
/** Next steps of the cycle's life (the backend checks each move). */
export const NEXT: Record<CycleStatus, CycleStatus[]> = { DRAFT: ['CHARTER_APPROVED'], CHARTER_APPROVED: ['IN_PROGRESS', 'DRAFT'], IN_PROGRESS: ['COMPLETED', 'CHARTER_APPROVED'], COMPLETED: ['IN_PROGRESS'] }

export default function Workspace({ cycleId, rights, options, onBack }: { cycleId: string; rights: Rights | null; options: Options | null; onBack: () => void }) {
  const { t } = useLang()
  const [cycle, setCycle] = useState<Cycle | null>(null)
  const [tab, setTab] = useState<WsTab>('overview')
  const [focus, setFocus] = useState<Focus>({})
  const go = useCallback((x: WsTab, f: Focus = {}) => { setFocus(f); setTab(x) }, [])
  const [err, setErr] = useState<unknown>(null)
  const [moving, setMoving] = useState(false)
  const reload = useCallback(() => admApi.get(cycleId).then(setCycle).catch(setErr), [cycleId])
  useEffect(() => { reload() }, [reload])

  if (!cycle) return <div><button type="button" className="ac-btn ac-btn-link" onClick={onBack}>← {t('ac.back')}</button>{err ? <ErrorBox error={err} t={t} /> : <p>{t('ac.loading')}</p>}</div>
  const canEdit = cycle.canEdit && cycle.status !== 'COMPLETED'
  const move = async (s: CycleStatus) => {
    setMoving(true); setErr(null)
    try { setCycle(await admApi.setStatus(cycle.id, s)) } catch (e) { setErr(e) } finally { setMoving(false) }
  }
  const save = async (section: string, value: unknown, domain?: string) => { await admApi.saveSection(cycle.id, section, value, domain); await reload() }
  const props = { cycle, canEdit, save, t, go, focus }
  const tabs = WS_TABS.filter(x => tabInCycle(x, cycle.stages) || tabHasContent(x, cycle.content))
  const done = cycle.status === 'COMPLETED'
  const label = (s: CycleStatus) => (done && s === 'IN_PROGRESS' ? t('ac.move.reopen') : t(`ac.move.${s}`))

  return (
    <div>
      <button type="button" className="ac-btn ac-btn-link" onClick={onBack}>← {t('ac.back')}</button>
      <div className="ac-ws-head">
        <div>
          <div className="ac-cycle-top"><Ltr className="ac-code">{cycle.code}</Ltr><span className={`ac-badge ac-st-${cycle.status}`}>{t(`ac.status.${cycle.status}`)}</span></div>
          <h2 className="ac-ws-title">{cycle.name}</h2>
          <div className="ac-muted ac-small">{t('ac.f.charterApprovedAt')}: {day(cycle.charterApprovedAt)} · {t('ac.f.completedAt')}: {day(cycle.completedAt)}</div>
        </div>
        {cycle.canEdit && (
          <div className="ac-actions">
            {NEXT[cycle.status].map(s => (
              <button key={s} type="button" className={`ac-btn ${!done && STATUS_ORDER(s) > STATUS_ORDER(cycle.status) ? 'ac-btn-primary' : ''}`} disabled={moving}
                onClick={() => { if (done && !window.confirm(t('ac.reopen_confirm'))) return; move(s) }}>{label(s)}</button>
            ))}
          </div>
        )}
      </div>
      <ErrorBox error={err} t={t} />
      {cycle.status === 'COMPLETED' && <p className="ac-note">{t('ac.completed_note')}</p>}
      <nav className="ac-tabs ac-tabs-scroll" role="tablist" aria-label={cycle.name}>
        {tabs.map(x => {
          const own = TAB_STAGES[x]
          const outside = !tabInCycle(x, cycle.stages)
          return (
            <button key={x} type="button" role="tab" aria-selected={tab === x} className={`ac-tab ${tab === x ? 'ac-tab-active' : ''} ${outside ? 'ac-tab-outside' : ''}`} onClick={() => go(x)}
              title={outside ? t('ac.not_in_cycle') : undefined}>
              {t(`ac.ws.${x}`)}
              {own && <span className="ac-tab-stage" aria-label={`${t('ac.f.stage')} ${own.join(', ')}`}>{own.join('·')}</span>}
            </button>
          )
        })}
      </nav>
      <p className="ac-muted">{t(`ac.ws_help.${tab}`)} <HelpTip text={t(`ac.ws_help.${tab}`)} /></p>
      {!tabInCycle(tab, cycle.stages) && <p className="ac-note">{t('ac.not_in_cycle_note')}</p>}
      {tab === 'overview' && <OverviewTab {...props} rights={rights} options={options} onChanged={setCycle} onDeleted={onBack} />}
      {tab === 'charter' && <CharterTab {...props} />}
      {tab === 'domains' && <DomainsTab {...props} options={options} onReload={reload} canApplyState={cycle.canEdit && (cycle.status !== 'COMPLETED' || !!rights?.canDelete)} />}
      {tab === 'future' && <FutureTab {...props} />}
      {tab === 'gaps' && <GapsTab {...props} />}
      {tab === 'initiatives' && <InitiativesTab {...props} />}
      {tab === 'requirements' && <RequirementsTab {...props} />}
      {tab === 'impact' && <ImpactTab {...props} options={options} />}
      {tab === 'deliverables' && <DeliverablesTab {...props} canGenerate={cycle.canEdit} />}
    </div>
  )
}
/** The methodology stages each tab holds (stage 1 is in every cycle). */
export const TAB_STAGES: Partial<Record<WsTab, string[]>> = { charter: ['1'], domains: ['2', '4'], future: ['3'], gaps: ['5'], initiatives: ['6'], requirements: ['7'] }
const filled = (o: unknown): boolean => Array.isArray(o) ? o.some(filled) : o && typeof o === 'object' ? Object.values(o).some(filled) : typeof o === 'number' || (typeof o === 'string' && o.trim() !== '')
/** Whether a stage tab has recorded content (a stage left out of the cycle is still shown when it does). */
export function tabHasContent(tab: WsTab, c: Content): boolean {
  if (tab === 'domains') return filled(Object.values(c.domains || {}).map(d => d && { ...d, purpose: '' }))
  if (tab === 'future') return filled([c.trends, c.emergingTech])
  if (tab === 'gaps') return filled(c.gaps)
  if (tab === 'initiatives') return filled(c.initiatives)
  if (tab === 'requirements') return filled([c.changeImpact, c.kpis, c.feedback])
  return true
}
export function tabInCycle(tab: WsTab, stages: string[]): boolean {
  const own = TAB_STAGES[tab]
  return !own || own.some(s => s === '1' || stages.includes(s))
}
const STATUS_ORDER = (s: CycleStatus) => ['DRAFT', 'CHARTER_APPROVED', 'IN_PROGRESS', 'COMPLETED'].indexOf(s)
/** Where a link from another tab points (a domain, an initiative by its position). */
export type Focus = { domain?: string; initiative?: number }
export type TabProps = { cycle: Cycle; canEdit: boolean; save: (section: string, value: unknown, domain?: string) => Promise<void>; t: (k: string) => string; go?: (tab: WsTab, focus?: Focus) => void; focus?: Focus }
