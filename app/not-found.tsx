import Link from 'next/link'
import Aurora from '@/components/Aurora'
import { buttonVariants } from '@heroui/react'

export default function NotFound() {
  return (
    <>
      <Aurora />
      <main className="relative z-10 min-h-screen flex flex-col items-center justify-center px-6 text-center">
        <div className="font-[family-name:var(--font-fraunces)] text-8xl font-bold leading-none mb-4 text-accent">
          404
        </div>
        <h1 className="font-[family-name:var(--font-fraunces)] text-3xl font-semibold tracking-tight mb-3 text-foreground">
          Page not found
        </h1>
        <p className="text-base mb-8 max-w-sm text-muted">
          This page doesn't exist. Let's get you back to finding jobs.
        </p>
        <div className="flex gap-3">
          <Link href="/dashboard" className={buttonVariants()}>
            Go to matches →
          </Link>
          <Link href="/" className={buttonVariants({ variant: 'outline' })}>
            Home
          </Link>
        </div>
      </main>
    </>
  )
}
