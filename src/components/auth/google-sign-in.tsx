'use client'

import { useState } from 'react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { authClient } from '@/lib/auth-client'

/** One button: sign in with Google, then come back to `next` (or home). */
export function GoogleSignIn({ next }: { next: string }) {
  const [busy, setBusy] = useState(false)

  const signIn = async () => {
    setBusy(true)
    try {
      await authClient.signIn.social({ provider: 'google', callbackURL: next })
    } catch (error: unknown) {
      console.error('Google sign-in failed', error)
      toast.error('Could not reach Google. Check your connection and try again.')
      setBusy(false)
    }
  }

  return (
    <Button onClick={signIn} disabled={busy} className="h-14 w-full rounded-2xl text-base">
      {busy ? 'Opening Google…' : 'Continue with Google'}
    </Button>
  )
}
