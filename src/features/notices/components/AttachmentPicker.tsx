import { FileText, Paperclip, X } from 'lucide-react'
import { useRef } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { ATTACHMENT_TYPES, MAX_ATTACHMENT_BYTES } from '../schemas'

function fileSize(bytes: number) {
  return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`
}

/** Local file selection, validated before upload (PDF or image, max 10 MB). */
export function AttachmentPicker({ files, onChange, disabled }: { files: File[]; onChange: (files: File[]) => void; disabled?: boolean }) {
  const input = useRef<HTMLInputElement>(null)
  const add = (list: FileList | null) => {
    if (!list) return
    const accepted: File[] = []
    for (const f of Array.from(list)) {
      if (!ATTACHMENT_TYPES.includes(f.type)) toast.error(`${f.name}: attach a PDF, JPEG, PNG or WebP file.`)
      else if (f.size > MAX_ATTACHMENT_BYTES) toast.error(`${f.name} is larger than 10 MB.`)
      else accepted.push(f)
    }
    onChange([...files, ...accepted])
  }
  return (
    <div className="space-y-2">
      {files.length > 0 && (
        <ul className="space-y-1.5">
          {files.map((f, i) => (
            <li key={`${f.name}-${i}`} className="flex items-center gap-2 rounded-md border border-border px-3 py-2 text-sm">
              <FileText className="size-4 text-muted-foreground" />
              <span className="min-w-0 flex-1 truncate text-heading">{f.name}</span>
              <span className="text-xs text-muted-foreground">{fileSize(f.size)}</span>
              <button type="button" onClick={() => onChange(files.filter((_, j) => j !== i))} className="rounded p-0.5 text-muted-foreground hover:text-danger" aria-label={`Remove ${f.name}`}>
                <X className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <input ref={input} type="file" multiple accept={ATTACHMENT_TYPES.join(',')} className="sr-only" onChange={(e) => { add(e.target.files); e.target.value = '' }} />
      <Button variant="outline" size="sm" onClick={() => input.current?.click()} disabled={disabled}>
        <Paperclip /> Add attachment
      </Button>
      <p className="text-xs text-muted-foreground">PDF or image, up to 10 MB each.</p>
    </div>
  )
}
