import { useState } from 'react'
import { ChevronDown, CloudUpload, Pencil, Trash2 } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { timeIn } from '@/lib/dates'
import type { Expense, LocalExpense } from '@/lib/expense'
import { zoneAt } from '@/lib/itinerary'
import { expenseHome, formatHome, formatMoney, hasRate } from '@/lib/money'
import { categoryLabel, personName, walletShortLabel } from '@/lib/trip/lookup'
import { cn } from '@/lib/utils'

import { CategoryIcon } from './category-icon'
import { useTrip, useTripMeta } from './trip-context'

/**
 * One expense. Tapping it reveals Edit and Delete underneath; only one row is
 * open at a time (the parent owns which).
 */
export function ExpenseRow({
  expense,
  expanded,
  onToggle,
  onEdit,
  onDelete,
}: {
  expense: LocalExpense
  expanded: boolean
  onToggle: (expense: Expense) => void
  onEdit: (expense: Expense) => void
  onDelete: (expense: Expense) => Promise<unknown>
}) {
  const trip = useTrip()
  // An archived trip is look-only: no edit or delete.
  const readOnly = useTripMeta().status === 'archived'
  const [deleting, setDeleting] = useState(false)
  const when = timeIn(expense.spentAt, zoneAt(trip, expense.spentAt))
  const actionsId = `expense-actions-${expense.id}`

  const remove = async () => {
    setDeleting(true)
    try {
      await onDelete(expense)
    } finally {
      setDeleting(false)
    }
  }

  return (
    <li className={cn('rounded-xl transition-colors', expanded && 'bg-white/5')}>
      <button
        type="button"
        onClick={() => onToggle(expense)}
        aria-expanded={expanded}
        aria-controls={actionsId}
        className="flex w-full items-center gap-3 rounded-xl px-2 py-2.5 text-left transition-colors hover:bg-white/5 focus-visible:bg-white/5 focus-visible:outline-2 active:bg-white/10"
      >
        <CategoryIcon category={expense.category} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-medium">
            {expense.note || categoryLabel(trip, expense.category)}
          </span>
          <span className="block truncate text-xs text-muted-foreground">
            {expense.pending ? (
              <span className="text-chart-4">
                <CloudUpload className="mr-1 inline size-3 align-[-1px]" aria-hidden />
                Not synced ·{' '}
              </span>
            ) : null}
            {when}, {walletShortLabel(trip, expense.paidFrom)}, by{' '}
            {personName(trip, expense.loggedBy)}
          </span>
        </span>
        <span className="text-right">
          <span className="block font-display text-[15px] font-semibold">
            {formatMoney(expense.amount, expense.currency)}
          </span>
          <span className="block text-xs text-muted-foreground">
            {hasRate(trip, expense.currency)
              ? formatHome(trip, expenseHome(trip, expense))
              : 'no rate'}
          </span>
        </span>
        <ChevronDown
          aria-hidden
          className={cn(
            'size-4 shrink-0 text-muted-foreground transition-transform',
            expanded && 'rotate-180',
          )}
        />
      </button>

      {expanded && !readOnly ? (
        <div id={actionsId} className="grid grid-cols-2 gap-2 px-2 pt-1 pb-2.5">
          <Button
            type="button"
            variant="outline"
            className="h-11 rounded-xl"
            onClick={() => onEdit(expense)}
          >
            <Pencil /> Edit
          </Button>
          <Button
            type="button"
            variant="destructive"
            className="h-11 rounded-xl"
            disabled={deleting}
            onClick={remove}
          >
            <Trash2 /> {deleting ? 'Deleting…' : 'Delete'}
          </Button>
        </div>
      ) : null}
    </li>
  )
}
