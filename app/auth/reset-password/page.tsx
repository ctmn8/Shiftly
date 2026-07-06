'use client'
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import Aurora from '@/components/Aurora'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Alert, Button, Card, Input, Label, TextField } from '@heroui/react'

export default function ResetPassword() {
  const router = useRouter()
  const [ready, setReady] = useState(false)
  const [invalid, setInvalid] = useState(false)
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)

  useEffect(() => {
    // Supabase's client SDK reads the recovery token from the URL hash and
    // turns it into a real session — give it a tick before checking.
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) setReady(true)
      else setInvalid(true)
    })
  }, [])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')

    if (password.length < 8) {
      setError('Password must be at least 8 characters.')
      return
    }
    if (password !== confirm) {
      setError('Passwords don\'t match.')
      return
    }

    setLoading(true)
    const { error } = await supabase.auth.updateUser({ password })
    setLoading(false)

    if (error) {
      setError(error.message)
      return
    }
    setDone(true)
    setTimeout(() => router.push('/dashboard'), 1800)
  }

  return (
    <>
      <Aurora />
      <main className="relative z-10 min-h-screen flex flex-col items-center justify-center px-4">
        <Link href="/" className="mb-10" style={{ fontFamily: 'var(--font-fraunces)', fontSize: 22, fontWeight: 700 }}>
          Shift<span style={{ color: 'var(--amber)' }}>ly</span>
        </Link>

        <Card className="w-full max-w-md p-9">
          {invalid ? (
            <Card.Content className="flex flex-col gap-4">
              <div className="text-3xl">⚠️</div>
              <Card.Title className="text-xl">Link expired</Card.Title>
              <Card.Description>This reset link is invalid or expired. Request a new one.</Card.Description>
              <Link href="/auth/forgot-password" className="text-sm text-accent">← Get a new link</Link>
            </Card.Content>
          ) : done ? (
            <Card.Content className="flex flex-col gap-4">
              <div className="text-3xl">✓</div>
              <Card.Title className="text-xl">Password updated</Card.Title>
              <Card.Description>Taking you to your dashboard...</Card.Description>
            </Card.Content>
          ) : !ready ? (
            <Card.Content>
              <p className="text-sm text-muted">Verifying your link...</p>
            </Card.Content>
          ) : (
            <>
              <Card.Header>
                <Card.Title className="text-2xl">Set a new password</Card.Title>
                <Card.Description>Make it at least 8 characters.</Card.Description>
              </Card.Header>

              <Card.Content className="flex flex-col gap-5">
                <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                  <TextField isRequired fullWidth autoFocus name="password" type="password" value={password} onChange={setPassword}>
                    <Label>New password</Label>
                    <Input placeholder="••••••••" />
                  </TextField>

                  <TextField isRequired fullWidth name="confirm" type="password" value={confirm} onChange={setConfirm}>
                    <Label>Confirm password</Label>
                    <Input placeholder="••••••••" />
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
                    {loading ? 'Updating...' : 'Update password →'}
                  </Button>
                </form>
              </Card.Content>
            </>
          )}
        </Card>
      </main>
    </>
  )
}
