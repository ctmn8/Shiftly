'use client'
import { useState } from 'react'
import { supabase } from '@/lib/supabase'
import Aurora from '@/components/Aurora'
import OAuthButtons from '@/components/OAuthButtons'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Alert, Button, Card, Input, Label, TextField } from '@heroui/react'

export default function Login() {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError('')

    const { error } = await supabase.auth.signInWithPassword({ email, password })

    if (error) {
      setError(error.message)
      setLoading(false)
      return
    }

    router.refresh()
    router.push('/dashboard')
  }

  return (
    <>
      <Aurora />
      <main className="relative z-10 min-h-screen flex flex-col items-center justify-center px-4">
        <Link href="/" className="mb-10" style={{ fontFamily: 'var(--font-fraunces)', fontSize: 22, fontWeight: 700 }}>
          Shift<span style={{ color: 'var(--amber)' }}>ly</span>
        </Link>

        <Card className="w-full max-w-md p-9">
          <Card.Header>
            <Card.Title className="text-2xl">Welcome back</Card.Title>
            <Card.Description>Sign in to see your job matches.</Card.Description>
          </Card.Header>

          <Card.Content className="flex flex-col gap-5">
            <OAuthButtons next="/dashboard" />

            <div className="flex items-center gap-3">
              <div className="flex-1 h-px bg-border" />
              <span className="text-xs text-muted">or with email</span>
              <div className="flex-1 h-px bg-border" />
            </div>

            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
              <TextField isRequired fullWidth name="email" type="email" value={email} onChange={setEmail}>
                <Label>Email</Label>
                <Input placeholder="you@email.com" />
              </TextField>

              <TextField isRequired fullWidth name="password" type="password" value={password} onChange={setPassword}>
                <div className="flex items-center justify-between">
                  <Label>Password</Label>
                  <Link href="/auth/forgot-password" className="text-xs text-accent">Forgot?</Link>
                </div>
                <Input placeholder="Your password" />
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
                {loading ? 'Signing in...' : 'Sign in →'}
              </Button>
            </form>

            <p className="text-sm text-center text-muted">
              No account?{' '}
              <Link href="/auth/signup" className="text-accent">Create one free</Link>
            </p>
          </Card.Content>
        </Card>
      </main>
    </>
  )
}
