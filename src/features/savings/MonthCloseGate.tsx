import { useState } from 'react'
import { nextMonthToClose } from '@/domain/savings'
import { useLedgerStatus } from '@/features/ledger/api'
import { useCloseMonth, useClosedMonths, useMonthRows, useSectors } from './api'
import MonthCloseDialog from './MonthCloseDialog'

/**
 * Opens the month-close dialog the first time a writer visits after a month has ended without a
 * close row. Never for a viewer, and never for the current or a future month.
 */
export default function MonthCloseGate({
  ledgerId,
  currentMonth,
  canWrite,
}: {
  ledgerId: string
  currentMonth: string
  canWrite: boolean
}) {
  const enabled = canWrite && !!ledgerId && !!currentMonth
  const months = useMonthRows(enabled ? ledgerId : '')
  const closed = useClosedMonths(enabled ? ledgerId : '')
  const sectors = useSectors(enabled ? ledgerId : '')
  const close = useCloseMonth(ledgerId)
  const [later, setLater] = useState<Set<string>>(new Set())

  const due =
    enabled && months.data && closed.data
      ? nextMonthToClose(months.data, currentMonth, new Set([...closed.data, ...later]))
      : null
  // The saved amount of the due month; the hook is idle (empty ledger id) until a month is due.
  const status = useLedgerStatus(due ? ledgerId : '', due ?? '')

  if (!due || !sectors.data || sectors.data.length === 0 || status.isLoading || status.isError) return null
  return (
    <MonthCloseDialog
      key={due}
      month={due}
      saved={status.status.saved}
      sectors={sectors.data}
      onSubmit={(entries) => close.mutateAsync({ month: due, entries })}
      onLater={() => setLater(new Set([...later, due]))}
    />
  )
}
