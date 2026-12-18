import { useState } from 'react'
import { useLang } from '../../contexts/LangContext'
import { CARD_LISTS, EaService, Rights, nm } from './easvcApi'
import { fill } from './shared'
import { ProcessFlow } from './Procedures'

/** The EA service catalogue: one card per service, its service card and flow on demand, and Request. */
export default function Catalogue({ services, rights, onRequest }: { services: EaService[]; rights: Rights; onRequest: (s: EaService) => void }) {
  const { t, isAR } = useLang()
  const [open, setOpen] = useState<string | null>(null)
  return (
    <div className="es-catalogue">
      {services.map(s => {
        const internalOnly = s.serviceType === 'INTERNAL' && !rights.process && !rights.manage
        const expanded = open === s.id
        return (
          <article key={s.id} className="es-card es-service" data-testid={`service-${s.code}`}>
            <div className="es-service-head">
              <span className="es-code">{s.code}</span>
              <h3>{nm(s, isAR)}</h3>
            </div>
            <p className="es-dim es-clamp">{isAR ? s.descriptionAr || s.descriptionEn : s.descriptionEn || s.descriptionAr}</p>
            <div className="es-tags">
              <span className="es-badge es-neutral" title={t(`es.type_help.${s.serviceType}`)}>{t(`es.type.${s.serviceType}`)}</span>
              <span className="es-badge es-neutral">{s.effectiveSlaDays ? fill(t('es.target_days'), { n: s.effectiveSlaDays }) : t('es.no_target')}</span>
              <span className="es-badge es-neutral">{fill(t('es.steps_count'), { n: s.workflow.transitions.length })}</span>
              {!s.active && <span className="es-badge es-bad">{t('es.inactive')}</span>}
              {!!s.processes?.length && <span className="es-badge es-info" title={t('es.proc.badge_help')}>{fill(t('es.proc.runs_by'), { names: s.processes.map(p => nm(p, isAR)).join(' + ') })}</span>}
            </div>
            <div className="es-row">
              {rights.request && s.active && !internalOnly && <button className="btn btn-primary" onClick={() => onRequest(s)}>{t('es.request')}</button>}
              {internalOnly && <span className="es-dim">{t('es.internal_only')}</span>}
              <button className="btn btn-secondary" aria-expanded={expanded} onClick={() => setOpen(expanded ? null : s.id)}>{expanded ? t('es.hide_details') : t('es.details')}</button>
            </div>
            {expanded && (
              <div className="es-service-more">
                {s.details && (
                  <div className="es-card-grid" dir="rtl" lang="ar">
                    {CARD_LISTS.map(k => (s.details?.[k]?.length ? (
                      <section key={k}>
                        <h4>{t(`es.card.${k}`)}</h4>
                        <ul className="es-list">{s.details[k]!.map((x, i) => <li key={i}>{x}</li>)}</ul>
                      </section>
                    ) : null))}
                    <p className="es-dim es-wide">{t('es.card_lang_note')}</p>
                  </div>
                )}
                <h4>{t('es.flow')}</h4>
                {s.processes?.length ? <ProcessFlow workflow={s.workflow} /> : <ol className="es-flow">
                  {s.workflow.transitions.map(tr => (
                    <li key={tr.code}>
                      <strong>{nm(tr, isAR)}</strong>
                      <span className="es-dim"> · {t(`es.performer.${tr.performer}`)} → {nm(s.workflow.statuses.find(x => x.code === tr.to), isAR)}</span>
                    </li>
                  ))}
                </ol>}
              </div>
            )}
          </article>
        )
      })}
    </div>
  )
}
