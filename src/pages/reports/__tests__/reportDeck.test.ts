import { reportOutline, chartSlide, monthItems, deckFileName, DECK } from '../reportDeck'

describe('report deck outline', () => {
  it('builds figures, charts and a table in the reader\'s language', () => {
    const o = reportOutline({
      title: 'تقرير الطلبات', isAR: true, subtitle: 'مصفى حسب: 2026', figuresTitle: 'الأرقام',
      figures: [{ label: 'الإجمالي', value: 12 }, { label: 'في الوقت', value: '80%', note: 'من 10' }, { label: 'فارغ', value: null }],
      charts: [{ title: 'حسب الخدمة', valueTitle: 'الطلبات', items: [{ label: 'S01', value: 5 }, { label: 'S02', value: 7 }] }],
      table: { title: 'أحدث الطلبات', columns: ['الرقم', 'العنوان'], rows: [['EAS-1', 'أ'], ['EAS-2', null]] },
    })
    expect(o.language).toBe('AR')
    expect(o.subtitle).toBe('مصفى حسب: 2026')
    expect(o.slides.map((s: any) => s.kind)).toEqual(['FIELDS', 'CHART', 'TABLE'])
    expect(o.slides[0].fields).toEqual([{ label: 'الإجمالي', value: '12' }, { label: 'في الوقت', value: '80% (من 10)' }])
    expect(o.slides[2].table.rows[1]).toEqual(['EAS-2', ''])
  })

  it('leaves out charts with fewer than two values or only zeros, and caps at twelve', () => {
    expect(chartSlide({ title: 'x', valueTitle: 'v', items: [{ label: 'a', value: 1 }] })).toBeNull()
    expect(chartSlide({ title: 'x', valueTitle: 'v', items: [{ label: 'a', value: 0 }, { label: 'b', value: 0 }] })).toBeNull()
    const many = chartSlide({ title: 'x', valueTitle: 'v', items: Array.from({ length: 20 }, (_, i) => ({ label: `m${i}`, value: i })), percent: true })!
    expect(many.chart.values).toHaveLength(DECK.chartMax)
    expect(many.chart.percent).toBe(true)
  })

  it('bounds the table to the backend limits', () => {
    const o = reportOutline({ title: 'T', isAR: false, figuresTitle: 'F', figures: [], charts: [], table: { title: 'L', columns: Array.from({ length: 9 }, (_, i) => `c${i}`), rows: Array.from({ length: 30 }, () => Array.from({ length: 9 }, () => 'x'.repeat(300))) } })
    const table = o.slides[0].table
    expect(table.columns).toHaveLength(DECK.columns)
    expect(table.rows).toHaveLength(DECK.rows)
    expect(table.rows[0][0].length).toBe(DECK.cell)
  })

  it('takes the latest months with their totals', () => {
    const items = monthItems([{ month: '2026-01', parts: {}, total: 2 }, { month: '2026-02', parts: {}, total: 0.333 }], false)
    expect(items).toEqual([{ label: expect.stringContaining('26'), value: 2 }, { label: expect.stringContaining('26'), value: 0.33 }])
  })

  it('makes a safe file name', () => {
    expect(deckFileName('Savings / avoidance', '2026')).toBe('Savings avoidance 2026')
  })
})
