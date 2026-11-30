import { safeNext } from './api'

describe('safeNext', () => {
  it.each([
    ['/ledger/household', '/ledger/household'],
    ['/invite/abc?x=1', '/invite/abc?x=1'],
    ['//evil.example', '/'],
    ['/\\evil.example', '/'],
    ['https://evil.example', '/'],
    ['evil', '/'],
    [null, '/'],
    [undefined, '/'],
    ['', '/'],
  ])('%s -> %s', (input, expected) => {
    expect(safeNext(input)).toBe(expected)
  })
})
