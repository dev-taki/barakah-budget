import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import SetupPage from './SetupPage'
import { generateVapidKeys } from './vapid'

function decode(b64url: string): Uint8Array {
  const padded = b64url.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(b64url.length / 4) * 4, '=')
  return Uint8Array.from(atob(padded), (c) => c.charCodeAt(0))
}

describe('generateVapidKeys', () => {
  it('returns an uncompressed P-256 point and a 32-byte private scalar, base64url', async () => {
    const { publicKey, privateKey } = await generateVapidKeys()
    expect(publicKey).toMatch(/^[A-Za-z0-9_-]+$/)
    expect(privateKey).toMatch(/^[A-Za-z0-9_-]+$/)
    const pub = decode(publicKey)
    expect(pub.length).toBe(65)
    expect(pub[0]).toBe(0x04)
    expect(decode(privateKey).length).toBe(32)
  })
})

describe('SetupPage', () => {
  it('generates keys on request and shows where to paste each', async () => {
    render(
      <MemoryRouter>
        <SetupPage />
      </MemoryRouter>,
    )
    await userEvent.click(screen.getByRole('button', { name: 'চাবি তৈরি করুন' }))
    const pub = await waitFor(() => screen.getByLabelText('পাবলিক চাবি'))
    const value = (pub as HTMLInputElement).value
    const bytes = decode(value)
    expect(bytes.length).toBe(65)
    expect(bytes[0]).toBe(0x04)
    expect(screen.getByLabelText('প্রাইভেট চাবি')).toBeInTheDocument()
    expect(screen.getAllByText(/VITE_VAPID_PUBLIC_KEY/).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/VAPID_PRIVATE_KEY/).length).toBeGreaterThan(0)
  })
})
