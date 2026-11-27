import type { Field, Page } from './model'
export function fieldValue(page: Page, field: Field, pages: Page[]): string {
  const values = page.meta.values || {}
  if (field.type === 'id') return page.id
  if (field.type === 'created' || field.type === 'updated')
    return page[field.type].slice(0, 10)
  if (field.type === 'formula') {
    if (!values[field.left!] || !values[field.right!]) return ''
    const a = Number(values[field.left!]),
      b = Number(values[field.right!])
    const result =
      field.operator === '+'
        ? a + b
        : field.operator === '-'
          ? a - b
          : field.operator === '*'
            ? a * b
            : a / b
    return Number.isFinite(result) ? String(result) : 'Indefinido'
  }
  if (field.type === 'rollup') {
    const related = pages.filter(
      (p) =>
        p.parent === field.source &&
        p.meta.values?.[field.relation!] === page.id,
    )
    if (field.operator === 'count') return String(related.length)
    return String(
      related.reduce(
        (n, p) => n + Number(p.meta.values?.[field.amount!] || 0),
        0,
      ),
    )
  }
  return values[field.id] || ''
}
