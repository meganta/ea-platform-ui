import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useLang } from '../contexts/LangContext'
import HelpTip from '../components/HelpTip'
import { CycleSummary, Options, Rights, STATUSES, admApi } from './admcycles/admCyclesApi'
import { CycleTimeline, ModuleDashboard } from './admcycles/Charts'
import { allYears, chronological, filterCycles, periodOf } from './admcycles/cyclesModel'
import CreateCycle from './admcycles/CreateCycle'
import Templates from './admcycles/Templates'
import Workspace from './admcycles/Workspace'
import { Ltr } from './admcycles/shared'
import './admcycles/AdmCycles.css'

type Tab = 'cycles' | 'dashboard' | 'templates'
const TABS: Tab[] = ['cycles', 'dashboard', 'templates']

/**
 * Tailored ADM cycles: an EA development cycle run the organization's way (National EA Methodology stages,
 * DGA guidance), producing its deliverables in the organization's own templates, every version kept.
 */
export default function AdmCyclesPage() {
  const { t, isAR } = useLang()
  const [params, setParams] = useSearchParams()
  const cycleId = params.get('cycle')
  const tab = (params.get('tab') as Tab) || 'cycles'
  const [rights, setRights] = useState<Rights | null>(null)
  const [cycles, setCycles] = useState<CycleSummary[] | null>(null)
  const [options, setOptions] = useState<Options | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [filter, setFilter] = useState({ q: '', year: '', status: '' })
  const [view, setView] = useState<'cards' | 'timeline'>('cards')
  const open = (id: string) => setParams({ cycle: id })

  const load = useCallback(() => { admApi.list().then(setCycles).catch(e => setError(e.message)) }, [])
  useEffect(() => {
    admApi.me().then(setRights).catch(e => setError(e.message))
    admApi.options().then(setOptions).catch(() => setOptions({ goals: { strategic: [], dt: [], ea: [] }, views: [], scenarios: [] }))
    load()
  }, [load])

  return (
    <div className="ac-page" dir={isAR ? 'rtl' : 'ltr'}>
      <header className="ac-header">
        <div>
          <h1 className="ac-title">{t('ac.title')} <HelpTip text={t('ac.help')} /></h1>
          <p className="ac-subtitle">{t('ac.subtitle')}</p>
        </div>
        {!cycleId && rights?.canEdit && tab === 'cycles' && <button type="button" className="ac-btn ac-btn-primary" onClick={() => setCreating(true)}>+ {t('ac.new')}</button>}
      </header>
      {error && <div role="alert" className="ac-error">{t('ac.load_failed')}: {error}</div>}
      {cycleId ? (
        <Workspace cycleId={cycleId} rights={rights} options={options} onBack={() => { setParams({}); load() }} />
      ) : (
        <>
          <nav className="ac-tabs" role="tablist" aria-label={t('ac.title')}>
            {TABS.map(x => (
              <button key={x} type="button" role="tab" aria-selected={tab === x} className={`ac-tab ${tab === x ? 'ac-tab-active' : ''}`} onClick={() => setParams(x === 'cycles' ? {} : { tab: x })}>{t(`ac.tab.${x}`)}</button>
            ))}
          </nav>
          {tab === 'templates' && <Templates canEdit={!!rights?.canEdit} />}
          {tab !== 'templates' && !cycles && !error && <p>{t('ac.loading')}</p>}
          {tab !== 'templates' && cycles && !cycles.length && <p className="ac-muted">{t('ac.empty')}</p>}
          {tab === 'dashboard' && cycles && cycles.length > 0 && (
            <>
              <p className="ac-muted">{t('ac.dash.help')} <HelpTip text={t('ac.dash.help')} /></p>
              <ModuleDashboard cycles={cycles} onOpen={open} t={t} />
            </>
          )}
          {tab === 'cycles' && cycles && cycles.length > 0 && (() => {
            const shown = filterCycles(cycles, filter)
            const filtered = filter.q || filter.year || filter.status
            return (
              <>
                <div className="ac-filters">
                  <div className="ac-field">
                    <label htmlFor="ac-q" className="ac-label">{t('ac.list.search')}</label>
                    <input id="ac-q" type="search" className="ac-input" value={filter.q} onChange={e => setFilter(f => ({ ...f, q: e.target.value }))} />
                  </div>
                  <div className="ac-field">
                    <label htmlFor="ac-year" className="ac-label">{t('ac.list.year')}</label>
                    <select id="ac-year" className="ac-input" value={filter.year} onChange={e => setFilter(f => ({ ...f, year: e.target.value }))}>
                      <option value="">{t('ac.list.all')}</option>
                      {allYears(cycles).map(y => <option key={y} value={y}>{y}</option>)}
                    </select>
                  </div>
                  <div className="ac-field">
                    <label htmlFor="ac-status" className="ac-label">{t('ac.list.status')}</label>
                    <select id="ac-status" className="ac-input" value={filter.status} onChange={e => setFilter(f => ({ ...f, status: e.target.value }))}>
                      <option value="">{t('ac.list.all')}</option>
                      {STATUSES.map(x => <option key={x} value={x}>{t(`ac.status.${x}`)}</option>)}
                    </select>
                  </div>
                  <div className="ac-seg" role="group" aria-label={t('ac.list.view')}>
                    {(['cards', 'timeline'] as const).map(v => <button key={v} type="button" aria-pressed={view === v} className={`ac-seg-btn ${view === v ? 'ac-seg-on' : ''}`} onClick={() => setView(v)}>{t(`ac.list.view_${v}`)}</button>)}
                  </div>
                </div>
                <p className="ac-muted ac-small" role="status">{filtered ? `${shown.length} / ${cycles.length}` : cycles.length} {t('ac.list.count')}
                  {filtered && <button type="button" className="ac-btn ac-btn-link" onClick={() => setFilter({ q: '', year: '', status: '' })}>{t('ac.list.clear')}</button>}</p>
                {!shown.length && <p className="ac-muted">{t('ac.list.none')}</p>}
                {view === 'timeline' ? <section className="ac-card"><CycleTimeline cycles={chronological(shown)} onOpen={open} t={t} /></section> : (
                  <div className="ac-grid">
                    {shown.map(c => {
                      const p = periodOf(c)
                      const f = c.facts
                      return (
                        <button key={c.id} type="button" className="ac-cycle" onClick={() => open(c.id)} title={`${t('ac.f.eaGoal')}: ${c.eaGoal}`}>
                          <div className="ac-cycle-top">
                            <Ltr className="ac-code">{c.code}</Ltr><span className={`ac-badge ac-st-${c.status}`}>{t(`ac.status.${c.status}`)}</span>
                            <span className="ac-chip ac-chip-end" title={c.domains.map(d => t(`ac.domain.${d}`)).join('، ')}>{c.domains.length === 1 ? t(`ac.domain.${c.domains[0]}`) : `${c.domains.length} ${t('ac.list.domains')}`}</span>
                          </div>
                          <div className="ac-cycle-name">{c.name}</div>
                          <div className="ac-muted ac-small"><Ltr>{`${p.start} – ${p.end || t('ac.dash.ongoing')}`}</Ltr></div>
                          <div className="ac-cycle-nums">
                            <span><strong>{f?.initiatives.total ?? '—'}</strong> {t('ac.ov.initiatives')}</span>
                            <span><strong>{f?.gaps.total ?? '—'}</strong> {t('ac.ov.gaps')}</span>
                            <span><strong>{f ? <Ltr>{`${f.deliverables.issued}/${f.deliverables.needed}`}</Ltr> : c.deliverables}</strong> {t('ac.list.deliverables')}</span>
                          </div>
                        </button>
                      )
                    })}
                  </div>
                )}
              </>
            )
          })()}
        </>
      )}
      {creating && options && (
        <CreateCycle options={options} onCancel={() => setCreating(false)} onCreated={c => { setCreating(false); setParams({ cycle: c.id }) }} />
      )}
    </div>
  )
}
