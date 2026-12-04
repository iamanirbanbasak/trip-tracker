'use client'

import {
  ArrowRightLeft,
  Banknote,
  BedDouble,
  Camera,
  ChevronRight,
  Coffee,
  Cross,
  Download,
  ExternalLink,
  Fish,
  Hand,
  Hospital,
  Landmark,
  LocateFixed,
  MapPinOff,
  Phone,
  RefreshCw,
  ShieldAlert,
  Soup,
  Sparkles,
  Store,
  Toilet,
  Utensils,
  type LucideIcon,
} from 'lucide-react'

import { Button } from '@/components/ui/button'
import { useLocation, type LocationState } from '@/hooks/use-location'
import {
  mapsSearchUrl,
  walkingDirectionsUrl,
  type LatLng,
  type NearbySearch,
  type SearchIcon,
} from '@/lib/nearby'
import { nearbyPackFor } from '@/lib/nearby/packs'
import { countryOn } from '@/lib/itinerary'
import { stayForNight } from '@/lib/stays'
import { cn } from '@/lib/utils'

import { useTrip } from './trip-context'

const ICONS: Record<SearchIcon, LucideIcon> = {
  store: Store,
  utensils: Utensils,
  soup: Soup,
  fish: Fish,
  coffee: Coffee,
  banknote: Banknote,
  exchange: ArrowRightLeft,
  pharmacy: Cross,
  toilet: Toilet,
  hospital: Hospital,
  police: ShieldAlert,
  massage: Hand,
  camera: Camera,
}

function Section({
  title,
  icon: Icon,
  children,
}: {
  title: string
  icon: LucideIcon
  children: React.ReactNode
}) {
  return (
    <section aria-label={title} className="space-y-2">
      <h2 className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
        <Icon className="size-3.5" aria-hidden />
        {title}
      </h2>
      {children}
    </section>
  )
}

/** One search as a full-width row: icon, label, tip, and a hint that it leaves the app. */
function SearchRow({ search, here }: { search: NearbySearch; here: LatLng | null }) {
  const Icon = ICONS[search.icon]
  return (
    <a
      href={mapsSearchUrl(search.query, here)}
      target="_blank"
      rel="noopener noreferrer"
      className="flex min-h-14 items-center gap-3 rounded-xl px-3 py-2.5 transition-colors hover:bg-white/5 focus-visible:bg-white/5 focus-visible:outline-2 active:bg-white/10"
    >
      <Icon className="size-5 shrink-0 self-start text-sea" aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-medium">{search.label}</span>
        {search.tip ? (
          <span className="mt-0.5 block text-xs leading-snug text-ink-soft">{search.tip}</span>
        ) : null}
      </span>
      <ExternalLink className="size-4 shrink-0 text-muted-foreground" aria-hidden />
    </a>
  )
}

/** A compact search as a tile, for the food grid. */
function SearchTile({ search, here }: { search: NearbySearch; here: LatLng | null }) {
  const Icon = ICONS[search.icon]
  return (
    <a
      href={mapsSearchUrl(search.query, here)}
      target="_blank"
      rel="noopener noreferrer"
      className="surface flex min-h-14 items-center gap-2.5 rounded-xl px-3 py-2.5 text-[15px] font-medium transition-colors focus-visible:outline-2 active:bg-white/10"
    >
      <Icon className="size-5 shrink-0 text-sea" aria-hidden />
      {search.label}
    </a>
  )
}

const statusText = (location: LocationState): string => {
  switch (location.status) {
    case 'locating':
      return 'Finding where you are…'
    case 'found':
      return `Searches centre on you (±${Math.round(location.accuracy)} m). They open Google Maps.`
    case 'denied':
    case 'unavailable':
      return 'Searches open Google Maps, which uses its own location.'
  }
}

/**
 * Shortcuts to Google Maps around where you are: the nearest 7-Eleven,
 * food, the essentials with a local tip each, and emergency numbers.
 * Searching needs signal; the tips and phone numbers don't.
 */
export function NearbyView({ today }: { today: string | null }) {
  const location = useLocation()
  const here = location.status === 'found' ? location.position : null
  const trip = useTrip()
  const pack = nearbyPackFor(today ? countryOn(trip, today) : trip.countryCodes[0])
  const highlight = pack.highlight
  const tonight = today ? stayForNight(trip, today) : undefined
  const places = [...new Set(trip.days.map((d) => d.place))].join('; ')
  const locating = location.status === 'locating'

  return (
    <div className="space-y-5 pt-2">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-lg font-bold">Around you</h2>
          <p className="text-xs text-muted-foreground" aria-live="polite">
            {statusText(location)}
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          className="surface h-11 shrink-0 rounded-xl"
          onClick={location.refresh}
          disabled={locating}
          aria-label="Find my location again"
        >
          {locating ? <LocateFixed className="animate-pulse" /> : <RefreshCw />}
          Locate
        </Button>
      </div>

      {location.status === 'denied' ? (
        <p role="status" className="flex gap-2 rounded-xl bg-white/5 p-3 text-sm text-ink-soft">
          <MapPinOff className="mt-0.5 size-4 shrink-0 text-chart-4" aria-hidden />
          <span>
            Location is off for this app. On iPhone: Settings → Privacy &amp; Security → Location
            Services → Safari Websites → While Using the App.
          </span>
        </p>
      ) : null}

      {highlight ? (
        <a
          href={mapsSearchUrl(highlight.query, here)}
          target="_blank"
          rel="noopener noreferrer"
          className={cn(
            'flex min-h-20 items-center gap-4 rounded-2xl border border-sea/30 bg-sea-soft px-4 py-3',
            'focus-visible:outline-2 active:bg-sea/20',
          )}
        >
          <Store className="size-8 shrink-0 text-sea" aria-hidden />
          <span className="min-w-0 flex-1">
            <span className="block font-display text-lg font-bold">{highlight.label}</span>
            <span className="block text-xs leading-snug text-ink-soft">{highlight.tip}</span>
          </span>
          <ChevronRight className="size-5 shrink-0 text-sea" aria-hidden />
        </a>
      ) : null}

      {tonight ? (
        <a
          href={walkingDirectionsUrl(tonight.address)}
          target="_blank"
          rel="noopener noreferrer"
          className="surface flex min-h-14 items-center gap-3 rounded-2xl px-4 py-3 focus-visible:outline-2 active:bg-white/10"
        >
          <BedDouble className="size-5 shrink-0 text-sea" aria-hidden />
          <span className="min-w-0 flex-1">
            <span className="block text-xs text-muted-foreground">
              Walk back to tonight&apos;s bed
            </span>
            <span className="block truncate font-medium">{tonight.name}</span>
          </span>
          <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        </a>
      ) : null}

      <Section title="Eat" icon={Utensils}>
        <div className="grid grid-cols-2 gap-2">
          {pack.food.map((s) => (
            <SearchTile key={s.id} search={s} here={here} />
          ))}
        </div>
      </Section>

      <Section title="Essentials" icon={Landmark}>
        <div className="surface divide-y divide-white/5 rounded-2xl p-1">
          {pack.essentials.map((s) => (
            <SearchRow key={s.id} search={s} here={here} />
          ))}
        </div>
      </Section>

      <Section title="Unwind" icon={Sparkles}>
        <div className="surface divide-y divide-white/5 rounded-2xl p-1">
          {pack.extras.map((s) => (
            <SearchRow key={s.id} search={s} here={here} />
          ))}
        </div>
      </Section>

      <Section title="Emergency" icon={Phone}>
        {pack.emergencyNote ? (
          <p className="rounded-xl bg-white/5 p-3 text-sm text-ink-soft">{pack.emergencyNote}</p>
        ) : null}
        <div className="grid grid-cols-3 gap-2">
          {pack.emergencyNumbers.map(({ label, number }) => (
            <Button
              key={number}
              asChild
              variant="outline"
              className="surface h-auto flex-col rounded-xl py-2.5"
            >
              <a href={`tel:${number}`}>
                <span className="font-display text-lg font-bold">{number}</span>
                <span className="text-xs font-normal text-muted-foreground">{label}</span>
              </a>
            </Button>
          ))}
        </div>
      </Section>

      <p className="flex gap-2 rounded-xl bg-white/5 p-3 text-xs leading-snug text-ink-soft">
        <Download className="mt-px size-4 shrink-0 text-sea" aria-hidden />
        <span>
          Before you go, open the Google Maps app and download offline areas for {places} (your
          profile picture → Offline maps). Then most of these searches and directions keep working
          without signal.
        </span>
      </p>
    </div>
  )
}
