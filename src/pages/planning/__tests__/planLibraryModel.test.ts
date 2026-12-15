import fs from 'fs'
import path from 'path'
import { DOCUMENT_KINDS, ACTIVITY_STATUSES, filterLibrary, fileSize, fill, longDate, monthLabel, spanOf, timelineMonths, uploadForm, docDate, planName } from '../planLibraryModel'
import { PLAN_LIBRARY_TRANSLATIONS } from '../planLibraryStrings'

const plan = (over: any = {}) => ({
  id: 'p1', nameEn: 'Communication plan', nameAr: 'خطة التواصل', status: 'ACTIVE', createdAt: '2026-12-01', year: 2025, years: [2025],
  documents: [], planDocuments: 0, reports: 0, reportedAchievementPct: null, reportedAt: null,
  activityProgress: { total: 0, done: 0, inProgress: 0, delayed: 0, planned: 0, cancelled: 0 }, schedule: [], ...over,
})
const doc = (over: any = {}) => ({ id: 'd1', planId: 'p1', relatedPlanIds: [], kind: 'PLAN', title: 'Plan file', year: 2025, fileName: 'a.pptx', mimeType: 'x', size: 10, createdAt: '2026-12-01', ...over })

describe('planLibraryModel', () => {
  it('writes document dates out with Latin digits in both languages', () => {
    expect(longDate('2025-12-15T00:00:00.000Z', false)).toBe('15 December 2025')
    const ar = longDate('2025-12-15T00:00:00.000Z', true)
    expect(ar).toContain('2025')
    expect(ar).toMatch(/[؀-ۿ]/)
    expect(longDate('2025-01-01T00:00:00.000Z', false)).toBe('January 2025')
    expect(longDate(null, false)).toBe('')
    expect(longDate('nonsense', false)).toBe('')
  })

  it('prefers the issue date, then approval', () => {
    expect(docDate({ issuedAt: '2025-01-01', approvedAt: '2025-02-01' })).toBe('2025-01-01')
    expect(docDate({ issuedAt: null, approvedAt: '2025-02-01' })).toBe('2025-02-01')
  })

  it('names plans in the reader\'s language with a fallback', () => {
    expect(planName({ nameEn: 'A', nameAr: 'ب' }, true)).toBe('ب')
    expect(planName({ nameEn: 'A', nameAr: null }, true)).toBe('A')
  })

  it('filters by year, kind and search, dropping empty years', () => {
    const lib: any = { totals: {}, years: [
      { year: 2026, plans: [plan({ id: 'p2', nameEn: 'Cycles 2026', nameAr: 'دورات التطوير', year: 2026, documents: [doc({ id: 'x', kind: 'PROGRESS_REPORT', title: 'H1 report' })] })], documents: [] },
      { year: 2025, plans: [plan({ documents: [doc()] })], documents: [doc({ id: 'loose', planId: null, kind: 'ASSESSMENT_REPORT', title: 'Maturity' })] },
    ] }
    expect(filterLibrary(lib, { year: 2025 }).map(y => y.year)).toEqual([2025])
    const reports = filterLibrary(lib, { kind: 'PROGRESS_REPORT' })
    expect(reports.map(y => y.year)).toEqual([2026])
    expect(reports[0].plans[0].documents.map((d: any) => d.id)).toEqual(['x'])
    const search = filterLibrary(lib, { search: 'maturity' })
    expect(search.map(y => y.year)).toEqual([2025])
    expect(search[0].plans).toEqual([])
    expect(search[0].documents.map(d => d.id)).toEqual(['loose'])
    expect(filterLibrary(lib, { search: 'تواصل' })[0].plans[0].id).toBe('p1')
  })

  it('lays out the monthly timeline', () => {
    const p: any = { years: [2026], schedule: [{ name: 'a', start: '2025-11', end: '2026-01', status: 'DONE' }, { name: 'b', start: '2026-03', end: '2026-03', status: 'PLANNED' }] }
    const months = timelineMonths(p)
    expect(months).toEqual(['2025-11', '2025-12', '2026-01', '2026-02', '2026-03'])
    expect(spanOf(p.schedule[0], months)).toEqual({ from: 1, to: 4 })
    expect(spanOf(p.schedule[1], months)).toEqual({ from: 5, to: 6 })
    expect(timelineMonths({ years: [], schedule: [] } as any)).toEqual([])
    expect(monthLabel('2026-03', false)).toBe('Mar')
  })

  it('builds the upload form without empty fields', () => {
    const form = uploadForm(new File(['x'], 'plan.pptx'), { title: 'T', version: '', relatedPlanIds: ['a', 'b'], achievementPct: 0, summary: undefined })
    expect(form.get('title')).toBe('T')
    expect(form.get('version')).toBeNull()
    expect(form.get('relatedPlanIds')).toBe('["a","b"]')
    expect(form.get('achievementPct')).toBe('0')
    expect((form.get('file') as File).name).toBe('plan.pptx')
  })

  it('sizes files and fills placeholders', () => {
    expect(fileSize(2048)).toBe('2 KB')
    expect(fileSize(17 * 1024 * 1024)).toBe('17.0 MB')
    expect(fill('{n} of {total}', { n: 2, total: 5 })).toBe('2 of 5')
  })
})

describe('plan library strings', () => {
  it('every string has English and Arabic text with the same placeholders', () => {
    for (const [k, v] of Object.entries(PLAN_LIBRARY_TRANSLATIONS)) {
      expect(k.startsWith('planlib.')).toBe(true)
      expect(v.EN.trim()).not.toBe('')
      expect(/[؀-ۿ]/.test(v.AR)).toBe(true)
      expect((v.AR.match(/\{\w+\}/g) || []).sort()).toEqual((v.EN.match(/\{\w+\}/g) || []).sort())
    }
  })

  it('every static planlib.* key used in the code exists', () => {
    const files = ['../PlanLibrary.tsx', '../PlanDocumentDialogs.tsx', '../../EaPlanningPage.tsx'].map(f => fs.readFileSync(path.join(__dirname, f), 'utf8'))
    const used = new Set(files.flatMap(src => [...src.matchAll(/t\('(planlib\.[\w.]+)'\)/g)].map(m => m[1])))
    expect([...used].filter(k => !PLAN_LIBRARY_TRANSLATIONS[k])).toEqual([])
  })

  it('every dynamic key family is complete', () => {
    for (const k of DOCUMENT_KINDS) expect(PLAN_LIBRARY_TRANSLATIONS[`planlib.kind.${k}`]).toBeDefined()
    for (const k of ACTIVITY_STATUSES) expect(PLAN_LIBRARY_TRANSLATIONS[`planlib.act.${k}`]).toBeDefined()
    for (const k of ['DRAFT', 'ACTIVE', 'COMPLETED', 'CANCELLED']) expect(PLAN_LIBRARY_TRANSLATIONS[`planlib.status.${k}`]).toBeDefined()
  })
})
