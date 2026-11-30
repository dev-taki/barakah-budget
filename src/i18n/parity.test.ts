import bn from './bn.json'
import en from './en.json'

function keys(o: object, prefix = ''): string[] {
  return Object.entries(o).flatMap(([k, v]) =>
    typeof v === 'object' && v !== null ? keys(v, `${prefix}${k}.`) : [`${prefix}${k}`],
  )
}

describe('i18n', () => {
  it('has the same keys in Bangla and English', () => {
    expect(keys(bn).sort()).toEqual(keys(en).sort())
  })
})
