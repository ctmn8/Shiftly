'use client'
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { getPlaybook, GENERIC_PLAYBOOK } from '@/lib/playbooks'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { Button, Card, Chip, Skeleton, buttonVariants } from '@heroui/react'

interface Job {
  id: string
  title: string
  company: string
  description: string
  location: string
  pay_display: string | null
  apply_url: string
  tags: string[]
  min_age: number
  is_verified?: boolean
  posted_at?: string | null
  weekly_hours?: string | null
  application_deadline?: string | null
  url_last_checked_at?: string | null
}

function timeAgo(isoDate: string | null | undefined): string | null {
  if (!isoDate) return null
  const days = Math.floor((Date.now() - new Date(isoDate).getTime()) / 86400000)
  if (days <= 0) return 'today'
  if (days === 1) return 'yesterday'
  if (days < 30) return `${days} day${days === 1 ? '' : 's'} ago`
  return null
}

function formatDeadline(dateStr: string | null | undefined): string | null {
  if (!dateStr) return null
  const d = new Date(dateStr)
  if (Number.isNaN(d.getTime())) return null
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

export default function JobDetailPage() {
  const { id } = useParams<{ id: string }>()
  const [job, setJob] = useState<Job | null>(null)
  const [applied, setApplied] = useState(false)
  const [saving, setSaving] = useState(false)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function load() {
      const { data } = await supabase.from('jobs').select('*').eq('id', id).single()
      setJob(data)

      const { data: { user } } = await supabase.auth.getUser()
      if (user) {
        const { data: app } = await supabase
          .from('applications').select('id').eq('user_id', user.id).eq('job_id', id).single()
        setApplied(!!app)
      }
      setLoading(false)
    }
    load()
  }, [id])

  async function markApplied() {
    setSaving(true)
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return

    const followup = new Date()
    followup.setDate(followup.getDate() + 3)

    await supabase.from('applications').upsert({
      user_id: user.id,
      job_id: id,
      applied_at: new Date().toISOString(),
      followup_date: followup.toISOString().split('T')[0],
      status: 'applied',
    }, { onConflict: 'user_id,job_id' })

    setApplied(true)
    setSaving(false)
  }

  if (loading) return (
    <div className="p-7 max-w-2xl space-y-3">
      <Skeleton className="h-8 w-48 rounded-lg" />
      <Skeleton className="h-4 w-full rounded" />
      <Skeleton className="h-4 w-3/4 rounded" />
    </div>
  )

  if (!job) return (
    <div className="p-7 text-center text-muted">
      <div className="text-4xl mb-4">🔍</div>
      <div>Job not found. <Link href="/dashboard/jobs" className="text-accent">Browse all jobs →</Link></div>
    </div>
  )

  const playbook = getPlaybook(job.company) ?? GENERIC_PLAYBOOK

  return (
    <div className="p-7 max-w-2xl">
      {/* Back */}
      <Link href="/dashboard" className="text-sm flex items-center gap-1 mb-6 text-muted transition-colors">
        ← Back to matches
      </Link>

      {/* Job header */}
      <div className="mb-6">
        <h1 className="flex items-center gap-2 font-[family-name:var(--font-fraunces)] text-[32px] font-semibold tracking-[-0.02em] mb-1">
          {job.title}
          {job.is_verified && (
            <span title="Verified directly from the employer's own hiring system, not a secondhand listing"
              className="text-[14px] text-success font-mono">
              ✓
            </span>
          )}
        </h1>
        <div className="text-base mb-3 text-muted">
          {job.company} · {job.location}
          {timeAgo(job.posted_at) && <> · Posted {timeAgo(job.posted_at)}</>}
        </div>
        <div className="flex items-center gap-3 flex-wrap mb-2">
          {job.pay_display && (
            <span className="font-mono text-base font-medium text-accent">{job.pay_display}</span>
          )}
          <Chip size="sm" color="success">{job.min_age}+</Chip>
          {job.weekly_hours && <Chip size="sm">{job.weekly_hours}</Chip>}
          {job.tags.slice(0, 3).map(t => (
            <Chip key={t} size="sm">{t}</Chip>
          ))}
        </div>
        {formatDeadline(job.application_deadline) && (
          <div className="text-xs text-muted">
            Applications close {formatDeadline(job.application_deadline)}
          </div>
        )}
        {job.url_last_checked_at && (
          <div className="text-xs mt-1 text-muted/60">
            Link verified {timeAgo(job.url_last_checked_at) ?? 'recently'}
          </div>
        )}
      </div>

      {/* CTA */}
      <div className="flex gap-3 mb-8 flex-wrap">
        <a href={job.apply_url} target="_blank" rel="noopener noreferrer" className={buttonVariants()}>
          Apply now ↗
        </a>
        <Button variant={applied ? 'secondary' : 'outline'} onPress={markApplied} isDisabled={applied || saving} isPending={saving}>
          {applied ? '✓ Applied' : 'Mark as applied'}
        </Button>
        <Link href={`/dashboard/interview?jobId=${id}`} className={buttonVariants({ variant: 'outline' })}>
          🎤 Prep for this interview
        </Link>
      </div>

      {applied && (
        <div className="mb-6 px-4 py-3 rounded-xl text-sm bg-success-soft text-success-soft-foreground border border-success/25">
          Logged! We'll remind you to follow up in 3 days. Check <Link href="/dashboard/applied" className="underline">Applications</Link>.
        </div>
      )}

      {/* Playbook */}
      <Card variant="default" className="p-7">
        <div className="font-mono text-xs uppercase tracking-widest mb-5 text-accent">
          How to get hired at {playbook.employer}
        </div>

        <div className="mb-6">
          <div className="text-xs font-mono uppercase tracking-wider mb-3 text-muted">Steps</div>
          <ol className="flex flex-col gap-3">
            {playbook.how.map((step, i) => (
              <li key={i} className="flex gap-3 text-sm leading-relaxed text-foreground">
                <span className="font-mono text-xs mt-0.5 flex-shrink-0 w-5 h-5 rounded-full flex items-center justify-center bg-accent-soft text-accent-soft-foreground border border-accent/25">
                  {i + 1}
                </span>
                {step}
              </li>
            ))}
          </ol>
        </div>

        <div className="mb-6 p-4 rounded-xl bg-accent-soft border border-accent/25">
          <div className="text-xs font-mono uppercase tracking-wider mb-2 text-accent">What to say</div>
          <p className="text-sm leading-relaxed italic text-foreground">{playbook.what_to_say}</p>
        </div>

        <div className="grid grid-cols-2 gap-4 mb-5">
          <div>
            <div className="text-xs font-mono uppercase tracking-wider mb-2 text-muted">Timing</div>
            <p className="text-sm leading-relaxed text-foreground">{playbook.timing}</p>
          </div>
          <div>
            <div className="text-xs font-mono uppercase tracking-wider mb-2 text-muted">What to wear</div>
            <p className="text-sm leading-relaxed text-foreground">{playbook.dress}</p>
          </div>
        </div>

        {playbook.avoid.length > 0 && (
          <div>
            <div className="text-xs font-mono uppercase tracking-wider mb-2 text-muted">Common mistakes to avoid</div>
            <ul className="flex flex-col gap-1.5">
              {playbook.avoid.map((a, i) => (
                <li key={i} className="text-sm flex gap-2 text-muted">
                  <span className="text-danger">✕</span> {a}
                </li>
              ))}
            </ul>
          </div>
        )}
      </Card>
    </div>
  )
}
