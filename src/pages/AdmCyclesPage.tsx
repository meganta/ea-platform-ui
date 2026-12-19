import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useLang } from '../contexts/LangContext'
import HelpTip from '../components/HelpTip'
import { CycleSummary, Options, Rights, admApi } from './admcycles/admCyclesApi'
import CreateCycle from './admcycles/CreateCycle'
import Templates from './admcycles/Templates'
import Workspace from './admcycles/Workspace'
import { day } from './admcycles/shared'
import './admcycles/AdmCycles.css'

type Tab = 'cycles' | 'templates'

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
            {(['cycles', 'templates'] as Tab[]).map(x => (
              <button key={x} type="button" role="tab" aria-selected={tab === x} className={`ac-tab ${tab === x ? 'ac-tab-active' : ''}`} onClick={() => setParams(x === 'cycles' ? {} : { tab: x })}>{t(`ac.tab.${x}`)}</button>
            ))}
          </nav>
          {tab === 'templates' ? <Templates canEdit={!!rights?.canEdit} /> : (
            <>
              {!cycles && !error && <p>{t('ac.loading')}</p>}
              {cycles && !cycles.length && <p className="ac-muted">{t('ac.empty')}</p>}
              {cycles && cycles.length > 0 && (
                <div className="ac-grid">
                  {cycles.map(c => (
                    <button key={c.id} type="button" className="ac-cycle" onClick={() => setParams({ cycle: c.id })}>
                      <div className="ac-cycle-top"><bdi dir="ltr" className="ac-code">{c.code}</bdi><span className={`ac-badge ac-st-${c.status}`}>{t(`ac.status.${c.status}`)}</span></div>
                      <div className="ac-cycle-name">{c.name}</div>
                      <div className="ac-muted ac-small">{t('ac.f.eaGoal')}: {c.eaGoal}</div>
                      <div className="ac-chips">{c.domains.map(d => <span key={d} className="ac-chip">{t(`ac.domain.${d}`)}</span>)}</div>
                      <div className="ac-muted ac-small">{c.deliverables ? `${t('ac.deliverables_count')}: ${c.deliverables} · ${t('ac.last_generated')} ${day(c.lastGenerated)}` : t('ac.no_deliverables')}</div>
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
        </>
      )}
      {creating && options && (
        <CreateCycle options={options} onCancel={() => setCreating(false)} onCreated={c => { setCreating(false); setParams({ cycle: c.id }) }} />
      )}
    </div>
  )
}
