'use client'

import { Cell, Label, Pie, PieChart } from 'recharts'

import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '@/components/ui/chart'
import { formatHome } from '@/lib/money'
import type { CategoryTotal } from '@/lib/stats'
import { categoryLabel } from '@/lib/trip/lookup'

import { CategoryIcon, categoryColor } from './category-icon'
import { useTrip } from './trip-context'

/** Donut of spend by category with the total in the middle, then a ranked list. */
export function CategoryDonut({
  categories,
  totalHome,
}: {
  /** Non-empty categories, largest first. */
  categories: CategoryTotal[]
  totalHome: number
}) {
  const trip = useTrip()
  const config = Object.fromEntries(
    trip.categories.map((c) => [c.id, { label: c.label, color: categoryColor(trip, c.id) }]),
  ) satisfies ChartConfig
  const data = categories.map((c) => ({
    category: c.category,
    home: Math.round(c.home),
    fill: categoryColor(trip, c.category),
  }))

  return (
    <div className="space-y-4">
      <ChartContainer config={config} className="mx-auto aspect-square w-full max-w-[240px]">
        <PieChart>
          <ChartTooltip
            content={
              <ChartTooltipContent
                hideLabel
                nameKey="category"
                formatter={(value, name) => (
                  <span className="flex w-full justify-between gap-4">
                    <span className="text-muted-foreground">
                      {config[name as keyof typeof config]?.label ?? name}
                    </span>
                    <span className="font-medium tabular-nums">
                      {formatHome(trip, Number(value))}
                    </span>
                  </span>
                )}
              />
            }
          />
          <Pie
            data={data}
            dataKey="home"
            nameKey="category"
            innerRadius="68%"
            outerRadius="100%"
            paddingAngle={data.length > 1 ? 2 : 0}
            cornerRadius={4}
            stroke="none"
            startAngle={90}
            endAngle={-270}
            isAnimationActive={false}
          >
            {data.map((d) => (
              <Cell key={d.category} fill={d.fill} />
            ))}
            <Label
              content={({ viewBox }) => {
                if (!viewBox || !('cx' in viewBox) || !('cy' in viewBox)) return null
                const { cx, cy } = viewBox as { cx: number; cy: number }
                return (
                  <text x={cx} y={cy} textAnchor="middle" dominantBaseline="middle">
                    <tspan
                      x={cx}
                      y={cy - 10}
                      className="fill-foreground font-display text-2xl font-bold"
                    >
                      {formatHome(trip, totalHome)}
                    </tspan>
                    <tspan x={cx} y={cy + 16} className="fill-muted-foreground text-xs">
                      total spent
                    </tspan>
                  </text>
                )
              }}
            />
          </Pie>
        </PieChart>
      </ChartContainer>

      <ul className="divide-y divide-white/5">
        {categories.map((c) => {
          const share = totalHome > 0 ? Math.round((c.home / totalHome) * 100) : 0
          return (
            <li key={c.category} className="flex items-center gap-3 py-2.5">
              <CategoryIcon category={c.category} />
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-medium">
                  {categoryLabel(trip, c.category)}
                </span>
                <span className="block text-xs text-muted-foreground">
                  {c.count} {c.count === 1 ? 'spend' : 'spends'}
                </span>
              </span>
              <span className="text-right">
                <span className="block font-display text-[15px] font-semibold">
                  {formatHome(trip, c.home)}
                </span>
                <span className="block text-xs text-muted-foreground">{share}%</span>
              </span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
