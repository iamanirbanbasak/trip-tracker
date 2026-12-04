'use client'

import type { Trip } from '@/lib/trip/schema'

import type { UpdateTrip } from './edit-helpers'
import { EditorSection, NumberField, SelectField, TextField, ZoneField } from './field'

export function BasicsSection({ draft, update }: { draft: Trip; update: UpdateTrip }) {
  const currencyOptions = draft.currencies.map((c) => ({ value: c.code, label: c.code }))
  const budget = draft.budget
  return (
    <EditorSection title="Basics">
      <TextField
        label="Trip name"
        value={draft.name}
        onChange={(name) => update((t) => ({ ...t, name }))}
      />
      <ZoneField
        label="Home time zone"
        value={draft.homeTimeZone}
        onChange={(homeTimeZone) => update((t) => ({ ...t, homeTimeZone }))}
      />
      <SelectField
        label="Home currency"
        value={draft.homeCurrency}
        options={currencyOptions}
        onChange={(homeCurrency) =>
          update((t) => {
            // Rates are "home units per 1": re-express them all in the new home currency.
            const base = t.currencies.find((c) => c.code === homeCurrency)?.rateToHome
            const scale = base && Number.isFinite(base) && base > 0 ? base : 1
            return {
              ...t,
              homeCurrency,
              currencies: t.currencies.map((c) =>
                c.code === homeCurrency
                  ? { ...c, rateToHome: 1 }
                  : { ...c, rateToHome: c.rateToHome / scale },
              ),
            }
          })
        }
      />
      <TextField
        label="Countries (2-letter codes, comma separated)"
        value={draft.countryCodes.join(', ')}
        placeholder="TH, VN"
        onChange={(raw) =>
          update((t) => ({
            ...t,
            countryCodes: raw
              .split(',')
              .map((c) => c.trim().toUpperCase())
              .filter((c) => c.length > 0),
          }))
        }
      />
      <div className="grid grid-cols-2 gap-3">
        <NumberField
          label="Cash budget, low"
          value={budget?.low ?? null}
          onChange={(low) =>
            update((t) =>
              low === null
                ? { ...t, budget: undefined }
                : {
                    ...t,
                    budget: {
                      low,
                      high: t.budget?.high ?? low,
                      currency: t.budget?.currency ?? t.currencies[0].code,
                    },
                  },
            )
          }
        />
        <NumberField
          label="Cash budget, high"
          value={budget?.high ?? null}
          onChange={(high) =>
            update((t) => (t.budget && high !== null ? { ...t, budget: { ...t.budget, high } } : t))
          }
        />
      </div>
      {budget ? (
        <SelectField
          label="Budget currency"
          value={budget.currency}
          options={currencyOptions}
          onChange={(currency) =>
            update((t) => (t.budget ? { ...t, budget: { ...t.budget, currency } } : t))
          }
        />
      ) : null}
    </EditorSection>
  )
}
