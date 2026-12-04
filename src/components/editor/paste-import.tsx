'use client'

import { useId, useState } from 'react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { draftToTrip, type ImportFallback } from '@/lib/import/normalise'
import { parseAiAnswer } from '@/lib/import/parse'
import { fixUpPrompt, importPrompt } from '@/lib/import/prompt'
import type { Trip } from '@/lib/trip/schema'

/**
 * The free import: copy a prompt into your own AI chat (ChatGPT, Gemini,
 * Claude…) with your itinerary, then paste its answer here. Everything runs on
 * this phone; nothing is sent to an AI by this app.
 */
export function PasteImport({
  fallback,
  onReady,
}: {
  fallback: ImportFallback
  onReady: (trip: Trip, checks: string[]) => void
}) {
  const answerId = useId()
  const [answer, setAnswer] = useState('')
  const [problems, setProblems] = useState<string[]>([])
  // Shown when the clipboard is blocked (some in-app browsers), to copy by hand.
  const [manual, setManual] = useState<string | null>(null)
  const manualId = useId()

  const copy = async (text: string, done: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setManual(null)
      toast.success(done)
    } catch (error: unknown) {
      console.warn('Clipboard unavailable', error)
      setManual(text)
      toast.error('Could not copy. Select the text below and copy it by hand.')
    }
  }

  const read = () => {
    const parsed = parseAiAnswer(answer)
    if (!parsed.ok) {
      setProblems(parsed.problems)
      return
    }
    setProblems([])
    const { trip, checks } = draftToTrip(parsed.draft, fallback)
    onReady(trip, checks)
  }

  return (
    <div className="space-y-5">
      <ol className="list-decimal space-y-2 pl-5 text-sm text-ink-soft">
        <li>Copy the prompt below.</li>
        <li>
          Open any AI chat you use (ChatGPT, Gemini, Claude…), paste the prompt, and attach your
          itinerary PDF or screenshots, or paste its text.
        </li>
        <li>Copy the AI&apos;s whole answer and paste it here.</li>
      </ol>
      <Button
        type="button"
        variant="outline"
        className="h-12 w-full"
        onClick={() => copy(importPrompt(), 'Prompt copied')}
      >
        Copy the prompt
      </Button>
      {manual ? (
        <div className="space-y-1.5">
          <Label htmlFor={manualId} className="text-xs text-muted-foreground">
            The prompt
          </Label>
          <textarea
            id={manualId}
            readOnly
            value={manual}
            rows={6}
            onFocus={(e) => e.currentTarget.select()}
            className="surface w-full rounded-md border p-3 font-mono text-xs"
          />
        </div>
      ) : null}
      <div className="space-y-1.5">
        <Label htmlFor={answerId} className="text-xs text-muted-foreground">
          The AI&apos;s answer
        </Label>
        <textarea
          id={answerId}
          value={answer}
          onChange={(e) => setAnswer(e.target.value)}
          rows={8}
          spellCheck={false}
          placeholder='{ "name": … }'
          className="surface w-full rounded-md border p-3 font-mono text-sm"
        />
      </div>
      {problems.length > 0 ? (
        <div role="alert" className="space-y-3 rounded-2xl bg-destructive/10 p-4 text-sm">
          <ul className="list-disc space-y-1 pl-5">
            {problems.slice(0, 8).map((p, i) => (
              <li key={i}>{p}</li>
            ))}
          </ul>
          <Button
            type="button"
            variant="outline"
            onClick={() =>
              copy(fixUpPrompt(problems), 'Fix-up prompt copied: paste it in the same chat')
            }
          >
            Copy a fix-up prompt
          </Button>
        </div>
      ) : null}
      <Button
        type="button"
        onClick={read}
        disabled={answer.trim() === ''}
        className="h-14 w-full rounded-2xl text-base"
      >
        Read it
      </Button>
    </div>
  )
}
