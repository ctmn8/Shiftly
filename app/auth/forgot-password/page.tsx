'use client'
import { useState } from 'react'
import { supabase } from '@/lib/supabase'
import Aurora from '@/components/Aurora'
import Link from 'next/link'
import { Alert, Button, Card, Input, Label, TextField } from '@heroui/react'

export default function ForgotPassword() {
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError('')

    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/auth/reset-password`,
    })

    setLoading(false)
    if (error) {
      setError(error.message)
      return
    }
    setSent(true)
  }

  return (
    <>
      <Aurora />
      <main className="relative z-10 min-h-screen flex flex-col items-center justify-center px-4">
        <Link href="/" className="mb-10" style={{ fontFamily: 'var(--font-fraunces)', fontSize: 22, fontWeight: 700 }}>
          Shift<span style={{ color: 'var(--amber)' }}>ly</span>
        </Link>

        <Card className="w-full max-w-md p-9">
          {sent ? (
            <Card.Content className="flex flex-col gap-4">
              <div className="text-3xl">📬</div>
              <Card.Title className="text-xl">Check your email</Card.Title>
              <Card.Description>
                We sent a password reset link to <strong className="text-foreground">{email}</strong>. Click it to set a new password.
              </Card.Description>
              <Link href="/auth/login" className="text-sm text-accent">← Back to sign in</Link>
            </Card.Content>
          ) : (
            <>
              <Card.Header>
                <Card.Title className="text-2xl">Reset your password</Card.Title>
                <Card.Description>Enter your email and we&apos;ll send you a reset link.</Card.Description>
              </Card.Header>

              <Card.Content className="flex flex-col gap-5">
                <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                  <TextField isRequired fullWidth autoFocus name="email" type="email" value={email} onChange={setEmail}>
                    <Label>Email</Label>
                    <Input placeholder="you@email.com" />
                  </TextField>

                  {error && (
                    <Alert status="danger">
                      <Alert.Indicator />
                      <Alert.Content>
                        <Alert.Description>{error}</Alert.Description>
                      </Alert.Content>
                    </Alert>
                  )}

                  <Button type="submit" fullWidth isPending={loading} isDisabled={loading}>
                    {loading ? 'Sending...' : 'Send reset link →'}
                  </Button>
                </form>

                <p className="text-sm text-center">
                  <Link href="/auth/login" className="text-accent">← Back to sign in</Link>
                </p>
              </Card.Content>
            </>
          )}
        </Card>
      </main>
    </>
  )
}
