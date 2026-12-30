import Link from 'next/link'
import { Button } from '@/components/ui/button'

export default function NotFound() {
  return (
    <main
      id="main-content"
      className="min-h-[100dvh] bg-background text-foreground flex items-center justify-center px-5 py-12"
    >
      <div className="w-full max-w-sm text-center space-y-4">
        <p className="text-[13px] text-muted-foreground tabular-nums">404</p>
        <h1 className="text-[28px] font-semibold leading-[1.2] tracking-[-0.04em]">
          page not found
        </h1>
        <p className="text-[15px] leading-[1.45] text-muted-foreground">
          This page does not exist.
        </p>
        <div className="pt-2">
          <Button
            asChild
            className="min-h-[44px] px-5 rounded-[10px] bg-primary text-primary-foreground hover:bg-primary/90 text-[15px] font-medium transition-colors duration-150"
          >
            <Link href="/">go home</Link>
          </Button>
        </div>
      </div>
    </main>
  )
}
