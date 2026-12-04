'use client'

import { useState } from 'react'

import { formatDayLabel } from '@/lib/dates'
import type { Expense, LocalExpense } from '@/lib/expense'
import { tripDates } from '@/lib/itinerary'
import { formatHome } from '@/lib/money'
import { expenseDay, sortNewestFirst, totals } from '@/lib/stats'

import { ExpenseRow } from './expense-row'
import { useTrip } from './trip-context'

/** Every expense, newest first, grouped under its trip day. */
export function AllExpensesView({
  expenses,
  onEdit,
  onDelete,
}: {
  expenses: LocalExpense[]
  onEdit: (expense: Expense) => void
  onDelete: (expense: Expense) => Promise<unknown>
}) {
  const trip = useTrip()
  const [openId, setOpenId] = useState<string | null>(null)
  const sorted = sortNewestFirst(expenses)
  const allTotals = totals(trip, sorted)
  const days = tripDates(trip)
    .reverse()
    .map((date) => ({ date, items: sorted.filter((e) => expenseDay(trip, e) === date) }))
    .filter((d) => d.items.length > 0)

  return (
    <div className="space-y-4">
      <div className="space-y-0.5 px-1">
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {allTotals.count} {allTotals.count === 1 ? 'expense' : 'expenses'}, total{' '}
          <span className="font-display font-semibold text-foreground">
            {formatHome(trip, allTotals.home)}
          </span>
        </p>
        {allTotals.count > 0 ? (
          <p className="text-xs text-muted-foreground">Tap an expense to edit or delete it.</p>
        ) : null}
      </div>

      {days.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-white/15 p-6 text-center text-sm text-muted-foreground">
          No expenses yet. Tap Add expense to log the first one.
        </p>
      ) : (
        days.map((d) => (
          <section key={d.date} className="surface rounded-2xl px-2 pt-3 pb-1">
            <h3 className="flex justify-between px-2 text-sm font-semibold">
              <span>{formatDayLabel(d.date)}</span>
              <span className="font-display">{formatHome(trip, totals(trip, d.items).home)}</span>
            </h3>
            <ul className="space-y-0.5 pb-1">
              {d.items.map((e) => (
                <ExpenseRow
                  key={e.id}
                  expense={e}
                  expanded={openId === e.id}
                  onToggle={(x) => setOpenId((id) => (id === x.id ? null : x.id))}
                  onEdit={(x) => {
                    setOpenId(null)
                    onEdit(x)
                  }}
                  onDelete={onDelete}
                />
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  )
}
