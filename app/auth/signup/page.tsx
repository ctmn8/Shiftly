'use client'
import { useState } from 'react'
import { supabase } from '@/lib/supabase'
import Aurora from '@/components/Aurora'
import OAuthButtons from '@/components/OAuthButtons'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Alert, Button, Card, Input, Label, TextField } from '@heroui/react'

export default function SignUp() {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError('')

    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { name } },
    })

    if (error) {
      setError(error.message)
      setLoading(false)
      return
    }

    // If email confirmation is required, tell the user
    if (!data.session) {
      setError('Check your email and click the confirmation link, then sign in.')
      setLoading(false)
      return
    }

    router.refresh()
    router.push('/onboarding')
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
            <Card.Title className="text-2xl">Create your account</Card.Title>
            <Card.Description>Find your first job in Colorado Springs.</Card.Description>
          </Card.Header>

          <Card.Content className="flex flex-col gap-5">
            <OAuthButtons next="/onboarding" />

            <div className="flex items-center gap-3">
              <div className="flex-1 h-px bg-border" />
              <span className="text-xs text-muted">or with email</span>
              <div className="flex-1 h-px bg-border" />
            </div>

            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
              <TextField isRequired fullWidth name="name" type="text" value={name} onChange={setName}>
                <Label>Your name</Label>
                <Input placeholder="Jordan" />
              </TextField>

              <TextField isRequired fullWidth name="email" type="email" value={email} onChange={setEmail}>
                <Label>Email</Label>
                <Input placeholder="you@email.com" />
              </TextField>

              <TextField isRequired fullWidth name="password" type="password" value={password} onChange={setPassword}>
                <Label>Password</Label>
                <Input placeholder="Min. 8 characters" />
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
                {loading ? 'Creating account...' : 'Create account →'}
              </Button>
            </form>

            <p className="text-sm text-center text-muted">
              Already have an account?{' '}
              <Link href="/auth/login" className="text-accent">Sign in</Link>
            </p>
          </Card.Content>
        </Card>
      </main>
    </>
  )
}
