import * as React from 'react'
import { cn } from '@/lib/utils'

/** Enkel inbyggd select med shadcn-utseende. */
function NativeSelect({ className, ...props }: React.ComponentProps<'select'>) {
  return (
    <select
      data-slot="select"
      className={cn('h-8 w-full min-w-0 rounded-md border border-input bg-card px-2 text-[13px] shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/40', className)}
      {...props}
    />
  )
}
export { NativeSelect }
