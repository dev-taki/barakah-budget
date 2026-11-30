import { render, screen } from '@testing-library/react'
import type { LedgerStatus } from '@/domain/status'
import StatusHeader from './StatusHeader'

const status: LedgerStatus = {
  income: 52000,
  plannedLeft: 11000,
  spent: 23000,
  availableNow: 4000,
  saved: 29000,
  savingGoal: 5000,
}

describe('StatusHeader', () => {
  it('shows the five figures in Bangla with taka values', () => {
    render(<StatusHeader status={status} />)
    expect(screen.getByText('মোট আয়')).toBeInTheDocument()
    expect(screen.getByText('পরিকল্পনার পর বাকি')).toBeInTheDocument()
    expect(screen.getByText('খরচ হয়েছে')).toBeInTheDocument()
    expect(screen.getByText('এখন খরচ করা যাবে')).toBeInTheDocument()
    expect(screen.getByText('জমেছে')).toBeInTheDocument()
    expect(screen.getByText('৳৫২,০০০')).toBeInTheDocument()
    expect(screen.getByText('৳২৩,০০০')).toBeInTheDocument()
    expect(screen.getByText('লক্ষ্য ৳৫,০০০')).toBeInTheDocument()
    expect(screen.queryByText(/পিছিয়ে/)).not.toBeInTheDocument()
  })

  it('says how far behind the saving goal the month is', () => {
    render(<StatusHeader status={{ ...status, saved: 3000 }} />)
    expect(screen.getByText('জমানোর লক্ষ্য থেকে ৳২,০০০ পিছিয়ে')).toBeInTheDocument()
  })
})
