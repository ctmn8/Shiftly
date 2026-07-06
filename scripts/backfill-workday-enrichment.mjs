// One-time sweep: the pay/weekly-hours/deadline detail-page enrichment and
// the Nominatim geocoding were both added after most existing Workday rows
// were already inserted, so those fields sit null on everything scraped
// before the feature existed. Nightly enrichment only ever touches jobs that
// are new *that run* (see scrape-workday.mjs), so without this script those
// older rows would stay incomplete forever. Run manually — not part of the
// nightly cron.
import { createClient } from '@supabase/supabase-js'
import { readFileSync } from 'node:fs'
import { fetchWorkdayJobDetail, geocodeLocation } from './lib/vendor-fetchers.mjs'

const env = Object.fromEntries(
  readFileSync(new URL('../.env.local', import.meta.url), 'utf-8')
    .split('\n').filter(l => l.includes('=') && !l.startsWith('#'))
    .map(l => { const i = l.indexOf('='); return [l.slice(0, i).trim(), l.slice(i + 1).trim()] })
)
const supabase = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY)

const WORKDAY_URL_PATTERN = /^https:\/\/([^.]+)\.([^.]+)\.myworkdayjobs\.com\/([^/]+)(\/.*)$/

const { data: jobs, error } = await supabase
  .from('jobs')
  .select('id, apply_url, location, pay_display, weekly_hours, application_deadline, lat, lng')
  .eq('source', 'workday')
  .or('weekly_hours.is.null,application_deadline.is.null,lat.is.null')

if (error) { console.error('Query error:', error.message); process.exit(1) }
console.log(`Found ${jobs.length} Workday job(s) needing backfill`)

const DETAIL_BATCH_SIZE = 10
let detailUpdated = 0
for (let i = 0; i < jobs.length; i += DETAIL_BATCH_SIZE) {
  const batch = jobs.slice(i, i + DETAIL_BATCH_SIZE)
  const results = await Promise.allSettled(batch.map(async job => {
    const m = job.apply_url.match(WORKDAY_URL_PATTERN)
    if (!m) return null
    const [, tenant, wdVersion, site, externalPath] = m
    const detail = await fetchWorkdayJobDetail({ tenant, wdVersion, site, externalPath })
    return { job, detail }
  }))

  for (const r of results) {
    if (r.status !== 'fulfilled' || !r.value?.detail) continue
    const { job, detail } = r.value
    const update = {}
    if (job.weekly_hours == null && detail.weekly_hours) update.weekly_hours = detail.weekly_hours
    if (job.application_deadline == null && detail.application_deadline) update.application_deadline = detail.application_deadline
    if (job.pay_display == null && detail.pay_display) {
      update.pay_display = detail.pay_display
      update.pay_min = detail.pay_min
      update.pay_max = detail.pay_max
    }
    if (Object.keys(update).length === 0) continue
    const { error: updErr } = await supabase.from('jobs').update(update).eq('id', job.id)
    if (!updErr) detailUpdated++
  }
  console.log(`  Detail batch ${i / DETAIL_BATCH_SIZE + 1}/${Math.ceil(jobs.length / DETAIL_BATCH_SIZE)} done`)
}
console.log(`Detail-page enrichment: updated ${detailUpdated}/${jobs.length}`)

// Geocoding — sequential, 1 req/sec per Nominatim's usage policy.
const needsGeocode = jobs.filter(j => j.lat == null || j.lng == null)
console.log(`Geocoding ${needsGeocode.length} location(s)...`)
let geocoded = 0
const alreadyQueried = new Set()
for (const job of needsGeocode) {
  const isNewLookup = !alreadyQueried.has(job.location)
  alreadyQueried.add(job.location)
  const { lat, lng } = await geocodeLocation(job.location)
  if (lat != null && lng != null) {
    const { error: updErr } = await supabase.from('jobs').update({ lat, lng }).eq('id', job.id)
    if (!updErr) geocoded++
  }
  if (isNewLookup) await new Promise(r => setTimeout(r, 1100))
}
console.log(`Geocoding: updated ${geocoded}/${needsGeocode.length}`)
