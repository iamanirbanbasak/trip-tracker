import type { Metadata } from 'next'
import Link from 'next/link'
import type { ReactNode } from 'react'

export const metadata: Metadata = {
  title: 'Privacy · Trip Spends',
  description: 'What Trip Spends stores, who can see it, and how to delete it',
}

const UPDATED = '4 December 2026'

/** Whoever runs this copy of the app; set CONTACT_EMAIL so people can reach them. */
function Contact() {
  const email = process.env.CONTACT_EMAIL?.trim()
  if (!email) return <>the person who runs this site</>
  return (
    <a href={`mailto:${email}`} className="text-foreground underline underline-offset-4">
      {email}
    </a>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="font-display text-xl font-bold text-foreground">{title}</h2>
      {children}
    </section>
  )
}

export default function PrivacyPage() {
  return (
    <main className="mx-auto max-w-2xl space-y-10 px-6 py-12 text-muted-foreground">
      <header className="space-y-3">
        <h1 className="font-display text-4xl leading-[1.05] font-extrabold text-foreground">
          Privacy
        </h1>
        <p>
          Trip Spends keeps a trip plan and a shared expense list for the people on a trip. This
          page says what it stores, who can see it, and how to remove it. Last updated {UPDATED}.
        </p>
      </header>

      <Section title="What is stored">
        <ul className="list-disc space-y-2 pl-5">
          <li>
            <strong className="text-foreground">From Google, when you sign in:</strong> your name,
            email address and profile picture, and the sign-in details Google sends back. Nothing
            else from your Google account is read.
          </li>
          <li>
            <strong className="text-foreground">To keep you signed in:</strong> a session with the
            time, your IP address and your browser type. A session lasts 30 days and renews while
            you use the app.
          </li>
          <li>
            <strong className="text-foreground">Your trips:</strong> the plan, stays, journeys and
            travellers you enter, every expense (amount, currency, category, note, who paid and
            when) and the email addresses of the people you invite.
          </li>
        </ul>
      </Section>

      <Section title="Who can see it">
        <p>
          A trip is visible only to its members: the person who made it and the people they invite
          by email. Anyone else who opens a trip&apos;s link is told it doesn&apos;t exist.
        </p>
        <p>
          Your data is <strong className="text-foreground">never sold</strong>, shown to advertisers
          or used for anything except running the app.
        </p>
      </Section>

      <Section title="Services the app runs on">
        <ul className="list-disc space-y-2 pl-5">
          <li>Google, for &ldquo;Continue with Google&rdquo; sign-in.</li>
          <li>Vercel, which hosts the site.</li>
          <li>Neon, which hosts the database.</li>
          <li>
            Vercel Web Analytics and Speed Insights, which count page visits and measure page speed
            without cookies and without identifying you.
          </li>
        </ul>
        <p>
          The only cookie is the one that keeps you signed in. There is no advertising or cross-site
          tracking.
        </p>
      </Section>

      <Section title="On your phone">
        <p>
          So the app works without signal, your phone keeps a copy of your trips and any changes not
          yet sent. Signing out removes them from that phone.
        </p>
        <p>
          <strong className="text-foreground">Nearby</strong> asks for your location only when you
          open it. Your location stays on your phone: it is used to build Google Maps links and is
          never sent to this site. Opening one of those links takes you to Google Maps, where
          Google&apos;s own privacy policy applies.
        </p>
        <p>
          <strong className="text-foreground">Importing a trip</strong> works by copying a prompt
          into your own AI chat and pasting the answer back. This site never sends your trip to an
          AI service; what you share with that chat is between you and its provider.
        </p>
      </Section>

      <Section title="Deleting your data">
        <p>
          The owner of a trip can delete it from the trip&apos;s settings. That removes the trip and
          all its expenses for everyone, straight away.
        </p>
        <p>
          To delete your account and everything linked to it, or to ask what is stored about you,
          email <Contact />.
        </p>
      </Section>

      <Section title="Changes and questions">
        <p>
          If this policy changes, this page is updated and the date at the top changes with it.
          Questions go to <Contact />.
        </p>
      </Section>

      <Link href="/login" className="inline-block text-foreground underline underline-offset-4">
        Back to sign in
      </Link>
    </main>
  )
}
