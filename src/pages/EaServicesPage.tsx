import { ProceduresView } from './easervices/Procedures'
import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useLang } from '../contexts/LangContext'
import HelpTip from '../components/HelpTip'
import { EaService, Rights, easvcApi } from './easervices/easvcApi'
import Catalogue from './easervices/Catalogue'
import RequestForm from './easervices/RequestForm'
import RequestList from './easervices/RequestList'
import RequestDetail from './easervices/RequestDetail'
import Dashboard from './easervices/Dashboard'
import SettingsPanel from './easervices/SettingsPanel'
import './easervices/EaServices.css'

type Tab = 'catalogue' | 'procedures' | 'mine' | 'queue' | 'dashboard' | 'settings'

/** EA Services: the EA department's service catalogue, requests and their workflows, service levels and settings. */
export default function EaServicesPage() {
  const { t, isAR } = useLang()
  const [params, setParams] = useSearchParams()
  const requestId = params.get('request')
  const tab = (params.get('tab') as Tab) || 'catalogue'
  const [rights, setRights] = useState<Rights | null>(null)
  const [services, setServices] = useState<EaService[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [requesting, setRequesting] = useState<EaService | null>(null)

  const loadServices = useCallback(() => { easvcApi.catalogue().then(setServices).catch(e => setError(e.message)) }, [])
  useEffect(() => {
    easvcApi.me().then(setRights).catch(e => setError(e.message))
    loadServices()
  }, [loadServices])

  const go = (p: Record<string, string>) => setParams(p)
  const seesAll = !!rights && (rights.view || rights.process || rights.approve || rights.manage)
  const tabs: Tab[] = ['catalogue', 'procedures', 'mine', ...(seesAll ? ['queue', 'dashboard'] as Tab[] : []), ...(rights?.manage ? ['settings'] as Tab[] : [])]

  return (
    <div className="es-page" dir={isAR ? 'rtl' : 'ltr'}>
      <header className="es-header">
        <div>
          <h1 className="es-title">{t('es.title')} <HelpTip text={t('es.help')} /></h1>
          <p className="es-subtitle">{t('es.subtitle')}</p>
        </div>
      </header>
      {error && <div role="alert" className="es-error">{t('es.load_failed')}: {error}</div>}
      {requestId ? (
        <RequestDetail id={requestId} canAssign={!!rights?.process} onBack={() => go({ tab: tab === 'catalogue' ? 'mine' : tab })} />
      ) : (
        <>
          <nav className="es-tabs" role="tablist" aria-label={t('es.title')}>
            {tabs.map(x => (
              <button key={x} role="tab" aria-selected={tab === x} className={`es-tab ${tab === x ? 'es-tab-active' : ''}`} onClick={() => go({ tab: x })}>{t(`es.tab.${x}`)}</button>
            ))}
          </nav>
          {(!rights || !services) && !error && <p>{t('es.loading')}</p>}
          {rights && services && tab === 'catalogue' && <Catalogue services={services} rights={rights} onRequest={setRequesting} />}
          {rights && tab === 'procedures' && <ProceduresView />}
          {rights && services && tab === 'mine' && <RequestList scope="mine" services={services} onOpen={id => go({ tab: 'mine', request: id })} />}
          {rights && services && tab === 'queue' && seesAll && <RequestList scope="all" services={services} onOpen={id => go({ tab: 'queue', request: id })} />}
          {rights && tab === 'dashboard' && seesAll && <Dashboard />}
          {rights && tab === 'settings' && rights.manage && <SettingsPanel onChanged={loadServices} />}
        </>
      )}
      {requesting && (
        <RequestForm service={requesting} onCancel={() => setRequesting(null)} onCreated={r => { setRequesting(null); go({ tab: 'mine', request: r.id }) }} />
      )}
    </div>
  )
}
