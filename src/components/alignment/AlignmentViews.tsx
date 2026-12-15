import { useMemo, useState } from 'react'
import HelpTip from '../HelpTip'
import { AlignmentLevel, AlignmentLink, AlignmentNode } from '../../lib/strategy-alignment'
import { AlignmentPath, GoalStory, alignmentStats, coverageMatrix, functionCoverage, goalStories, splitCode } from './alignmentModel'
import './Alignment.css'

type T = (key: string) => string
const fill = (text: string, values: Record<string, string | number>) => Object.entries(values).reduce((out, [k, v]) => out.split(`{${k}}`).join(String(v)), text)

/** An element as a chip: its code as a badge, its text, the full title (and description) on hover. */
export function Chip({ node, level }: { node: AlignmentNode; level?: AlignmentLevel }) {
  const { code, text } = splitCode(node.title)
  return <span className={`al-chip al-lv-${level || node.level}`} title={node.description ? `${node.title}\n${node.description}` : node.title}>
    {code && <b className="al-code">{code}</b>}<span>{text}</span>
  </span>
}

interface Props { t: T; nodes: AlignmentNode[]; links: AlignmentLink[]; paths?: AlignmentPath[]; gaps: number }

/** The impact chain: level counts, then one story card per EA goal. */
export function AlignmentOverview({ t, nodes, links, paths, gaps }: Props) {
  const stories = useMemo(() => goalStories(nodes, links, paths), [nodes, links, paths])
  const stats = useMemo(() => alignmentStats(nodes, links), [nodes, links])
  const [open, setOpen] = useState(false)
  return <div className="al-overview">
    <h3 className="al-heading">{t('strategy.align.ov.chain')}<HelpTip text={t('strategy.align.ov.help')} /></h3>
    <ol className="al-chain" aria-label={t('strategy.align.ov.chain')}>
      {stats.levels.map(({ level, count }) => <li key={level} className={`al-lv-${level}`} data-testid={`al-count-${level}`}>
        <strong>{count}</strong><span>{t(`strategy.align.level.${level}`)}</span>
      </li>)}
    </ol>
    <div className="stat-grid-4 al-stats">
      <div className="al-stat"><strong>{stats.kpis}</strong><span>{t('strategy.align.ov.kpis')}</span><small>{fill(t('strategy.align.ov.kpis_formula'), { n: stats.kpisWithFormula })}</small></div>
      <div className="al-stat"><strong>{stats.links}</strong><span>{t('strategy.align.ov.links')}</span><small>{fill(t('strategy.align.ov.links_confirmed'), { n: stats.confirmed })}</small></div>
      <div className="al-stat"><strong>{stats.initiatives}</strong><span>{t('strategy.align.ov.initiatives')}</span></div>
      <div className={`al-stat${gaps ? ' al-warn' : ''}`}><strong>{gaps}</strong><span>{t('strategy.align.ov.gaps')}</span></div>
    </div>
    {!stories.length ? <p className="impact-note">{t('strategy.align.ov.no_goals')}</p> : <>
      <div className="al-toolbar"><button type="button" onClick={() => setOpen(o => !o)} aria-expanded={open}>{t(open ? 'strategy.align.ov.collapse_all' : 'strategy.align.ov.expand_all')}</button></div>
      <div className="al-stories">{stories.map(s => <GoalCard key={s.goal.key} t={t} story={s} open={open} />)}</div>
    </>}
  </div>
}

function GoalCard({ t, story, open }: { t: T; story: GoalStory; open: boolean }) {
  const { code, text } = splitCode(story.goal.title)
  const procedures = story.services.reduce((n, s) => n + s.procedures.length, 0)
  return <article className="al-card" data-testid={`al-goal-${code || story.goal.key}`} aria-labelledby={`al-goal-title-${story.goal.id}`}>
    <header className="al-card-head">
      {code && <span className="al-goal-code">{code}</span>}
      <div>
        <h4 id={`al-goal-title-${story.goal.id}`}>{text}</h4>
        {story.goal.description && <p className="al-pillar">{story.goal.description}</p>}
      </div>
      {story.agreed && <span className="al-agreed">{t('strategy.align.ov.agreed')}</span>}
    </header>
    <section className="al-serves" aria-label={t('strategy.align.ov.serves')}>
      <div><span className="al-label">{t('strategy.align.ov.digital')}</span><div className="al-chips">{story.dtGoals.length ? story.dtGoals.map(n => <Chip key={n.key} node={n} />) : <em className="al-none">{t('strategy.align.ov.none')}</em>}</div></div>
      <div><span className="al-label">{t('strategy.align.ov.business')}</span><div className="al-chips">{story.businessGoals.length ? story.businessGoals.map(n => <Chip key={n.key} node={n} />) : <em className="al-none">{t('strategy.align.ov.none')}</em>}</div></div>
    </section>
    <section className="al-measure" aria-label={t('strategy.align.ov.measured_by')}>
      <span className="al-label">{t('strategy.align.ov.measured_by')}</span>
      {story.kpis.length ? story.kpis.map(k => <div key={k.key} className="al-kpi">
        <Chip node={k} />
        {k.target && <span className="al-target">{t('strategy.align.ov.target')}: {k.target}</span>}
        {k.formula && <p className="al-formula"><span>{t('strategy.align.ov.formula')}:</span> {k.formula}</p>}
      </div>) : <em className="al-none">{t('strategy.align.ov.none')}</em>}
    </section>
    {story.values.map(v => <blockquote key={v.key} className="al-value"><span className="al-label">{t('strategy.align.ov.value')}</span>{v.title}</blockquote>)}
    <section className="al-delivery" aria-label={t('strategy.align.ov.delivered_by')}>
      <span className="al-label">{t('strategy.align.ov.delivered_by')} · {fill(t('strategy.align.ov.services_count'), { n: story.services.length, p: procedures })}</span>
      {!story.services.length ? <p className="al-none">{t('strategy.align.ov.no_services')}</p> : story.services.map(s => <details key={s.service.key} className="al-service" open={open}>
        <summary><Chip node={s.service} /><span className="al-count">{s.procedures.length}</span></summary>
        {!!s.functions.length && <div className="al-fns"><span className="al-label">{t('strategy.align.ov.functions')}</span><div className="al-chips">{s.functions.map(f => <Chip key={f.key} node={f} />)}</div></div>}
        <span className="al-label">{t('strategy.align.ov.procedures')}</span>
        {s.procedures.length ? <ul className="al-procs">{s.procedures.map(p => <li key={p.procedure.key}><Chip node={p.procedure} />{p.kpis.map(k => <Chip key={k.key} node={k} />)}</li>)}</ul> : <p className="al-none">{t('strategy.align.ov.no_procedure')}</p>}
      </details>)}
    </section>
  </article>
}

/** Services x EA goals, then functions with the services that carry them out. */
export function AlignmentCoverage({ t, nodes, links, paths }: Omit<Props, 'gaps'>) {
  const matrix = useMemo(() => coverageMatrix(nodes, links, paths), [nodes, links, paths])
  const functions = useMemo(() => functionCoverage(nodes, links), [nodes, links])
  if (!matrix.services.length || !matrix.goals.length) return <p className="impact-note">{t('strategy.align.cov.empty')}</p>
  const state = (c: string) => t(c === 'DIRECT' ? 'strategy.align.cov.direct' : 'strategy.align.cov.indirect')
  return <div className="al-coverage">
    <h3 className="al-heading">{t('strategy.align.cov.title')}<HelpTip text={t('strategy.align.cov.help')} /></h3>
    <p className="al-legend"><span><i className="al-dot al-direct" aria-hidden="true" /> {t('strategy.align.cov.direct')}</span><span><i className="al-dot al-indirect" aria-hidden="true" /> {t('strategy.align.cov.indirect')}</span></p>
    <div className="al-matrix-wrap"><table className="al-matrix">
      <thead><tr>
        <th scope="col">{t('strategy.align.cov.service')}</th>
        {matrix.goals.map(g => { const { code, text } = splitCode(g.title); return <th key={g.key} scope="col" title={g.title}><span className="al-goal-code sm">{code || '•'}</span><span className="al-th-text">{text}</span></th> })}
        <th scope="col">{t('strategy.align.cov.goals_served')}</th>
      </tr></thead>
      <tbody>{matrix.services.map(s => {
        const served = matrix.goals.filter(g => matrix.cell(s.key, g.key).coverage === 'DIRECT').length
        return <tr key={s.key} className={served ? '' : 'al-row-orphan'}>
          <th scope="row"><Chip node={s} /></th>
          {matrix.goals.map(g => {
            const c = matrix.cell(s.key, g.key)
            const label = c.coverage === 'NONE' ? '' : fill(t('strategy.align.cov.cell'), { service: splitCode(s.title).code || s.title, goal: splitCode(g.title).code || g.title, state: state(c.coverage), n: c.procedures })
            return <td key={g.key} className={`al-cell al-${c.coverage.toLowerCase()}`} title={label} aria-label={label || undefined}>
              {c.coverage === 'DIRECT' && <span className="al-dot al-direct">{c.procedures || ''}</span>}
              {c.coverage === 'INDIRECT' && <span className="al-dot al-indirect" />}
            </td>
          })}
          <td className="al-total">{served}</td>
        </tr>
      })}</tbody>
      <tfoot><tr><th scope="row">{t('strategy.align.cov.services_on_goal')}</th>{matrix.goals.map(g => { const n = matrix.services.filter(s => matrix.cell(s.key, g.key).coverage === 'DIRECT').length; return <td key={g.key} className={`al-total${n ? '' : ' al-zero'}`}>{n}</td> })}<td /></tr></tfoot>
    </table></div>
    {!matrix.orphanServices.length && !matrix.uncoveredGoals.length ? <p className="al-ok" role="status">{t('strategy.align.cov.all_covered')}</p> : <div className="al-gap-boxes">
      {!!matrix.uncoveredGoals.length && <div className="al-gap-box"><strong>{t('strategy.align.cov.uncovered')}</strong><div className="al-chips">{matrix.uncoveredGoals.map(g => <Chip key={g.key} node={g} />)}</div></div>}
      {!!matrix.orphanServices.length && <div className="al-gap-box"><strong>{t('strategy.align.cov.orphans')}</strong><div className="al-chips">{matrix.orphanServices.map(s => <Chip key={s.key} node={s} />)}</div></div>}
    </div>}
    {!!functions.length && <>
      <h3 className="al-heading">{t('strategy.align.cov.functions_title')}<HelpTip text={t('strategy.align.cov.functions_help')} /></h3>
      <ul className="al-functions">{functions.map(({ fn, services }) => <li key={fn.key} className={services.length ? '' : 'al-row-orphan'}>
        <Chip node={fn} />
        <span className="al-arrow" aria-hidden="true">←</span>
        <div className="al-chips">{services.length ? services.map(s => <Chip key={s.key} node={s} />) : <em className="al-none">{t('strategy.align.cov.no_service')}</em>}</div>
      </li>)}</ul>
    </>}
  </div>
}

