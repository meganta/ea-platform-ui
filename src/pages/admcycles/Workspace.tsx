import { useCallback, useEffect, useState } from 'react'
import { useLang } from '../../contexts/LangContext'
import HelpTip from '../../components/HelpTip'
import { Cycle, CycleStatus, Options, Rights, admApi } from './admCyclesApi'
import { ErrorBox, day } from './shared'
import { CharterTab, DomainsTab, FutureTab, GapsTab, RequirementsTab } from './ContentTabs'
import InitiativesTab from './InitiativesTab'
import { DeliverablesTab, ImpactTab, OverviewTab } from './CycleTabs'

export const WS_TABS = ['overview', 'charter', 'domains', 'future', 'gaps', 'initiatives', 'requirements', 'impact', 'deliverables'] as const
export type WsTab = typeof WS_TABS[number]
/** Next steps of the cycle's life (the backend checks each move). */
export const NEXT: Record<CycleStatus, CycleStatus[]> = { DRAFT: ['CHARTER_APPROVED'], CHARTER_APPROVED: ['IN_PROGRESS', 'DRAFT'], IN_PROGRESS: ['COMPLETED', 'CHARTER_APPROVED'], COMPLETED: ['IN_PROGRESS'] }

export default function Workspace({ cycleId, rights, options, onBack }: { cycleId: string; rights: Rights | null; options: Options | null; onBack: () => void }) {
  const { t } = useLang()
  const [cycle, setCycle] = useState<Cycle | null>(null)
  const [tab, setTab] = useState<WsTab>('overview')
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
  const props = { cycle, canEdit, save, t }

  return (
    <div>
      <button type="button" className="ac-btn ac-btn-link" onClick={onBack}>← {t('ac.back')}</button>
      <div className="ac-ws-head">
        <div>
          <div className="ac-cycle-top"><span className="ac-code">{cycle.code}</span><span className={`ac-badge ac-st-${cycle.status}`}>{t(`ac.status.${cycle.status}`)}</span></div>
          <h2 className="ac-ws-title">{cycle.name}</h2>
          <div className="ac-muted ac-small">{t('ac.f.charterApprovedAt')}: {day(cycle.charterApprovedAt)} · {t('ac.f.completedAt')}: {day(cycle.completedAt)}</div>
        </div>
        {cycle.canEdit && (
          <div className="ac-actions">
            {NEXT[cycle.status].map(s => (
              <button key={s} type="button" className={`ac-btn ${STATUS_ORDER(s) > STATUS_ORDER(cycle.status) ? 'ac-btn-primary' : ''}`} disabled={moving} onClick={() => move(s)}>{t(`ac.move.${s}`)}</button>
            ))}
          </div>
        )}
      </div>
      <ErrorBox error={err} t={t} />
      {cycle.status === 'COMPLETED' && <p className="ac-note">{t('ac.completed_note')}</p>}
      <nav className="ac-tabs ac-tabs-scroll" role="tablist" aria-label={cycle.name}>
        {WS_TABS.map(x => <button key={x} type="button" role="tab" aria-selected={tab === x} className={`ac-tab ${tab === x ? 'ac-tab-active' : ''}`} onClick={() => setTab(x)}>{t(`ac.ws.${x}`)}</button>)}
      </nav>
      <p className="ac-muted">{t(`ac.ws_help.${tab}`)} <HelpTip text={t(`ac.ws_help.${tab}`)} /></p>
      {tab === 'overview' && <OverviewTab {...props} rights={rights} options={options} onChanged={setCycle} onDeleted={onBack} />}
      {tab === 'charter' && <CharterTab {...props} />}
      {tab === 'domains' && <DomainsTab {...props} options={options} />}
      {tab === 'future' && <FutureTab {...props} />}
      {tab === 'gaps' && <GapsTab {...props} />}
      {tab === 'initiatives' && <InitiativesTab {...props} />}
      {tab === 'requirements' && <RequirementsTab {...props} />}
      {tab === 'impact' && <ImpactTab {...props} options={options} />}
      {tab === 'deliverables' && <DeliverablesTab {...props} canGenerate={cycle.canEdit} />}
    </div>
  )
}
const STATUS_ORDER = (s: CycleStatus) => ['DRAFT', 'CHARTER_APPROVED', 'IN_PROGRESS', 'COMPLETED'].indexOf(s)
export type TabProps = { cycle: Cycle; canEdit: boolean; save: (section: string, value: unknown, domain?: string) => Promise<void>; t: (k: string) => string }
