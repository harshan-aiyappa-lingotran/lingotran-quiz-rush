import { useState, type FormEvent } from 'react'
import { Loader2 } from 'lucide-react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { createPack, updatePack } from '@/data/catalog'
import type { GameMode, GamePack } from '@/data/types'
import { COVER_EMOJIS, DIFFICULTIES, validatePackForm, type FormErrors, type PackForm } from '@/game/content'
import { modeVisual } from '@/game/modes'
import { cn } from '@/lib/utils'
import { FieldError } from './FieldError'

/** Create a new pack, or edit the details of one of the host's own packs. */
type PackDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  modes: GameMode[]
  ownerId: string
  pack?: GamePack | null
  defaultModeId?: string | null
  onSaved?: (packId: string) => void
}

export function PackDialog(props: PackDialogProps) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        {/* Radix unmounts closed content, so the form remounts fresh on every open. */}
        <PackDialogBody key={props.pack?.id ?? 'new'} {...props} />
      </DialogContent>
    </Dialog>
  )
}

function PackDialogBody({ onOpenChange, modes, ownerId, pack, defaultModeId, onSaved }: PackDialogProps) {
  const queryClient = useQueryClient()
  const editing = Boolean(pack)
  const [form, setForm] = useState<PackForm>(() => initial(pack, defaultModeId, modes))
  const [errors, setErrors] = useState<FormErrors>({})

  const save = useMutation({
    mutationFn: async (f: PackForm) => {
      const input = {
        title: f.title.trim(),
        description: f.description.trim(),
        category: f.category.trim(),
        difficulty: f.difficulty,
        cover_emoji: f.cover_emoji.trim() || '🎲',
      }
      if (pack) {
        await updatePack(pack.id, input)
        return pack.id
      }
      const created = await createPack(ownerId, { ...input, mode_id: f.mode_id })
      return created.id
    },
    onSuccess: (id) => {
      toast.success(editing ? 'Pack updated' : 'Pack created — now add some questions!')
      void queryClient.invalidateQueries({ queryKey: ['packs'] })
      void queryClient.invalidateQueries({ queryKey: ['host-dashboard'] })
      onOpenChange(false)
      onSaved?.(id)
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const errs = validatePackForm(form)
    setErrors(errs)
    if (Object.keys(errs).length === 0) save.mutate(form)
  }

  const set = <K extends keyof PackForm>(key: K, value: PackForm[K]) => setForm((f) => ({ ...f, [key]: value }))

  return (
    <>
        <DialogHeader>
          <DialogTitle>{editing ? 'Edit pack details' : 'Create a game pack'}</DialogTitle>
          <DialogDescription>
            {editing ? 'Update how this pack appears in your library.' : 'A pack is a set of questions for one game mode.'}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
          <div className="flex flex-col gap-2">
            <Label htmlFor="pack-mode">Game mode</Label>
            <Select value={form.mode_id} onValueChange={(v) => set('mode_id', v)} disabled={editing}>
              <SelectTrigger id="pack-mode" className="w-full" aria-invalid={Boolean(errors.mode_id)}>
                <SelectValue placeholder="Choose a game mode" />
              </SelectTrigger>
              <SelectContent>
                {modes.map((m) => {
                  const ModeIcon = modeVisual(m.id).icon
                  return (
                    <SelectItem key={m.id} value={m.id}>
                      <ModeIcon className="size-4" aria-hidden /> {m.name}
                    </SelectItem>
                  )
                })}
              </SelectContent>
            </Select>
            {editing && <p className="text-xs text-muted-foreground">A pack's game mode can't change after creation.</p>}
            <FieldError message={errors.mode_id} />
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="pack-title">Title</Label>
            <Input
              id="pack-title"
              value={form.title}
              maxLength={80}
              onChange={(e) => set('title', e.target.value)}
              placeholder="e.g. Friday Team Warm-up"
              aria-invalid={Boolean(errors.title)}
            />
            <FieldError message={errors.title} />
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="pack-description">Description</Label>
            <Textarea
              id="pack-description"
              value={form.description}
              maxLength={280}
              rows={3}
              onChange={(e) => set('description', e.target.value)}
              placeholder="What's this pack about? Who is it for?"
              aria-invalid={Boolean(errors.description)}
            />
            <div className="flex justify-between">
              <FieldError message={errors.description} />
              <span className="ml-auto text-xs text-muted-foreground tabular-nums">{form.description.length}/280</span>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-2">
              <Label htmlFor="pack-category">Category</Label>
              <Input
                id="pack-category"
                value={form.category}
                maxLength={40}
                onChange={(e) => set('category', e.target.value)}
                placeholder="Corporate, Classroom…"
                aria-invalid={Boolean(errors.category)}
              />
              <FieldError message={errors.category} />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="pack-difficulty">Difficulty</Label>
              <Select value={form.difficulty} onValueChange={(v) => set('difficulty', v as PackForm['difficulty'])}>
                <SelectTrigger id="pack-difficulty" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {DIFFICULTIES.map((d) => (
                    <SelectItem key={d} value={d} className="capitalize">
                      {d}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-sm font-medium">Cover emoji</legend>
            <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Cover emoji">
              {COVER_EMOJIS.map((em) => (
                <button
                  key={em}
                  type="button"
                  role="radio"
                  aria-checked={form.cover_emoji === em}
                  aria-label={`Cover ${em}`}
                  onClick={() => set('cover_emoji', em)}
                  className={cn(
                    'grid size-10 place-items-center rounded-xl bg-overlay/5 text-xl transition hover:scale-110 hover:bg-overlay/10',
                    form.cover_emoji === em && 'bg-electric/20 ring-2 ring-electric',
                  )}
                >
                  {em}
                </button>
              ))}
              <Input
                value={form.cover_emoji}
                onChange={(e) => set('cover_emoji', e.target.value)}
                maxLength={16}
                className="h-10 w-20 text-center text-xl"
                aria-label="Custom cover emoji"
              />
            </div>
            <FieldError message={errors.cover_emoji} />
          </fieldset>

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={save.isPending} className="bg-brand-gradient text-white">
              {save.isPending && <Loader2 className="size-4 animate-spin" />}
              {editing ? 'Save changes' : 'Create pack'}
            </Button>
          </DialogFooter>
        </form>
    </>
  )
}

function initial(pack: GamePack | null | undefined, defaultModeId: string | null | undefined, modes: GameMode[]): PackForm {
  if (pack) {
    return {
      mode_id: pack.mode_id,
      title: pack.title,
      description: pack.description,
      category: pack.category,
      difficulty: pack.difficulty,
      cover_emoji: pack.cover_emoji,
    }
  }
  return {
    mode_id: defaultModeId ?? modes[0]?.id ?? '',
    title: '',
    description: '',
    category: 'General',
    difficulty: 'mixed',
    cover_emoji: '🎲',
  }
}
