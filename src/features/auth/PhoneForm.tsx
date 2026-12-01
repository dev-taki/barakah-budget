import { useMutation } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { toAsciiDigits } from '@/domain/amount'
import { signInWithPhone, verifyPhoneOtp } from './api'
import { toE164Bangladesh } from './phone'

// `next` isn't used here — verifyOtp returns a session directly, so SignIn's own
// session check handles the redirect. Accepted anyway so SignIn can pass the same
// prop to either form without branching on which one needs it.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export default function PhoneForm({ next: _next }: { next: string }) {
  const { t } = useTranslation()
  const [step, setStep] = useState<'phone' | 'code'>('phone')
  const [phone, setPhone] = useState('')
  const [code, setCode] = useState('')
  const [e164, setE164] = useState('')
  const [invalidPhone, setInvalidPhone] = useState(false)

  const sendCode = useMutation({ mutationFn: (p: string) => signInWithPhone(p) })
  const verify = useMutation({ mutationFn: (token: string) => verifyPhoneOtp(e164, token) })

  function submitPhone(e: FormEvent) {
    e.preventDefault()
    const converted = toE164Bangladesh(phone)
    if (!converted) {
      setInvalidPhone(true)
      return
    }
    setInvalidPhone(false)
    setE164(converted)
    sendCode.mutate(converted, {
      onSuccess: () => {
        verify.reset()
        setStep('code')
      },
    })
  }

  function resend() {
    sendCode.mutate(e164, { onSuccess: () => verify.reset() })
  }

  function submitCode(e: FormEvent) {
    e.preventDefault()
    verify.mutate(toAsciiDigits(code.trim()))
  }

  function changeNumber() {
    setStep('phone')
    setPhone('')
    setCode('')
    setInvalidPhone(false)
    sendCode.reset()
    verify.reset()
  }

  if (step === 'code') {
    return (
      <form onSubmit={submitCode} className="flex flex-col gap-3">
        <p role="status" className="rounded-lg bg-muted p-4">
          {t('auth.codeSent')}
        </p>
        <label htmlFor="code" className="text-sm font-medium">
          {t('auth.codeLabel')}
        </label>
        <Input
          id="code"
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          required
          value={code}
          onChange={(e) => setCode(e.target.value)}
        />
        {verify.isError && (
          <p role="alert" className="text-sm text-destructive">
            {t('auth.verifyFailed')}
          </p>
        )}
        {sendCode.isError && (
          <p role="alert" className="text-sm text-destructive">
            {t('auth.sendCodeFailed')}
          </p>
        )}
        <Button type="submit" disabled={verify.isPending}>
          {verify.isPending ? t('auth.verifying') : t('auth.verify')}
        </Button>
        <Button type="button" variant="outline" onClick={resend} disabled={sendCode.isPending}>
          {t('auth.resendCode')}
        </Button>
        <Button type="button" variant="ghost" onClick={changeNumber}>
          {t('auth.changeNumber')}
        </Button>
      </form>
    )
  }

  return (
    <form onSubmit={submitPhone} className="flex flex-col gap-3">
      <label htmlFor="phone" className="text-sm font-medium">
        {t('auth.phoneLabel')}
      </label>
      <Input
        id="phone"
        type="tel"
        autoComplete="tel"
        placeholder={t('auth.phonePlaceholder')}
        required
        value={phone}
        onChange={(e) => setPhone(e.target.value)}
      />
      {(invalidPhone || sendCode.isError) && (
        <p role="alert" className="text-sm text-destructive">
          {invalidPhone ? t('auth.invalidPhone') : t('auth.sendCodeFailed')}
        </p>
      )}
      <Button type="submit" disabled={sendCode.isPending}>
        {sendCode.isPending ? t('auth.sendingCode') : t('auth.sendCode')}
      </Button>
    </form>
  )
}
