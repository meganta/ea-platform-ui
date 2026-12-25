import { useEffect, useState } from 'react'
import HelpTip from '../../components/HelpTip'
import { useLang } from '../../contexts/LangContext'
import { Chip } from './RoadmapChip'
import { RoadmapApi, day } from './roadmapModel'

/** Domain codes the EA plans use on their activities and deliverables. */
export const PLAN_DOMAINS = ['BUSINESS', 'BENEFICIARY_EXPERIENCE', 'APPLICATIONS', 'DATA', 'TECHNOLOGY', 'SECURITY']

/**
 * The EA plans' activities and deliverables linked to Repository objects,
 * in one timeline (`/ea-planning/roadmap`). Formerly its own "Roadmap" tab.
 */
export default function PlanActivitiesPanel({ api }: { api: RoadmapApi }) {
  const { t } = useLang()
  const [items, setItems] = useState<any[] | null>(null)
  const [domain, setDomain] = useState('')
  useEffect(() => {
    setItems(null)
    const q = domain ? `?domain=${encodeURIComponent(domain)}` : ''
    api.get(`/ea-planning/roadmap${q}`).then((d: any) => setItems(Array.isArray(d?.items) ? d.items : [])).catch(() => setItems([]))
  }, [api, domain])

  return (
    <div>
      <div className="rm-filters">
        <div className="rm-field">
          <span className="rm-row"><label htmlFor="rm-pa-domain">{t('roadmap.pa.domain')}</label><HelpTip text={t('roadmap.pa.help')} /></span>
          <select id="rm-pa-domain" className="rm-input" value={domain} onChange={e => setDomain(e.target.value)}>
            <option value="">{t('roadmap.dr.all')}</option>
            {PLAN_DOMAINS.map(d => <option key={d} value={d}>{t(`roadmap.pa.d.${d}`)}</option>)}
          </select>
        </div>
      </div>
      {items === null ? <p className="rm-muted" aria-busy="true">{t('roadmap.loading')}</p>
        : items.length === 0 ? <p className="rm-muted">{t('roadmap.pa.empty')}</p> : (
          <ul className="rm-list">
            {items.map((item: any, i: number) => (
              <li key={i} className="rm-item">
                <div className="rm-item-head">
                  <span className="rm-row">
                    <Chip tone={item.itemType === 'activity' ? 'info' : 'good'}>{t(item.itemType === 'activity' ? 'roadmap.pa.activity' : 'roadmap.pa.deliverable')}</Chip>
                    <span className="rm-item-name">{item.name}</span>
                  </span>
                  <span className="rm-muted" style={{ fontSize: 12 }}>{item.periodLabel || '—'}{item.periodStart ? ` · ${day(item.periodStart)} → ${day(item.periodEnd) || '?'}` : ''}</span>
                </div>
                <div className="rm-sub">{item.assetName} ({item.assetType}) · {item.planName}</div>
              </li>
            ))}
          </ul>
        )}
    </div>
  )
}
