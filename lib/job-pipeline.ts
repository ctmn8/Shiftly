// Shared tail of the job ingestion pipeline: dedup -> classify -> tag -> insert.
// Each cron route builds its own normalized array from its own subset of
// sources (so one slow source can't block the others — see app/api/cron*/route.ts),
// then hands off to insertNormalizedJobs to finish the job.

import { supabaseAdmin } from '@/lib/supabase-admin'
import { classifyJobs, detectFlags } from '@/lib/groq'

export interface NormalizedJob {
  title: string
  company: string
  description: string
  location: string
  apply_url: string
  pay_min: number | null
  pay_max: number | null
  pay_display: string | null
  lat: number | null
  lng: number | null
  source: string
  source_id: string
  min_age?: number
  tags?: string[]
  job_type?: 'in-person' | 'remote' | 'internship'
  posted_at?: string | null
  weekly_hours?: string | null
  application_deadline?: string | null
}

// Loose match key for cross-source dedup: lowercase, strip punctuation, drop
// filler words a store-number or location suffix tends to add. Two rows
// like "Cashier" @ "Target" (from direct Workday scrape) and "Cashier -
// Store #2189" @ "Target Corporation" (from Google Jobs) should collapse to
// the same key even though their raw strings differ.
//
// Also folds in a rough locality (first comma-delimited segment of the
// location string, e.g. "9670 Prominent PT" or "Manitou Springs"). Now that
// direct-API jobs carry real street addresses/suburb names instead of a
// flattened "Colorado Springs, CO" for every row, a large employer with
// multiple real COS-area locations (Target's north-side store vs. its
// south-side store) needs the locality in the key too — otherwise two
// genuinely different "Cashier" @ "Target" openings at different stores
// would incorrectly collapse into a single loose-match key and one of them
// would get silently dropped as a "duplicate" of the other.
function looseKey(title: string, company: string, location?: string): string {
  const clean = (s: string) => s
    .toLowerCase()
    .replace(/store\s*#?\d+/g, '')
    .replace(/\b(inc|llc|corp|corporation|co)\b\.?/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
  const locality = clean((location ?? '').split(',')[0] ?? '')
  return `${clean(company)}|${clean(title)}|${locality}`
}

// Sources that hit an employer's own ATS API directly — these are the
// authoritative version of a listing (real apply URL straight to the
// employer, verified location). Aggregator sources scrape the same
// employer's posting secondhand through Indeed/LinkedIn/Google and often
// duplicate it. When both exist for the same company+title, keep the
// direct-API one and skip inserting the aggregator's copy.
const DIRECT_API_SOURCES = ['workday', 'phenom-people', 'lever', 'oracle-recruiting-cloud', 'greenhouse', 'smartrecruiters']

export async function insertNormalizedJobs(normalized: NormalizedJob[], log: string[]): Promise<number> {
  if (normalized.length === 0) return 0

  // Dedup against existing rows
  const sourceIds = normalized.map(j => j.source_id)
  const { data: existing } = await supabaseAdmin.from('jobs').select('source_id').in('source_id', sourceIds)
  const existingIds = new Set((existing ?? []).map(r => r.source_id))
  let newJobs = normalized.filter(j => !existingIds.has(j.source_id))
  log.push(`New jobs after dedup: ${newJobs.length}`)

  if (newJobs.length === 0) return 0

  // Cross-source dedup: if a direct-API integration already has this exact
  // company+title, this aggregator-sourced row is very likely the same real
  // posting seen secondhand — skip it rather than show the teen two cards
  // for one job.
  if (newJobs.length > 0) {
    const { data: directApiJobs } = await supabaseAdmin
      .from('jobs')
      .select('title, company, location')
      .in('source', DIRECT_API_SOURCES)
    const directApiKeys = new Set((directApiJobs ?? []).map(j => looseKey(j.title, j.company, j.location)))
    const beforeCrossDedup = newJobs.length
    newJobs = newJobs.filter(j => !directApiKeys.has(looseKey(j.title, j.company, j.location)))
    const skipped = beforeCrossDedup - newJobs.length
    if (skipped > 0) log.push(`Skipped ${skipped} job(s) already covered by a direct-API integration`)
  }

  if (newJobs.length === 0) return 0

  // Remote/internship jobs are pre-approved by source; everything else goes through Groq
  const preApproved = newJobs.filter(j => j.job_type === 'remote' || j.job_type === 'internship')
  const needsClassification = newJobs.filter(j => j.job_type !== 'remote' && j.job_type !== 'internship')

  // Classification rotates across Groq + Mistral + OpenRouter so no single
  // provider's daily quota gets exhausted. Cap scales with configured providers
  // (3 batches × N providers). Remainder retries naturally next cron run.
  log.push(`Classifying... (${needsClassification.length} candidates)`)
  const classifications = await classifyJobs(
    needsClassification.map(j => ({ title: j.title, company: j.company, description: j.description, pay_display: j.pay_display })),
    log
  )

  const toInsert = [
    ...preApproved,
    ...needsClassification
      .map((j, i) => ({ ...j, ...classifications[i] }))
      .filter((j: any) => j.teen_appropriate),
  ]
  log.push(`Teen-appropriate: ${toInsert.length}`)

  // Supabase batch inserts are all-or-nothing — one row missing a required
  // field (e.g. a source mapping bug returning company: null) throws a
  // NOT NULL violation and silently discards every other good row in the
  // batch too. Filter out malformed rows before insert instead of betting
  // every source's mapping is always correct.
  const validToInsert = toInsert.filter((j: any) =>
    j.title && String(j.title).trim() && j.company && String(j.company).trim() &&
    j.apply_url && String(j.apply_url).trim() && j.source_id && String(j.source_id).trim()
  )
  const droppedCount = toInsert.length - validToInsert.length
  if (droppedCount > 0) {
    log.push(`Dropped ${droppedCount} malformed job(s) missing title/company/apply_url/source_id`)
  }

  if (validToInsert.length > 0) {
    const { error } = await supabaseAdmin.from('jobs').insert(
      validToInsert.map((j: any) => ({
        title: j.title,
        company: j.company,
        // Some sources don't capture a real description. A job with no
        // description shows as a blank card to the teen reading it —
        // always fall back to a short, honest line instead of leaving it empty.
        description: j.description && j.description.trim().length > 10
          ? j.description
          : `${j.title} at ${j.company} in Colorado Springs. Click apply to see full details on the employer's site.`,
        location: j.location,
        apply_url: j.apply_url,
        pay_min: j.pay_min,
        pay_max: j.pay_max,
        pay_display: j.pay_display,
        lat: j.lat,
        lng: j.lng,
        min_age: j.min_age ?? 16,
        tags: (() => {
          const base: string[] = j.tags ?? []
          const flags = detectFlags(j.title, j.description ?? '')
          if (flags.commission_pay) base.push('commission-pay')
          if (flags.vehicle_needed) base.push('vehicle-needed')
          if (flags.license_needed) base.push('license-needed')
          if (flags.physical_labor) base.push('physical')
          if (flags.night_shift) base.push('night-shift')
          if (flags.requires_18) base.push('requires-18')
          if (flags.exp_preferred) base.push('exp-preferred')
          return [...new Set(base)]
        })(),
        source: j.source,
        source_id: j.source_id,
        job_type: j.job_type ?? 'in-person',
        posted_at: j.posted_at ?? null,
        weekly_hours: j.weekly_hours ?? null,
        application_deadline: j.application_deadline ?? null,
        // Aggregator sources scrape a listing secondhand through Indeed/
        // LinkedIn/Google, not the employer's own system directly — never
        // verified the way a direct-API job is (see is_verified: true in
        // scripts/lib/vendor-fetchers.mjs for the ATS-integration side).
        is_verified: false,
      }))
    )
    if (error) throw error
  }

  return validToInsert.length
}
