'use client'
import Link from 'next/link'
import { Card, Chip } from '@heroui/react'

interface Job {
  id: string
  title: string
  company: string
  location: string
  pay_display: string | null
  tags: string[]
  apply_url: string
  distance_miles?: number
  explanation?: string
  is_top?: boolean
  is_verified?: boolean
  posted_at?: string | null
}

// "Posted 3 days ago" — same relative-time framing Workday's own postedOn
// text uses, but computed from the real posted_at timestamp so it stays
// accurate on every page view instead of freezing at whatever it said the
// day the job was scraped.
function timeAgo(isoDate: string | null | undefined): string | null {
  if (!isoDate) return null
  const days = Math.floor((Date.now() - new Date(isoDate).getTime()) / 86400000)
  if (days <= 0) return 'Posted today'
  if (days === 1) return 'Posted yesterday'
  if (days < 30) return `Posted ${days}d ago`
  return null // stale enough that a specific day count isn't meaningfully useful
}

const COMPANY_ICONS: Record<string, { bg: string; border: string; color: string; abbr: string }> = {
  'Dutch Bros':     { bg: 'rgba(52,190,120,0.12)',  border: 'rgba(52,190,120,0.25)',  color: '#38BF80', abbr: 'DB' },
  'King Soopers':   { bg: 'rgba(80,140,240,0.12)',  border: 'rgba(80,140,240,0.25)',  color: '#7AABF0', abbr: 'KS' },
  "Chick-fil-A":    { bg: 'rgba(232,160,32,0.12)',  border: 'rgba(232,160,32,0.25)',  color: '#E8A020', abbr: 'CF' },
  'Target':         { bg: 'rgba(220,80,80,0.12)',   border: 'rgba(220,80,80,0.25)',   color: '#E07070', abbr: 'TG' },
  "McDonald's":     { bg: 'rgba(220,140,40,0.12)',  border: 'rgba(220,140,40,0.25)',  color: '#D8922A', abbr: 'MC' },
  'Starbucks':      { bg: 'rgba(52,190,120,0.12)',  border: 'rgba(52,190,120,0.25)',  color: '#38BF80', abbr: 'SB' },
  'Chipotle':       { bg: 'rgba(180,80,40,0.12)',   border: 'rgba(180,80,40,0.25)',   color: '#C86040', abbr: 'CM' },
  'Panera':         { bg: 'rgba(200,160,80,0.12)',  border: 'rgba(200,160,80,0.25)',  color: '#C8A050', abbr: 'PB' },
}

function getCompanyStyle(company: string) {
  for (const [key, val] of Object.entries(COMPANY_ICONS)) {
    if (company.toLowerCase().includes(key.toLowerCase())) return val
  }
  const abbr = company.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase()
  return { bg: 'var(--surface-tertiary)', border: 'var(--border)', color: 'var(--muted)', abbr }
}

const OTHER_TAGS_HIDDEN = ['commission-pay', 'vehicle-needed', 'license-needed', 'night-shift', 'physical', 'remote', 'online', 'work-from-home', 'internship', 'experience', 'resume']

export default function JobCard({ job }: { job: Job }) {
  const icon = getCompanyStyle(job.company)
  const dist = job.distance_miles != null ? `${job.distance_miles.toFixed(1)} mi` : null
  const posted = timeAgo(job.posted_at)

  const CompanyIcon = (
    <div
      className="w-8 h-8 rounded-lg flex items-center justify-center font-mono text-xs font-medium flex-shrink-0"
      style={{ background: icon.bg, border: `1px solid ${icon.border}`, color: icon.color }}
    >
      {icon.abbr}
    </div>
  )

  if (job.is_top) {
    return (
      <Card className="border-l-4 border-l-accent" variant="secondary">
        <Card.Content className="gap-3">
          <div className="text-xs font-mono uppercase tracking-widest text-accent">
            ⬡ Your best match today
          </div>
          <div className="flex items-center gap-3">
            {CompanyIcon}
            <div className="flex-1 min-w-0">
              <div className="font-semibold text-[15px] leading-tight flex items-center gap-1.5 text-foreground">
                {job.title} — {job.company}
                {job.is_verified && (
                  <span title="Verified directly from the employer's own hiring system, not a secondhand listing" className="text-success text-[11px] font-mono">✓</span>
                )}
              </div>
              <div className="text-xs mt-0.5 text-muted">
                {job.location}{dist ? ` · ${dist}` : ''}{posted ? ` · ${posted}` : ''}
              </div>
            </div>
            {job.pay_display && (
              <div className="font-mono text-sm font-medium text-accent flex-shrink-0">
                {job.pay_display}
              </div>
            )}
          </div>
          {job.explanation && (
            <p className="text-sm leading-relaxed text-muted">{job.explanation}</p>
          )}
          <div className="flex items-center gap-2 flex-wrap">
            {job.tags.includes('requires-18')
              ? <Chip size="sm" title="Must be 18 — valid for seniors">🎂 18+</Chip>
              : <Chip size="sm" color="success">16+</Chip>
            }
            {job.tags.includes('exp-preferred') && <Chip size="sm" title="Experience helpful but not required">📋 Exp. helpful</Chip>}
            {job.tags.includes('commission-pay') && <Chip size="sm" title="Pay includes commission">💰 Commission</Chip>}
            {job.tags.includes('vehicle-needed') && <Chip size="sm" title="Reliable transportation helpful">🚗 Car helpful</Chip>}
            {job.tags.includes('license-needed') && <Chip size="sm" title="Driver's license may be needed">🪪 License helpful</Chip>}
            {job.tags.includes('night-shift') && <Chip size="sm" title="Overnight or late night shifts">🌙 Night shift</Chip>}
            {job.tags.filter(t => !OTHER_TAGS_HIDDEN.includes(t)).slice(0, 2).map(t => (
              <Chip key={t} size="sm">{t}</Chip>
            ))}
            <Link href={`/dashboard/jobs/${job.id}`} className="ml-auto text-sm font-medium text-accent hover:text-accent-hover transition-colors">
              How to apply →
            </Link>
          </div>
        </Card.Content>
      </Card>
    )
  }

  return (
    <Card className="flex-row items-center gap-3 px-4 py-3.5 cursor-pointer hover:border-accent/40 transition-colors" variant="default">
      {CompanyIcon}
      <div className="flex-1 min-w-0">
        <div className="text-sm font-medium truncate flex items-center gap-1 text-foreground">
          {job.title}
          {job.is_verified && (
            <span title="Verified directly from the employer's own hiring system" className="text-success text-[10px] flex-shrink-0">✓</span>
          )}
        </div>
        <div className="text-xs truncate text-muted">
          {job.company}{job.location ? ` · ${job.location.split(',')[0]}` : ''}{posted ? ` · ${posted}` : ''}
        </div>
      </div>
      <div className="text-right flex-shrink-0">
        {job.pay_display && <div className="font-mono text-sm font-medium text-accent">{job.pay_display}</div>}
        {dist && <div className="text-xs text-muted">{dist} · 16+</div>}
      </div>
    </Card>
  )
}
