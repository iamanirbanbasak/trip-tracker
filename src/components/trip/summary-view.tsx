'use client'

import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts'

import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '@/components/ui/chart'
import { formatDayLabel } from '@/lib/dates'
import type { Expense } from '@/lib/expense'
import { formatHome, formatMoney, mainCurrency } from '@/lib/money'
import { byCategory, byDay, byPerson, cashSpent, totals, walletBalances } from '@/lib/stats'
import { personName } from '@/lib/trip/lookup'
import { cn } from '@/lib/utils'

import { CategoryDonut } from './category-donut'
import { categoryColor } from './category-icon'
import { useTrip } from './trip-context'

function Panel({
  title,
  description,
  children,
  className,
}: {
  title: string
  description?: string
  children: React.ReactNode
  className?: string
}) {
  const id = `panel-${title.replace(/\W+/g, '-').toLowerCase()}`
  return (
    <section aria-labelledby={id} className={cn('surface rounded-2xl p-4', className)}>
      <h3 id={id} className="font-display text-lg font-bold">
        {title}
      </h3>
      {description ? <p className="mt-0.5 text-sm text-muted-foreground">{description}</p> : null}
      <div className="mt-3">{children}</div>
    </section>
  )
}

/** Share of a pocket used at which its bar turns red. */
const NEARLY_EMPTY = 0.9

function Meter({ value, max, tone }: { value: number; max: number; tone: 'primary' | 'danger' }) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0
  return (
    <div className="h-2 overflow-hidden rounded-full bg-white/10" aria-hidden>
      <div
        className={cn(
          'h-full rounded-full transition-[width]',
          tone === 'danger' ? 'bg-destructive' : 'bg-primary',
        )}
        style={{ width: `${pct}%` }}
      />
    </div>
  )
}

export function SummaryView({ expenses }: { expenses: Expense[] }) {
  const trip = useTrip()
  const categoryConfig = Object.fromEntries(
    trip.categories.map((c) => [c.id, { label: c.label, color: categoryColor(trip, c.id) }]),
  ) satisfies ChartConfig
  const main = mainCurrency(trip)
  const all = totals(trip, expenses)
  const categories = byCategory(trip, expenses)
    .filter((c) => c.home > 0)
    .sort((a, b) => b.home - a.home)
  const days = byDay(trip, expenses).map((d) => ({
    ...d,
    label: String(Number(d.date.slice(8))),
    ...Object.fromEntries(trip.categories.map((c) => [c.id, Math.round(d[c.id])])),
  }))
  const usedCategories = trip.categories.filter((c) => categories.some((x) => x.category === c.id))
  const wallets = walletBalances(trip, expenses)
  const people = byPerson(trip, expenses)
  const hasCash = trip.wallets.some((w) => w.opening !== null)
  const budget = hasCash && trip.budget ? trip.budget : null
  const cashInBudget = budget ? cashSpent(trip, expenses, budget.currency) : 0
  const hasSharedWallets = trip.wallets.some((w) => w.owner === null)

  return (
    <div className="space-y-4">
      <section aria-label="Total spent" className="px-1 pt-1">
        <p className="text-sm text-muted-foreground">Spent so far</p>
        <p className="font-display text-5xl leading-none font-extrabold tracking-tight">
          {formatHome(trip, all.home)}
        </p>
        <p className="mt-2 text-sm text-ink-soft">
          {main !== trip.homeCurrency ? `≈ ${formatMoney(Math.round(all.main), main)} ` : ''}
          across {all.count} {all.count === 1 ? 'expense' : 'expenses'}.
          {budget ? (
            <>
              {' '}
              Cash out of pocket: {formatMoney(Math.round(cashInBudget), budget.currency)} of the{' '}
              {formatMoney(budget.low, budget.currency)}–{formatMoney(budget.high, budget.currency)}{' '}
              the plan expected.
            </>
          ) : null}
        </p>
        {budget ? (
          <div className="mt-3">
            <Meter value={cashInBudget} max={budget.high} tone="primary" />
          </div>
        ) : null}
      </section>

      <Panel title="Cash left" description="What's still in each pocket">
        <ul className="space-y-4">
          {wallets.map(({ wallet, spent, remaining, spentHome }) => (
            <li key={wallet.id} className="space-y-1.5">
              <div className="flex items-baseline justify-between gap-3">
                <span className="font-medium">{wallet.label}</span>
                {remaining === null ? (
                  <span className="font-display font-semibold">
                    {formatHome(trip, spentHome)} spent
                  </span>
                ) : (
                  <span
                    className={cn(
                      'font-display font-semibold',
                      remaining < 0 ? 'text-destructive' : 'text-sea',
                    )}
                  >
                    {formatMoney(remaining, wallet.currency, { decimals: 'auto' })} left
                  </span>
                )}
              </div>
              {wallet.opening !== null && remaining !== null ? (
                <>
                  <Meter
                    value={spent}
                    max={wallet.opening}
                    tone={spent / wallet.opening >= NEARLY_EMPTY ? 'danger' : 'primary'}
                  />
                  <p className="flex justify-between gap-3 text-xs text-muted-foreground">
                    <span>
                      {formatMoney(spent, wallet.currency)} spent (
                      {Math.round((spent / wallet.opening) * 100)}%)
                    </span>
                    <span>of {formatMoney(wallet.opening, wallet.currency)}</span>
                  </p>
                </>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Shown at your trip rates; the bill uses the card network&apos;s rate, so it may
                  differ slightly
                </p>
              )}
            </li>
          ))}
        </ul>
      </Panel>

      <Panel title="Where it went" description={`By category, in ${trip.homeCurrency}`}>
        {categories.length === 0 ? (
          <EmptyChart />
        ) : (
          <CategoryDonut categories={categories} totalHome={all.home} />
        )}
      </Panel>

      <Panel title="Day by day" description={`${trip.homeCurrency} spent each day of the trip`}>
        {usedCategories.length === 0 ? (
          <EmptyChart />
        ) : (
          <>
            <ChartContainer config={categoryConfig} className="aspect-[4/3] w-full">
              <BarChart accessibilityLayer data={days} margin={{ left: -12, right: 4, top: 8 }}>
                <CartesianGrid
                  vertical={false}
                  strokeDasharray="3 3"
                  stroke="rgb(255 255 255 / 0.08)"
                />
                <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={6} />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  width={48}
                  tickFormatter={(v: number) =>
                    v >= 1000 ? `${Math.round(v / 100) / 10}k` : String(v)
                  }
                />
                <ChartTooltip
                  cursor={{ fill: 'rgb(255 255 255 / 0.06)' }}
                  content={
                    <ChartTooltipContent
                      labelFormatter={(_, payload) => {
                        const row = payload?.[0]?.payload as { date?: string; total?: number }
                        return row?.date
                          ? `${formatDayLabel(row.date)}: ${formatHome(trip, row.total ?? 0)}`
                          : ''
                      }}
                    />
                  }
                />
                <ChartLegend itemSorter={null} content={<ChartLegendContent />} />
                {usedCategories.map((c, i) => (
                  <Bar
                    key={c.id}
                    dataKey={c.id}
                    stackId="day"
                    fill={categoryColor(trip, c.id)}
                    stroke="#000"
                    strokeWidth={1}
                    radius={i === usedCategories.length - 1 ? [4, 4, 0, 0] : 0}
                  />
                ))}
              </BarChart>
            </ChartContainer>
            <table className="sr-only">
              <caption>{trip.homeCurrency} spent per day</caption>
              <thead>
                <tr>
                  <th>Day</th>
                  <th>Total</th>
                </tr>
              </thead>
              <tbody>
                {days.map((d) => (
                  <tr key={d.date}>
                    <td>{formatDayLabel(d.date)}</td>
                    <td>{formatHome(trip, d.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </Panel>

      {people.length > 1 ? (
        <Panel title="Who paid" description="Spent from each person's own wallet">
          <SplitBar
            parts={people.map((p) => ({
              key: p.person,
              label: personName(trip, p.person),
              value: p.paidHome,
            }))}
          />
          <p className="mt-3 text-sm text-muted-foreground">
            Logged: {people.map((p) => `${personName(trip, p.person)} ${p.loggedCount}`).join(', ')}
            .{hasSharedWallets ? ' Spends from shared wallets are not counted here.' : ''}
          </p>
        </Panel>
      ) : null}
    </div>
  )
}

function SplitBar({ parts }: { parts: { key: string; label: string; value: number }[] }) {
  const trip = useTrip()
  const total = parts.reduce((s, p) => s + p.value, 0)
  const tones = parts.map((_, i) => `var(--chart-${(i % 8) + 1})`)
  return (
    <div className="space-y-2">
      <div className="flex h-3 gap-0.5 overflow-hidden rounded-full bg-white/10" aria-hidden>
        {total > 0
          ? parts.map((p, i) => (
              <div
                key={p.key}
                style={{ width: `${(p.value / total) * 100}%`, backgroundColor: tones[i] }}
              />
            ))
          : null}
      </div>
      <ul className="flex justify-between text-sm">
        {parts.map((p, i) => (
          <li key={p.key} className="flex items-center gap-2">
            <span
              aria-hidden
              className="size-2.5 rounded-full"
              style={{ backgroundColor: tones[i] }}
            />
            {p.label}
            <span className="font-display font-semibold">{formatHome(trip, p.value)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function EmptyChart() {
  return (
    <p className="rounded-xl border border-dashed border-white/15 p-6 text-center text-sm text-muted-foreground">
      Charts fill in once you log a few expenses.
    </p>
  )
}
