import { useOutletContext } from 'react-router-dom'

export type LedgerContext = {
  kind: 'household' | 'personal'
  ledgerId: string
  month: string
  /** False for a household viewer: they may read the ledger but not change it. */
  canWrite: boolean
}

export const useLedgerContext = () => useOutletContext<LedgerContext>()
