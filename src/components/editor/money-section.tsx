'use client'

import { slugId } from '@/lib/trip/defaults'
import type { Trip } from '@/lib/trip/schema'

import { removeAt, replaceAt, type LockedIds, type UpdateTrip } from './edit-helpers'
import { EditorRow, EditorSection, NumberField, SelectField, TextField } from './field'

export function MoneySection({
  draft,
  update,
  locked,
}: {
  draft: Trip
  update: UpdateTrip
  locked: LockedIds
}) {
  const codes = draft.currencies.map((c) => ({ value: c.code, label: c.code }))
  const owners = [
    { value: '', label: 'Shared' },
    ...draft.people.map((p) => ({ value: p.id, label: p.name })),
  ]

  return (
    <>
      <EditorSection
        title="Currencies"
        description={`Rates are in ${draft.homeCurrency} per 1 unit: the rate you bought at.`}
        addLabel="Add a currency"
        onAdd={() =>
          update((t) => ({
            ...t,
            currencies: [...t.currencies, { code: 'USD', rateToHome: 1, entry: true }],
          }))
        }
      >
        {draft.currencies.map((currency, i) => {
          const isHome = currency.code === draft.homeCurrency
          return (
            <EditorRow
              key={`currency-${i}`}
              heading={isHome ? `${currency.code} (home)` : currency.code || `Currency ${i + 1}`}
              locked={locked.currencies.includes(currency.code)}
              onRemove={
                isHome
                  ? undefined
                  : () => update((t) => ({ ...t, currencies: removeAt(t.currencies, i) }))
              }
            >
              <div className="grid grid-cols-2 gap-3">
                <TextField
                  label="Code"
                  value={currency.code}
                  onChange={(raw) =>
                    update((t) => ({
                      ...t,
                      currencies: replaceAt(t.currencies, i, {
                        ...currency,
                        code: raw.toUpperCase().slice(0, 3),
                      }),
                    }))
                  }
                />
                <NumberField
                  label={`${draft.homeCurrency} per 1`}
                  value={isHome ? 1 : currency.rateToHome}
                  onChange={(rate) =>
                    update((t) => ({
                      ...t,
                      currencies: replaceAt(t.currencies, i, {
                        ...currency,
                        rateToHome: isHome ? 1 : (rate ?? Number.NaN),
                      }),
                    }))
                  }
                />
              </div>
              <label className="flex min-h-11 items-center gap-3 text-sm">
                <input
                  type="checkbox"
                  checked={currency.entry}
                  onChange={(e) =>
                    update((t) => ({
                      ...t,
                      currencies: replaceAt(t.currencies, i, {
                        ...currency,
                        entry: e.target.checked,
                      }),
                    }))
                  }
                  className="size-5"
                />
                Spends are logged in it
              </label>
            </EditorRow>
          )
        })}
      </EditorSection>

      <EditorSection
        title="Wallets"
        description="Cash pots and cards you pay from. Leave the opening amount empty for a card."
        addLabel="Add a wallet"
        onAdd={() =>
          update((t) => {
            const id = slugId(
              `Wallet ${t.wallets.length + 1}`,
              t.wallets.map((w) => w.id),
            )
            const currency = t.currencies.find((c) => c.entry)?.code ?? t.homeCurrency
            return {
              ...t,
              wallets: [
                ...t.wallets,
                {
                  id,
                  label: 'New wallet',
                  shortLabel: 'Wallet',
                  currency,
                  opening: null,
                  owner: null,
                },
              ],
            }
          })
        }
      >
        {draft.wallets.map((wallet, i) => {
          const set = (changes: Partial<typeof wallet>) =>
            update((t) => ({ ...t, wallets: replaceAt(t.wallets, i, { ...wallet, ...changes }) }))
          return (
            <EditorRow
              key={wallet.id}
              heading={wallet.label || `Wallet ${i + 1}`}
              locked={locked.wallets.includes(wallet.id)}
              onRemove={() => update((t) => ({ ...t, wallets: removeAt(t.wallets, i) }))}
            >
              <div className="grid grid-cols-2 gap-3">
                <TextField label="Name" value={wallet.label} onChange={(label) => set({ label })} />
                <TextField
                  label="Short name"
                  value={wallet.shortLabel}
                  onChange={(shortLabel) => set({ shortLabel })}
                />
                <SelectField
                  label="Held in"
                  value={wallet.currency}
                  options={codes}
                  onChange={(currency) => set({ currency })}
                />
                <SelectField
                  label="Spends start in"
                  value={wallet.entryCurrency ?? wallet.currency}
                  options={codes}
                  onChange={(code) =>
                    set({ entryCurrency: code === wallet.currency ? undefined : code })
                  }
                />
                <NumberField
                  label="Opening amount"
                  value={wallet.opening}
                  onChange={(opening) => set({ opening })}
                />
                <SelectField
                  label="Belongs to"
                  value={wallet.owner ?? ''}
                  options={owners}
                  onChange={(owner) => set({ owner: owner === '' ? null : owner })}
                />
              </div>
              <TextField
                label="Tip when picked (optional)"
                value={wallet.note ?? ''}
                onChange={(note) => set({ note: note === '' ? undefined : note })}
              />
            </EditorRow>
          )
        })}
      </EditorSection>
    </>
  )
}
