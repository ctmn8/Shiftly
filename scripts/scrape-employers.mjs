// Employer career page scraper — runs in GitHub Actions with real Playwright browser
// Two-hop scrape (see scripts/lib/two-hop-scraper.mjs): follows job-detail links
// instead of trusting the search/listing page to carry structured data.

import { chromium } from 'playwright'
import { createClient } from '@supabase/supabase-js'
import { scrapeEmployerTwoHop } from './lib/two-hop-scraper.mjs'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
)

const EMPLOYERS = [
  // Target, CVS Health, Home Depot, and King Soopers are covered by
  // scripts/scrape-workday.mjs, which hits their real ATS APIs directly
  // instead of scraping rendered HTML — no need to duplicate the attempt here.
  //
  // Dutch Bros' URL below is the real search page (found by watching a
  // browser click "Search Open Roles" from the homepage — the old URL just
  // redirected back to the homepage). It's still confirmed to return 0 job
  // links: Dutch Bros runs on Phenom People, and Phenom's job search is
  // interactive-JS-only (typing a location, waiting for autocomplete,
  // clicking a suggestion) — a plain page load never fires the search that
  // populates results, so there's nothing for the link scanner to find yet.
  // Fixing this employer for real needs per-vendor interaction logic, not
  // just a corrected URL.
  { company: "Dutch Bros Coffee",  url: 'https://careers.dutchbros.com/us/en/search-results?location=Colorado+Springs%2C+CO' },
  { company: "Walmart",            url: 'https://careers.walmart.com/results?q=&l=Colorado+Springs%2C+CO&radius=25mi&partTime=true' },
  { company: "McDonald's",         url: 'https://www.mcdonalds.com/us/en-us/careers.html' },
  { company: "Chick-fil-A",        url: 'https://www.chick-fil-a.com/careers/restaurant-careers', timeout: 35000 },
  { company: "Starbucks",          url: 'https://www.starbucks.com/careers/find-a-job/' },
  { company: "Chipotle",           url: 'https://jobs.chipotle.com/search/jobs?location=Colorado+Springs%2C+CO' },
  // Raising Cane's dropped: confirmed hard 403 Akamai bot-block on every
  // request (verified with a real headless browser, not just curl) —
  // deliberate anti-scraping, not a broken URL to fix.
  { company: "Five Guys",          url: 'https://jobs.fiveguys.com/search/jobs?location=Colorado+Springs%2C+CO', timeout: 35000 },
  { company: "Hobby Lobby",        url: 'https://www.hobbylobby.com/careers' },
  // PetSmart's real candidate site (careers-petsmart.icims.com, confirmed by
  // reading its actual page source — the old jobs.petsmart.com URL was wrong
  // entirely). Still confirmed to return 0 job links: the ?searchKeyword=
  // query param doesn't trigger a real search on iCIMS's side — loading it
  // shows the bare site shell, no results and no "0 results" message either.
  // Same class of problem as Dutch Bros above.
  { company: "PetSmart",           url: 'https://careers-petsmart.icims.com/jobs/search?ss=1&searchKeyword=Colorado+Springs' },
  { company: "AMC Theaters",       url: 'https://careers.amctheatres.com/jobs?location=Colorado+Springs%2C+CO' },
  { company: "Cheyenne Mtn Zoo",   url: 'https://www.cmzoo.org/careers/' },
  { company: "Apogee Rocketry",    url: 'https://www.apogeerockets.com/about/employment' },
  { company: "The Broadmoor",      url: 'https://www.broadmoor.com/careers' },
  { company: "Panera Bread",       url: 'https://jobs.panerabread.com/search-jobs?location=Colorado+Springs%2C+CO' },
  { company: "Five Below",         url: 'https://careers.fivebelow.com/search-jobs?location=Colorado+Springs%2C+CO' },
  { company: "GameStop",           url: 'https://jobs.gamestop.com/jobs?location=Colorado+Springs%2C+CO' },
  { company: "Dollar Tree",        url: 'https://careers.dollartree.com/job-search-results/?location=Colorado+Springs%2C+CO' },
  { company: "Sprouts",            url: 'https://careers.sprouts.com/jobs?location=Colorado+Springs%2C+CO' },
  { company: "Great Wolf Lodge",   url: 'https://jobs.greatwolf.com/search-jobs?location=Colorado+Springs%2C+CO' },
  { company: "Life Time",          url: 'https://jobs.lifetime.life/search-jobs?location=Colorado+Springs%2C+CO' },
]

async function main() {
  console.log('Starting two-hop employer scraper with Playwright...')

  const browser = await chromium.launch({
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
  })

  const allJobs = []
  for (const employer of EMPLOYERS) {
    const jobs = await scrapeEmployerTwoHop(browser, { ...employer, sourcePrefix: 'scrape' })
    allJobs.push(...jobs)
  }

  await browser.close()
  console.log(`\nTotal scraped: ${allJobs.length} jobs`)

  if (allJobs.length === 0) {
    console.log('No jobs to insert')
    return
  }

  const sourceIds = allJobs.map(j => j.source_id)
  const { data: existing } = await supabase.from('jobs').select('source_id').in('source_id', sourceIds)
  const existingSet = new Set((existing || []).map(r => r.source_id))
  const newJobs = allJobs.filter(j => !existingSet.has(j.source_id))

  console.log(`New jobs after dedup: ${newJobs.length}`)

  if (newJobs.length > 0) {
    const { error } = await supabase.from('jobs').insert(newJobs)
    if (error) console.error('Insert error:', error.message)
    else console.log(`✓ Inserted ${newJobs.length} jobs from employer scraper`)
  }
}

main().catch(err => { console.error(err); process.exit(1) })
