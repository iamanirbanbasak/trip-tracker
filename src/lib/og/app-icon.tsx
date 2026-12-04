import { ImageResponse } from 'next/og'

/**
 * The home-screen icon: a white suitcase on near-black, the same for every trip
 * and country. iOS adds its own rounded corners, so the artwork fills the square.
 */
export const renderAppIcon = (px: number): ImageResponse => {
  const unit = px / 100
  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        background: '#0a0a0a',
      }}
    >
      <div
        style={{
          width: 26 * unit,
          height: 12 * unit,
          border: `${5 * unit}px solid #fafafa`,
          borderBottom: 'none',
          borderRadius: `${6 * unit}px ${6 * unit}px 0 0`,
        }}
      />
      <div
        style={{
          width: 62 * unit,
          height: 44 * unit,
          background: '#fafafa',
          borderRadius: 8 * unit,
        }}
      />
    </div>,
    { width: px, height: px },
  )
}
