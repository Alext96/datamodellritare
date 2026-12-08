import * as React from 'react'
import { cn } from '@/lib/utils'

function Textarea({ className, ...props }: React.ComponentProps<'textarea'>) {
  return (
    <textarea
      data-slot="textarea"
      spellCheck={false}
      className={cn('w-full min-w-0 resize-y rounded-md border border-input bg-card p-2 font-mono text-[11.5px] leading-[1.4] whitespace-pre shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/40', className)}
      {...props}
    />
  )
}
export { Textarea }
