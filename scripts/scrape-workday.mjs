// Nightly job pull across every verified ATS integration (Workday, Phenom
// People, Lever, Greenhouse, SmartRecruiters, Oracle Recruiting Cloud).
//
// Employer list lives in scripts/lib/employer-registry.json, not hardcoded
// here — scripts/discover-employers.mjs runs periodically, mines real
// employer names from the aggregator sources already flowing into the jobs
// table, auto-tests each one against every vendor below, and appends any
// that verify with real Colorado Springs postings straight into that
// registry file. This script just reads whatever's in it. That's what makes
// the employer list grow over time without someone hand-curating candidate
// names — see discover-employers.mjs for the how.

import { createClient } from '@supabase/supabase-js'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import {
  fetchWorkdayJobs, fetchLeverJobs, fetchPhenomJobs,
  fetchGreenhouseJobs, fetchSmartRecruitersJobs, fetchKrogerJobs,
  fetchWorkdayJobDetail, geocodeLocation,
} from './lib/vendor-fetchers.mjs'

const __dirname = dirname(fileURLToPath(import.meta.url))
const registry = JSON.parse(readFileSync(join(__dirname, 'lib/employer-registry.json'), 'utf-8'))

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
)

// Prefix each vendor uses in its source_id (see vendor-fetchers.mjs) —
// needed to scope stale-job cleanup to exactly one employer's rows, so
// cleaning up Target's listing can never touch CVS's just because both are
// source: 'workday'.
function sourceIdPrefix(sourceType, config) {
  switch (sourceType) {
    case 'workday': return `workday-${config.tenant}-`
    case 'phenom': return `phenom-${config.domain}-`
    case 'lever': return `lever-${config.slug}-`
    case 'greenhouse': return `greenhouse-${config.slug}-`
    case 'smartrecruiters': return `smartrecruiters-${config.slug}-`
  }
}

async function main() {
  console.log('Fetching jobs from verified ATS APIs...')
  console.log(`Registry: ${registry.workday.length} Workday, ${registry.phenom.length} Phenom, ${registry.lever.length} Lever, ${registry.greenhouse.length} Greenhouse, ${registry.smartrecruiters.length} SmartRecruiters`)

  const jobs = [
    ...registry.workday.map(e => ({ ...e, sourceType: 'workday', fetcher: fetchWorkdayJobs })),
    ...registry.phenom.map(e => ({ ...e, sourceType: 'phenom', fetcher: fetchPhenomJobs })),
    ...registry.lever.map(e => ({ ...e, sourceType: 'lever', fetcher: fetchLeverJobs })),
    ...registry.greenhouse.map(e => ({ ...e, sourceType: 'greenhouse', fetcher: fetchGreenhouseJobs })),
    ...registry.smartrecruiters.map(e => ({ ...e, sourceType: 'smartrecruiters', fetcher: fetchSmartRecruitersJobs })),
  ]

  // Track per-employer outcome so stale-job cleanup only runs for employers
  // whose fetch actually succeeded this run. Nordstrom Rack and Whole Foods
  // have both hit transient HTTP 500/502s all session — if we cleaned up
  // "missing" jobs on every run regardless of fetch success, a single flaky
  // response would wipe out real, still-live postings just because the
  // vendor's server hiccuped tonight, not because the job was actually filled.
  const employerOutcomes = []

  const settled = await Promise.allSettled([
    ...jobs.map(async ({ fetcher, company, sourceType, ...config }) => {
      const r = await fetcher({ company, ...config })
      if (!r.ok) console.log(`  ${company}: HTTP ${r.status ?? '?'} ${r.error ?? ''}`.trim())
      else console.log(`  ${company}: ${r.results.length}/${r.nationwideCount ?? '?'} COS jobs`)
      employerOutcomes.push({ company, ok: r.ok, prefix: sourceIdPrefix(sourceType, config), source: sourceType === 'phenom' ? 'phenom-people' : sourceType, sourceIds: r.results.map(j => j.source_id), error: r.error ?? (r.status ? `HTTP ${r.status}` : null) })
      return r.results
    }),
    (async () => {
      const r = await fetchKrogerJobs()
      if (!r.ok) console.log(`  King Soopers: HTTP ${r.status ?? '?'} ${r.error ?? ''}`.trim())
      else console.log(`  King Soopers: ${r.results.length}/${r.nationwideCount ?? '?'} COS jobs (${r.total ?? '?'} total nationwide)`)
      employerOutcomes.push({ company: 'King Soopers', ok: r.ok, prefix: 'orc-kroger-', source: 'oracle-recruiting-cloud', sourceIds: r.results.map(j => j.source_id), error: r.error ?? (r.status ? `HTTP ${r.status}` : null) })
      return r.results
    })(),
  ])

  const allJobs = settled.flatMap(r => r.status === 'fulfilled' ? r.value : [])
  console.log(`\nTotal COS jobs: ${allJobs.length}`)

  if (allJobs.length > 0) {
    const sourceIds = allJobs.map(j => j.source_id)
    const { data: existing } = await supabase.from('jobs').select('source_id').in('source_id', sourceIds)
    const existingSet = new Set((existing ?? []).map(r => r.source_id))
    const newJobs = allJobs.filter(j => !existingSet.has(j.source_id))

    console.log(`New after dedup: ${newJobs.length}`)

    if (newJobs.length > 0) {
      // Enrich only genuinely new jobs with a per-job detail-page fetch —
      // real pay range + fuller description. Workday's search-level
      // response has zero salary fields at all (verified directly), so
      // every job was inserting pay_min/pay_max/pay_display as null
      // regardless of whether the employer actually publishes one. Scoped
      // to new jobs only so this doesn't add ~180 extra HTTP requests to
      // every single nightly run — already-known jobs keep whatever they
      // were enriched with the night they were first inserted.
      const workdayNewJobs = newJobs.filter(j => j._workdayMeta)
      if (workdayNewJobs.length > 0) {
        console.log(`Enriching ${workdayNewJobs.length} new Workday job(s) with pay/description detail...`)
        const enrichments = await Promise.allSettled(
          workdayNewJobs.map(j => fetchWorkdayJobDetail(j._workdayMeta))
        )
        workdayNewJobs.forEach((j, i) => {
          const r = enrichments[i]
          if (r.status === 'fulfilled' && r.value) {
            if (r.value.description) j.description = r.value.description
            j.pay_min = r.value.pay_min
            j.pay_max = r.value.pay_max
            j.pay_display = r.value.pay_display
            j.weekly_hours = r.value.weekly_hours
            j.application_deadline = r.value.application_deadline
          }
        })
        const withPay = workdayNewJobs.filter(j => j.pay_display).length
        console.log(`  Found real pay data for ${withPay}/${workdayNewJobs.length}`)

        // Workday never returns coordinates (unlike Phenom/Kroger), so
        // distance_miles never rendered for these jobs even with a real
        // street address captured. Geocode sequentially — Nominatim's free
        // tier caps at 1 request/sec — and cache by location string since
        // many new jobs share the same store address.
        console.log(`Geocoding ${workdayNewJobs.length} new Workday job location(s)...`)
        let geocoded = 0
        const alreadyQueried = new Set()
        for (const j of workdayNewJobs) {
          if (j.lat != null && j.lng != null) continue
          const isNewLookup = !alreadyQueried.has(j.location)
          alreadyQueried.add(j.location)
          const { lat, lng } = await geocodeLocation(j.location)
          if (lat != null && lng != null) {
            j.lat = lat
            j.lng = lng
            geocoded++
          }
          if (isNewLookup) await new Promise(r => setTimeout(r, 1100))
        }
        console.log(`  Geocoded ${geocoded}/${workdayNewJobs.length} locations`)
      }

      // Strip the transient enrichment metadata — not a real DB column.
      const toInsert = newJobs.map(({ _workdayMeta, ...j }) => j)

      const { error } = await supabase.from('jobs').insert(toInsert)
      if (error) console.error('Insert error:', error.message)
      else console.log(`✓ Inserted ${toInsert.length} jobs`)
    }
  }

  // Stale-job cleanup: for each employer whose fetch succeeded this run,
  // delete any DB row under that employer's exact source_id prefix that
  // ISN'T in today's live result set — it's been filled or taken down.
  // Skipped entirely for employers whose fetch failed (see comment above).
  console.log('\nCleaning up stale postings...')
  let totalRemoved = 0
  for (const outcome of employerOutcomes) {
    if (!outcome.ok) continue
    const { data: existingForEmployer } = await supabase
      .from('jobs')
      .select('id, source_id')
      .eq('source', outcome.source)
      .like('source_id', `${outcome.prefix}%`)
    const liveSet = new Set(outcome.sourceIds)
    const staleIds = (existingForEmployer ?? [])
      .filter(row => !liveSet.has(row.source_id))
      .map(row => row.id)
    if (staleIds.length > 0) {
      const { error } = await supabase.from('jobs').delete().in('id', staleIds)
      if (error) console.log(`  ${outcome.company}: cleanup error - ${error.message}`)
      else { console.log(`  ${outcome.company}: removed ${staleIds.length} stale posting(s)`); totalRemoved += staleIds.length }
    }
  }
  console.log(`Total stale postings removed: ${totalRemoved}`)

  // Health tracking: Nordstrom Rack and Whole Foods have both failed
  // intermittently all session with no signal anywhere that they need a
  // look — a genuinely broken integration (tenant migrated, API changed
  // shape, etc.) would fail silently forever otherwise, indistinguishable
  // in the logs from an ordinary one-off network blip. Track a consecutive-
  // failure streak per employer; a single bad night stays quiet, but a
  // real pattern gets flagged loudly enough to actually notice.
  console.log('\nChecking employer health...')
  const FAILURE_STREAK_WARNING_THRESHOLD = 3
  for (const outcome of employerOutcomes) {
    const { data: existingHealth } = await supabase
      .from('employer_health')
      .select('consecutive_failures')
      .eq('company', outcome.company)
      .maybeSingle()

    const priorStreak = existingHealth?.consecutive_failures ?? 0
    const newStreak = outcome.ok ? 0 : priorStreak + 1

    await supabase.from('employer_health').upsert({
      company: outcome.company,
      source: outcome.source,
      consecutive_failures: newStreak,
      last_run_ok: outcome.ok,
      last_success_at: outcome.ok ? new Date().toISOString() : undefined,
      last_checked_at: new Date().toISOString(),
      last_error: outcome.ok ? null : (outcome.error ?? 'unknown error'),
    }, { onConflict: 'company' })

    if (newStreak >= FAILURE_STREAK_WARNING_THRESHOLD) {
      console.log(`  ⚠ ${outcome.company}: failed ${newStreak} runs in a row — worth checking whether the integration actually broke`)
    }
  }
}

main().catch(err => { console.error(err); process.exit(1) })
