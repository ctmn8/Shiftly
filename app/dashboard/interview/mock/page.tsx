'use client'
import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { motion, AnimatePresence } from 'framer-motion'
import { Button, Card, TextField, Input, Alert } from '@heroui/react'

interface Msg { role: 'user' | 'model'; text: string }

const QUICK_JOBS = [
  { title: 'Crew Member', company: 'a fast food restaurant' },
  { title: 'Sales Associate', company: 'a retail store' },
  { title: 'Barista', company: 'a coffee shop' },
  { title: 'Lifeguard', company: 'a local pool' },
]

export default function MockInterviewPage() {
  const [started, setStarted] = useState(false)
  const [title, setTitle] = useState('')
  const [company, setCompany] = useState('')
  const [messages, setMessages] = useState<Msg[]>([])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [done, setDone] = useState(false)
  const [error, setError] = useState('')
  const bottomRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, loading])

  async function start(t: string, c: string) {
    setTitle(t); setCompany(c)
    setStarted(true)
    setLoading(true)
    setError('')
    try {
      const res = await fetch('/api/mock-interview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: t, company: c, history: [{ role: 'user', text: 'Hi, I\'m ready to start the interview.' }] }),
      })
      const data = await res.json()
      if (!data.ok) throw new Error(data.error)
      setMessages([{ role: 'user', text: 'Hi, I\'m ready to start the interview.' }, { role: 'model', text: data.reply }])
      if (data.done) setDone(true)
    } catch (e: any) {
      setError(e.message || 'Something went wrong starting the interview.')
    } finally {
      setLoading(false)
    }
  }

  async function send() {
    if (!input.trim() || loading || done) return
    const userMsg: Msg = { role: 'user', text: input.trim() }
    const next = [...messages, userMsg]
    setMessages(next)
    setInput('')
    setLoading(true)
    setError('')
    try {
      const res = await fetch('/api/mock-interview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, company, history: next }),
      })
      const data = await res.json()
      if (!data.ok) throw new Error(data.error)
      setMessages([...next, { role: 'model', text: data.reply }])
      if (data.done) setDone(true)
    } catch (e: any) {
      setError(e.message || 'Something went wrong. Try sending that again.')
    } finally {
      setLoading(false)
    }
  }

  function reset() {
    setStarted(false); setMessages([]); setDone(false); setError(''); setTitle(''); setCompany('')
  }

  return (
    <div className="p-7 max-w-2xl">
      <Link href="/dashboard/interview" className="text-sm flex items-center gap-1 mb-5 text-muted">← Back to interview prep</Link>
      <h1 className="font-[family-name:var(--font-fraunces)] text-[26px] font-semibold tracking-[-0.015em] mb-1">
        Mock interview
      </h1>
      <p className="text-sm mb-8 text-muted">
        Practice with an AI interviewer. It'll ask real questions and give you feedback at the end.
      </p>

      {!started ? (
        <Card variant="default" className="p-7">
          <div className="text-sm font-medium mb-4 text-foreground">What job do you want to practice for?</div>
          <div className="flex flex-col gap-2 mb-5">
            {QUICK_JOBS.map(j => (
              <button key={j.title} onClick={() => start(j.title, j.company)}
                className="text-left px-4 py-3 rounded-xl text-sm transition-all bg-surface-secondary/50 border border-border text-foreground hover:border-accent/40">
                {j.title} <span className="text-muted">at {j.company}</span>
              </button>
            ))}
          </div>
          <div className="text-xs font-mono uppercase tracking-wider mb-2 text-muted">Or enter your own</div>
          <div className="flex gap-2 items-end">
            <TextField className="flex-1" value={title} onChange={setTitle}>
              <Input placeholder="Job title" />
            </TextField>
            <TextField className="flex-1" value={company} onChange={setCompany}>
              <Input placeholder="Company" />
            </TextField>
            <Button onPress={() => title.trim() && company.trim() && start(title.trim(), company.trim())}
              isDisabled={!title.trim() || !company.trim()}>
              Start →
            </Button>
          </div>
        </Card>
      ) : (
        <Card variant="default" className="p-0 flex flex-col" style={{ height: 540 }}>
          <div className="px-5 py-3.5 flex items-center justify-between border-b border-border">
            <span className="text-sm font-medium">{title} at {company}</span>
            <button onClick={reset} className="text-xs text-muted">Start over</button>
          </div>

          <div className="flex-1 overflow-y-auto px-5 py-4 flex flex-col gap-3">
            <AnimatePresence initial={false}>
              {messages.map((m, i) => (
                <motion.div key={i} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
                  className="flex" style={{ justifyContent: m.role === 'user' ? 'flex-end' : 'flex-start' }}>
                  <div className={`max-w-[80%] px-4 py-2.5 rounded-2xl text-sm leading-relaxed ${
                    m.role === 'user'
                      ? 'bg-accent text-accent-foreground'
                      : 'bg-surface-secondary border border-border text-foreground'
                  }`}>
                    {m.text}
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
            {loading && (
              <div className="flex justify-start">
                <div className="px-4 py-2.5 rounded-2xl text-sm bg-surface-secondary border border-border text-muted">
                  Thinking...
                </div>
              </div>
            )}
            {error && (
              <Alert status="danger">
                <Alert.Indicator />
                <Alert.Content>
                  <Alert.Description>{error}</Alert.Description>
                </Alert.Content>
              </Alert>
            )}
            {done && (
              <Alert status="success">
                <Alert.Indicator />
                <Alert.Content>
                  <Alert.Description>
                    Interview complete! <button onClick={reset} className="underline">Try another role →</button>
                  </Alert.Description>
                </Alert.Content>
              </Alert>
            )}
            <div ref={bottomRef} />
          </div>

          {!done && (
            <div className="px-4 py-3 flex gap-2 border-t border-border">
              <TextField className="flex-1" value={input} onChange={setInput}>
                <Input
                  placeholder="Type your answer..."
                  disabled={loading}
                  onKeyDown={(e: React.KeyboardEvent) => e.key === 'Enter' && send()}
                />
              </TextField>
              <Button onPress={send} isDisabled={loading || !input.trim()}>
                Send
              </Button>
            </div>
          )}
        </Card>
      )}
    </div>
  )
}
