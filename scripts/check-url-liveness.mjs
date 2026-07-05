// Periodically verifies apply_url still resolves. We only ever check a job
// is real once, at insert time — nothing re-checks weeks later whether the
// link still works. A teen could click "Apply" on a posting that's been
// dead for a month with zero signal it was ever a problem.
//
// Deliberately NOT a full sweep every run: checking every job every night
// is real added load against dozens of third-party sites, and this isn't
// urgent enough to justify that. Instead samples a bounded batch (oldest
// url_last_checked_at first, nulls first since they've never been checked
// at all) so the full set gets cycled through over several nights instead
// of all at once.

import { createClient } from '@supabase/supabase-js'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
)

const BATCH_SIZE = 40
// A link is only removed after failing 2 consecutive checks — a single
// timeout or transient 503 from the employer's own server shouldn't nuke a
// real, still-valid posting. Two failures in a row, spread across separate
// runs, is a much stronger signal the link is actually gone for good.
const FAILURE_THRESHOLD = 2

async function checkUrl(url) {
  try {
    const res = await fetch(url, {
      method: 'HEAD',
      redirect: 'follow',
      signal: AbortSignal.timeout(10000),
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36' },
    })
    // Some employer ATS platforms don't support HEAD (405) — treat that as
    // "couldn't tell," not a failure, and fall back to a real GET before
    // concluding anything.
    if (res.status === 405) {
      const getRes = await fetch(url, { method: 'GET', redirect: 'follow', signal: AbortSignal.timeout(10000) })
      return getRes.status < 400 || getRes.status === 405
    }
    return res.status < 400
  } catch {
    // Network error / timeout — inconclusive, not a confirmed dead link.
    // Treat as "couldn't verify" rather than counting it as a failure.
    return null
  }
}

// Scoped to direct-API sources ONLY. Confirmed the hard way: a first version
// of this script checked every source indiscriminately, and Jooble's
// apply_url (jooble.org/jdp/...) returned a blanket 403 from Cloudflare bot
// protection ("Cf-Mitigated: challenge") regardless of whether the real job
// was still open — flagging 32 genuinely live jobs as "failing" on the very
// first run, which would have deleted every one of them as false dead-links
// two runs later. Direct-API sources don't have this problem: their
// apply_url points straight at the employer's own career site (verified
// all session), not a third-party aggregator's bot-walled redirect page.
const LIVENESS_CHECKABLE_SOURCES = ['workday', 'phenom-people', 'lever', 'oracle-recruiting-cloud', 'greenhouse', 'smartrecruiters']

async function main() {
  console.log('Checking apply_url liveness (direct-API sources only)...')

  const { data: jobs, error } = await supabase
    .from('jobs')
    .select('id, company, title, apply_url, url_check_failures')
    .in('source', LIVENESS_CHECKABLE_SOURCES)
    .order('url_last_checked_at', { ascending: true, nullsFirst: true })
    .limit(BATCH_SIZE)

  if (error) { console.error(error.message); return }
  if (!jobs || jobs.length === 0) { console.log('No jobs to check'); return }

  console.log(`Checking ${jobs.length} job(s)...`)

  let removed = 0, flagged = 0, ok = 0, inconclusive = 0

  for (const job of jobs) {
    if (!job.apply_url) continue
    const isLive = await checkUrl(job.apply_url)

    if (isLive === null) {
      inconclusive++
      await supabase.from('jobs').update({ url_last_checked_at: new Date().toISOString() }).eq('id', job.id)
      continue
    }

    if (isLive) {
      ok++
      await supabase.from('jobs').update({ url_last_checked_at: new Date().toISOString(), url_check_failures: 0 }).eq('id', job.id)
      continue
    }

    const newFailures = (job.url_check_failures ?? 0) + 1
    if (newFailures >= FAILURE_THRESHOLD) {
      const { error: delErr } = await supabase.from('jobs').delete().eq('id', job.id)
      if (!delErr) {
        removed++
        console.log(`  Removed (dead link, ${newFailures} consecutive failures): ${job.title} @ ${job.company}`)
      }
    } else {
      flagged++
      await supabase.from('jobs').update({ url_last_checked_at: new Date().toISOString(), url_check_failures: newFailures }).eq('id', job.id)
      console.log(`  Flagged (1st failure, will recheck next run): ${job.title} @ ${job.company}`)
    }
  }

  console.log(`\nDone. OK: ${ok}, inconclusive: ${inconclusive}, flagged: ${flagged}, removed: ${removed}`)
}

main().catch(err => { console.error(err); process.exit(1) })
