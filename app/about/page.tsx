import Aurora from '@/components/Aurora'
import Link from 'next/link'
import { buttonVariants } from '@heroui/react'

export const metadata = { title: 'About — Shiftly' }

export default function About() {
  return (
    <>
      <Aurora />
      <main className="relative z-10 min-h-screen">
        <nav className="flex items-center justify-between px-8 py-5 max-w-[900px] mx-auto">
          <Link href="/" className="font-[family-name:var(--font-fraunces)] text-xl font-bold text-foreground">
            Shift<span className="text-accent">ly</span>
          </Link>
          <Link href="/auth/signup" className={buttonVariants({ size: 'sm' })}>
            Get started
          </Link>
        </nav>

        <article className="max-w-[680px] mx-auto px-6 pt-12 pb-24">
          <div className="text-xs font-mono uppercase tracking-widest mb-6 text-accent">Our story</div>
          <h1 className="font-[family-name:var(--font-fraunces)] text-4xl md:text-5xl lg:text-6xl font-semibold tracking-tight leading-[1.1] mb-8 text-foreground">
            Built by a teen,<br /><em className="italic font-light text-accent">for teens.</em>
          </h1>

          <div className="flex flex-col gap-5 text-base leading-relaxed text-muted">
            <p>
              I'm a high schooler in Colorado Springs. All my friends needed jobs — for gas money, for savings, for independence. The problem wasn't that there weren't jobs. It was that nobody knew how to find them or how to actually get hired.
            </p>
            <p>
              We'd search Indeed and get overwhelmed with listings we couldn't apply for. We'd apply to places online and never hear back. We didn't know that you're supposed to follow up in person. We didn't know what to say to a manager. We didn't know that King Soopers prefers you apply online first, but Dutch Bros wants you to just walk in.
            </p>
            <p className="text-foreground">
              That's why I built Shiftly. Every job on here is teen-appropriate, in Colorado Springs, and comes with the exact steps to get hired — not just a link to apply.
            </p>
            <p>
              The AI finds the jobs and matches them to you. The playbooks tell you what to do once you get there. The resume builder turns babysitting and sports into real experience on paper.
            </p>
            <p>
              It's free. It'll stay free. The goal is just to help Colorado Springs teens get their first paycheck.
            </p>
          </div>

          <div className="mt-12 pt-8 border-t border-border">
            <Link href="/auth/signup" className={buttonVariants({ size: 'lg' })}>
              Find your first job →
            </Link>
          </div>
        </article>
      </main>
    </>
  )
}
