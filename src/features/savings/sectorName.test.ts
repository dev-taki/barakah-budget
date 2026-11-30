import migration from '../../../supabase/migrations/0004_savings.sql?raw'
import { SEEDED_SECTOR_NAMES } from './sectorName'

describe('SEEDED_SECTOR_NAMES', () => {
  it('matches the names seed_savings_sectors writes, so default sectors are recognised', () => {
    const seed = migration.slice(migration.indexOf('create function seed_savings_sectors'))
    for (const kind of ['emergency', 'sadaqah', 'investment', 'goal', 'unallocated'] as const) {
      expect(seed).toContain(`'${SEEDED_SECTOR_NAMES[kind]}', '${kind}'`)
    }
  })
})
