import { useEffect, useState } from 'react'
import { useLang } from '../../contexts/LangContext'
import HelpTip from '../../components/HelpTip'
import { DeliverableKind, TemplateInfo, admApi } from './admCyclesApi'
import { ErrorBox, day } from './shared'

/** The organization's template for each deliverable: upload / replace, download, remove. */
export default function Templates({ canEdit }: { canEdit: boolean }) {
  const { t, isAR } = useLang()
  const [list, setList] = useState<TemplateInfo[] | null>(null)
  const [err, setErr] = useState<unknown>(null)
  const [busy, setBusy] = useState<string | null>(null)
  useEffect(() => { admApi.templates().then(setList).catch(setErr) }, [])
  const run = async (kind: DeliverableKind, fn: () => Promise<TemplateInfo[] | unknown>) => {
    setBusy(kind); setErr(null)
    try { const r = await fn(); if (Array.isArray(r)) setList(r as TemplateInfo[]) } catch (e) { setErr(e) } finally { setBusy(null) }
  }
  return (
    <div>
      <p className="ac-muted">{t('ac.tpl.intro')} <HelpTip text={t('ac.tpl.help')} /></p>
      <ErrorBox error={err} t={t} />
      {!list && !err && <p>{t('ac.loading')}</p>}
      <div className="ac-grid">
        {list?.map(x => (
          <section key={x.kind} className="ac-card">
            <h3 className="ac-card-title">{isAR ? x.nameAr : x.nameEn}</h3>
            <div className="ac-muted ac-small">{x.format === 'PPTX' ? 'PowerPoint' : 'Word'} · {t('ac.tpl.stage')} {x.stage}{x.perDomain ? ` · ${t('ac.tpl.per_domain')}` : ''}</div>
            {x.template ? (
              <p className="ac-small">{x.template.fileName} · {Math.round(x.template.size / 1024)} KB · {day(x.template.uploadedAt)} · {x.template.placeholders} {t('ac.tpl.placeholders')}</p>
            ) : <p className="ac-warn-text ac-small">{t('ac.tpl.none')}</p>}
            <div className="ac-actions">
              {canEdit && (
                <label className="ac-btn">
                  {busy === x.kind ? t('ac.saving') : x.template ? t('ac.tpl.replace') : t('ac.tpl.upload')}
                  <input type="file" className="ac-hidden-file" aria-label={`${t('ac.tpl.upload')} ${isAR ? x.nameAr : x.nameEn}`} accept={x.format === 'PPTX' ? '.pptx' : '.docx'}
                    onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) run(x.kind, () => admApi.uploadTemplate(x.kind, f)) }} />
                </label>
              )}
              {x.template && <button type="button" className="ac-btn" onClick={() => run(x.kind, () => admApi.downloadTemplate(x))}>{t('ac.download')}</button>}
              {x.template && canEdit && <button type="button" className="ac-btn ac-btn-link" onClick={() => { if (window.confirm(t('ac.tpl.remove_confirm'))) run(x.kind, () => admApi.removeTemplate(x.kind)) }}>{t('ac.remove')}</button>}
            </div>
          </section>
        ))}
      </div>
    </div>
  )
}
