'use client'
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { Button, Card, Input, Label, Select, ListBox, Alert } from '@heroui/react'

const STATUSES = [
  { id: 'applied',      label: 'Applied' },
  { id: 'followed_up',  label: 'Followed up' },
  { id: 'interview',    label: 'Interview' },
  { id: 'hired',        label: 'Hired! 🎉' },
  { id: 'rejected',     label: 'Not this time' },
]

interface Application {
  id: string
  job_id: string
  applied_at: string | null
  followup_date: string | null
  status: string
  notes: string | null
  jobs: { title: string; company: string } | null
}

export default function AppliedPage() {
  const [apps, setApps] = useState<Application[]>([])
  const [loading, setLoading] = useState(true)
  const [adding, setAdding] = useState(false)
  const [newCompany, setNewCompany] = useState('')
  const [newTitle, setNewTitle] = useState('')
  const [newFollowup, setNewFollowup] = useState('')

  useEffect(() => { load() }, [])

  async function load() {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    const { data } = await supabase
      .from('applications')
      .select('*, jobs(title, company)')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
    setApps((data as Application[]) ?? [])
    setLoading(false)
  }

  async function updateStatus(id: string, status: string) {
    await supabase.from('applications').update({ status }).eq('id', id)
    setApps(prev => prev.map(a => a.id === id ? { ...a, status } : a))
  }

  async function addManual() {
    if (!newCompany.trim() || !newTitle.trim()) return
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return

    // Create a placeholder job entry
    const { data: job } = await supabase
      .from('jobs')
      .insert({ title: newTitle, company: newCompany, source: 'manual', source_id: `manual-${Date.now()}` })
      .select().single()

    if (!job) return

    await supabase.from('applications').insert({
      user_id: user.id,
      job_id: job.id,
      applied_at: new Date().toISOString(),
      followup_date: newFollowup || null,
      status: 'applied',
    })

    setNewCompany(''); setNewTitle(''); setNewFollowup('')
    setAdding(false)
    load()
  }

  const statusLabel = (s: string) => STATUSES.find(x => x.id === s)?.label ?? s

  const followUpSoon = apps.filter(a => {
    if (!a.followup_date || a.status !== 'applied') return false
    const diff = (new Date(a.followup_date).getTime() - Date.now()) / 86400000
    return diff <= 1
  })

  return (
    <div className="p-7 max-w-2xl">
      <div className="flex items-baseline justify-between mb-6">
        <div>
          <h1 className="text-[26px] font-semibold tracking-tight mb-1" style={{ fontFamily: 'var(--font-fraunces)' }}>
            Applications
          </h1>
          <p className="text-sm text-muted">Track where you've applied and when to follow up.</p>
        </div>
        <Button onPress={() => setAdding(true)} className="rounded-full">+ Add</Button>
      </div>

      {/* Follow-up nudge */}
      {followUpSoon.length > 0 && (
        <Alert status="accent" className="mb-5">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Description>
              <strong>{followUpSoon.length} follow-up{followUpSoon.length > 1 ? 's' : ''} due today.</strong> Walk in, ask for the hiring manager, say you applied online.
            </Alert.Description>
          </Alert.Content>
        </Alert>
      )}

      {/* Add form */}
      {adding && (
        <Card className="mb-5" variant="default">
          <Card.Content className="gap-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1">
                <Label className="text-xs font-mono uppercase tracking-wider text-muted">Company</Label>
                <Input value={newCompany} onChange={e => setNewCompany(e.target.value)} placeholder="Dutch Bros" variant="secondary" />
              </div>
              <div className="flex flex-col gap-1">
                <Label className="text-xs font-mono uppercase tracking-wider text-muted">Role</Label>
                <Input value={newTitle} onChange={e => setNewTitle(e.target.value)} placeholder="Barista" variant="secondary" />
              </div>
            </div>
            <div className="flex flex-col gap-1">
              <Label className="text-xs font-mono uppercase tracking-wider text-muted">Follow-up date</Label>
              <input type="date" value={newFollowup} onChange={e => setNewFollowup(e.target.value)}
                className="rounded-lg px-3 py-2 text-sm outline-none w-48 bg-surface border border-border text-foreground" style={{ colorScheme: 'dark' }} />
            </div>
            <div className="flex gap-2">
              <Button onPress={addManual} className="rounded-full">Save</Button>
              <Button onPress={() => setAdding(false)} variant="secondary" className="rounded-full">Cancel</Button>
            </div>
          </Card.Content>
        </Card>
      )}

      {loading ? (
        <div className="py-16 text-center text-sm text-muted">Loading...</div>
      ) : apps.length === 0 ? (
        <div className="py-16 text-center text-muted">
          <div className="text-4xl mb-4">📋</div>
          <div className="text-xl mb-1.5" style={{ fontFamily: 'var(--font-fraunces)' }}>No applications yet</div>
          <div className="text-sm">When you apply somewhere, add it here so you remember to follow up.</div>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {apps.map(app => (
            <Card key={app.id} variant="default">
              <Card.Content className="flex-row items-start justify-between gap-4">
                <div>
                  <div className="text-sm font-medium text-foreground">
                    {app.jobs?.title ?? 'Position'} — {app.jobs?.company ?? 'Company'}
                  </div>
                  {app.followup_date && app.status === 'applied' && (
                    <div className="text-xs mt-1 font-mono text-muted">
                      Follow up: {new Date(app.followup_date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                    </div>
                  )}
                </div>
                <Select
                  value={app.status}
                  onChange={(key) => {
                    if (key) updateStatus(app.id, String(key))
                  }}
                  className="w-40"
                  variant="secondary"
                >
                  <Select.Trigger className="rounded-full text-xs font-mono">
                    <Select.Value>{statusLabel(app.status)}</Select.Value>
                    <Select.Indicator />
                  </Select.Trigger>
                  <Select.Popover>
                    <ListBox>
                      {STATUSES.map(s => (
                        <ListBox.Item key={s.id} id={s.id} textValue={s.label}>
                          {s.label}
                          <ListBox.ItemIndicator />
                        </ListBox.Item>
                      ))}
                    </ListBox>
                  </Select.Popover>
                </Select>
              </Card.Content>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
