import {
  BedDouble,
  Bus,
  Ellipsis,
  ShoppingBag,
  Smartphone,
  Ticket,
  Utensils,
  type LucideIcon,
} from 'lucide-react'

import { categorySlot } from '@/lib/trip/lookup'
import type { Trip } from '@/lib/trip/schema'
import { cn } from '@/lib/utils'

import { useTrip } from './trip-context'

/** Icons for the default categories; any other category gets the generic one. */
const ICONS: Record<string, LucideIcon> = {
  food: Utensils,
  transport: Bus,
  stay: BedDouble,
  activities: Ticket,
  shopping: ShoppingBag,
  data: Smartphone,
  misc: Ellipsis,
}

/** CSS colour for a category; follows the category's fixed slot, never its rank. */
export const categoryColor = (trip: Trip, id: string): string =>
  `var(--chart-${categorySlot(trip, id)})`

export function CategoryIcon({ category, className }: { category: string; className?: string }) {
  const trip = useTrip()
  const Icon = ICONS[category] ?? Ellipsis
  const color = categoryColor(trip, category)
  return (
    <span
      aria-hidden
      className={cn('grid size-9 shrink-0 place-items-center rounded-full', className)}
      style={{
        backgroundColor: `color-mix(in oklab, ${color} 16%, transparent)`,
        color,
      }}
    >
      <Icon className="size-[18px]" strokeWidth={2.2} />
    </span>
  )
}
