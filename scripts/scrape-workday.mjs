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
} from './lib/vendor-fetchers.mjs'

const __dirname = dirname(fileURLToPath(import.meta.url))
const registry = JSON.parse(readFileSync(join(__dirname, 'lib/employer-registry.json'), 'utf-8'))

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
)

async function main() {
  console.log('Fetching jobs from verified ATS APIs...')
  console.log(`Registry: ${registry.workday.length} Workday, ${registry.phenom.length} Phenom, ${registry.lever.length} Lever, ${registry.greenhouse.length} Greenhouse, ${registry.smartrecruiters.length} SmartRecruiters`)

  const jobs = [
    ...registry.workday.map(e => ({ ...e, fetcher: fetchWorkdayJobs })),
    ...registry.phenom.map(e => ({ ...e, fetcher: fetchPhenomJobs })),
    ...registry.lever.map(e => ({ ...e, fetcher: fetchLeverJobs })),
    ...registry.greenhouse.map(e => ({ ...e, fetcher: fetchGreenhouseJobs })),
    ...registry.smartrecruiters.map(e => ({ ...e, fetcher: fetchSmartRecruitersJobs })),
  ]

  const settled = await Promise.allSettled([
    ...jobs.map(async ({ fetcher, company, ...config }) => {
      const r = await fetcher({ company, ...config })
      if (!r.ok) console.log(`  ${company}: HTTP ${r.status ?? '?'} ${r.error ?? ''}`.trim())
      else console.log(`  ${company}: ${r.results.length}/${r.nationwideCount ?? '?'} COS jobs`)
      return r.results
    }),
    (async () => {
      const r = await fetchKrogerJobs()
      if (!r.ok) console.log(`  King Soopers: HTTP ${r.status ?? '?'} ${r.error ?? ''}`.trim())
      else console.log(`  King Soopers: ${r.results.length}/${r.nationwideCount ?? '?'} COS jobs (${r.total ?? '?'} total nationwide)`)
      return r.results
    })(),
  ])

  const allJobs = settled.flatMap(r => r.status === 'fulfilled' ? r.value : [])
  console.log(`\nTotal COS jobs: ${allJobs.length}`)

  if (allJobs.length === 0) return

  const sourceIds = allJobs.map(j => j.source_id)
  const { data: existing } = await supabase.from('jobs').select('source_id').in('source_id', sourceIds)
  const existingSet = new Set((existing ?? []).map(r => r.source_id))
  const newJobs = allJobs.filter(j => !existingSet.has(j.source_id))

  console.log(`New after dedup: ${newJobs.length}`)

  if (newJobs.length > 0) {
    const { error } = await supabase.from('jobs').insert(newJobs)
    if (error) console.error('Insert error:', error.message)
    else console.log(`✓ Inserted ${newJobs.length} jobs`)
  }
}

main().catch(err => { console.error(err); process.exit(1) })
