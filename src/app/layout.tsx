import type { Metadata, Viewport } from 'next'
import { Analytics } from '@vercel/analytics/next'
import { SpeedInsights } from '@vercel/speed-insights/next'
import { Bricolage_Grotesque, Figtree } from 'next/font/google'

import { ServiceWorker } from '@/components/trip/service-worker'
import { Toaster } from '@/components/ui/sonner'

import './globals.css'

const display = Bricolage_Grotesque({ variable: '--font-display', subsets: ['latin'] })
const body = Figtree({ variable: '--font-body', subsets: ['latin'] })

export const metadata: Metadata = {
  title: 'Trip Spends',
  description: 'Your itinerary and a shared expense list for everyone on the trip',
  appleWebApp: { capable: true, title: 'Trip spends', statusBarStyle: 'black-translucent' },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#0a0a0a',
  colorScheme: 'dark',
}

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable} antialiased`}>
      <body className="min-h-dvh">
        {children}
        <Toaster
          position="top-center"
          theme="dark"
          mobileOffset={{ top: 'calc(env(safe-area-inset-top) + 8px)' }}
        />
        <ServiceWorker />
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  )
}
