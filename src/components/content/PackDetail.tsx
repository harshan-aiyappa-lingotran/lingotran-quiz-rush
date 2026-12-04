import { useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  Copy,
  FilePlus2,
  Lightbulb,
  Loader2,
  MessageCircle,
  Pencil,
  Play,
  Plus,
  Trash2,
  VenetianMask,
} from 'lucide-react'
import { Link } from 'react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { EmptyState, ErrorPanel } from '@/components/Feedback'
import { deletePack, deleteQuestion, duplicatePack, listQuestions, moveQuestion } from '@/data/catalog'
import type { Engine, GameMode, GamePack, Question } from '@/data/types'
import { nextPosition, previewQuestion } from '@/game/content'
import { ENGINE_LABEL, modeVisual } from '@/game/modes'
import { cn } from '@/lib/utils'
import { QuestionEditor } from './QuestionEditor'

/** Selected pack: details, actions and the ordered question list. */
export function PackDetail({
  pack,
  mode,
  ownerId,
  onEditDetails,
  onDuplicated,
  onDeleted,
  onBack,
}: {
  pack: GamePack
  mode: GameMode | undefined
  ownerId: string | undefined
  onEditDetails: () => void
  onDuplicated: (packId: string) => void
  onDeleted: () => void
  onBack: () => void
}) {
  const queryClient = useQueryClient()
  const own = Boolean(ownerId) && pack.owner_id === ownerId
  const engine: Engine = mode?.engine ?? modeVisual(pack.mode_id).engine
  const v = modeVisual(pack.mode_id)
  const Icon = v.icon
  const questionsKey = ['questions', pack.id]
  const [editor, setEditor] = useState<{ open: boolean; question: Question | null }>({ open: false, question: null })

  const { data: questions = [], isLoading, error, refetch } = useQuery({
    queryKey: questionsKey,
    queryFn: () => listQuestions(pack.id),
  })

  const duplicate = useMutation({
    mutationFn: () => duplicatePack(pack.id),
    onSuccess: (id) => {
      toast.success('Copied to your packs — you can edit it now')
      void queryClient.invalidateQueries({ queryKey: ['packs'] })
      void queryClient.invalidateQueries({ queryKey: ['host-dashboard'] })
      onDuplicated(id)
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const removePack = useMutation({
    mutationFn: () => deletePack(pack.id),
    onSuccess: () => {
      toast.success('Pack deleted')
      void queryClient.invalidateQueries({ queryKey: ['packs'] })
      void queryClient.invalidateQueries({ queryKey: ['host-dashboard'] })
      onDeleted()
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const removeQuestion = useMutation({
    mutationFn: (q: Question) => deleteQuestion(q.id),
    onMutate: async (q) => {
      await queryClient.cancelQueries({ queryKey: questionsKey })
      const previous = queryClient.getQueryData<Question[]>(questionsKey)
      queryClient.setQueryData<Question[]>(questionsKey, (old) => old?.filter((x) => x.id !== q.id))
      return { previous }
    },
    onError: (err: Error, _q, ctx) => {
      if (ctx?.previous) queryClient.setQueryData(questionsKey, ctx.previous)
      toast.error(err.message)
    },
    onSuccess: () => toast.success('Question deleted'),
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: questionsKey })
      void queryClient.invalidateQueries({ queryKey: ['packs'] })
    },
  })

  const move = useMutation({
    mutationFn: async ({ index, dir }: { index: number; dir: -1 | 1 }) => {
      const a = questions[index]
      const b = questions[index + dir]
      if (!a || !b) return
      // Equal positions (e.g. legacy data) can't be swapped; nudge so the order still flips.
      const aPos = a.position === b.position ? b.position - dir : a.position
      await moveQuestion({ ...a, position: aPos }, b)
    },
    onMutate: async ({ index, dir }) => {
      await queryClient.cancelQueries({ queryKey: questionsKey })
      const previous = queryClient.getQueryData<Question[]>(questionsKey)
      queryClient.setQueryData<Question[]>(questionsKey, (old) => {
        if (!old) return old
        const next = [...old]
        const a = next[index]
        const b = next[index + dir]
        if (!a || !b) return old
        next[index] = b
        next[index + dir] = a
        return next
      })
      return { previous }
    },
    onError: (err: Error, _vars, ctx) => {
      if (ctx?.previous) queryClient.setQueryData(questionsKey, ctx.previous)
      toast.error(err.message)
    },
    onSettled: () => void queryClient.invalidateQueries({ queryKey: questionsKey }),
  })

  const discussionCount = questions.filter((q) => q.kind === 'discussion').length

  return (
    <motion.section
      key={pack.id}
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ type: 'spring', stiffness: 260, damping: 26 }}
      className="flex flex-col gap-5"
      aria-label={`Pack ${pack.title}`}
    >
      <Button variant="ghost" size="sm" className="w-fit xl:hidden" onClick={onBack}>
        <ArrowLeft className="size-4" /> All packs
      </Button>

      {/* Header */}
      <div className="relative overflow-hidden rounded-3xl p-[1.5px]">
        <div className={cn('absolute inset-0 bg-linear-to-br opacity-60', v.gradient)} aria-hidden />
        <div className="relative flex flex-col gap-4 rounded-[calc(1.5rem-1.5px)] bg-navy-900/95 p-5 md:p-6">
          <div className="flex items-start gap-4">
            <motion.span
              initial={{ scale: 0.6, rotate: -12 }}
              animate={{ scale: 1, rotate: 0 }}
              className="grid size-16 shrink-0 place-items-center rounded-2xl bg-overlay/10 text-4xl"
              aria-hidden
            >
              {pack.cover_emoji}
            </motion.span>
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-2 text-xs font-semibold text-muted-foreground">
                <span className={cn('inline-flex items-center gap-1 rounded-full bg-linear-to-r px-2 py-0.5 text-white', v.gradient)}>
                  <Icon className="size-3" /> {mode?.name ?? pack.mode_id}
                </span>
                <span>{pack.category}</span>
                <span>·</span>
                <span className="capitalize">{pack.difficulty}</span>
                <span>·</span>
                <span>{own ? 'My pack' : 'Ready-made'}</span>
              </p>
              <h2 className="mt-1 text-2xl font-black md:text-3xl">{pack.title}</h2>
              {pack.description && <p className="mt-1 text-sm text-muted-foreground">{pack.description}</p>}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button asChild className="bg-brand-gradient text-white">
              <Link to={`/games/${pack.mode_id}?pack=${pack.id}`}>
                <Play className="size-4" /> Host with this pack
              </Link>
            </Button>
            {own ? (
              <>
                <Button variant="secondary" onClick={() => setEditor({ open: true, question: null })}>
                  <Plus className="size-4" /> Add question
                </Button>
                <Button variant="ghost" onClick={onEditDetails}>
                  <Pencil className="size-4" /> Edit details
                </Button>
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button variant="destructive" disabled={removePack.isPending}>
                      {removePack.isPending ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />} Delete
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Delete “{pack.title}”?</AlertDialogTitle>
                      <AlertDialogDescription>
                        All {questions.length} questions in this pack will be deleted. Past game results are kept.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Keep it</AlertDialogCancel>
                      <AlertDialogAction onClick={() => removePack.mutate()}>Delete pack</AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              </>
            ) : (
              <Button variant="secondary" onClick={() => duplicate.mutate()} disabled={duplicate.isPending || !ownerId}>
                {duplicate.isPending ? <Loader2 className="size-4 animate-spin" /> : <Copy className="size-4" />}
                Duplicate to edit
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Questions */}
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm font-bold tracking-[0.2em] text-muted-foreground uppercase">
          {questions.length} item{questions.length === 1 ? '' : 's'}
          {discussionCount > 0 && ` · ${discussionCount} discussion`}
          <span className="ml-2 normal-case tracking-normal">({ENGINE_LABEL[engine]})</span>
        </h3>
        {!own && <p className="text-xs text-muted-foreground">Read-only · duplicate to customise</p>}
      </div>

      {error ? (
        <ErrorPanel message={error.message} onRetry={() => void refetch()} />
      ) : isLoading ? (
        <div className="flex flex-col gap-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-24 rounded-2xl" />
          ))}
        </div>
      ) : questions.length === 0 ? (
        <EmptyState
          icon={engine === 'lie' ? VenetianMask : FilePlus2}
          title="No questions yet"
          description={
            engine === 'lie'
              ? 'Two Truths and a Lie usually uses statements written by players during the game. Add some here as a backup set.'
              : 'Add your first question — it takes less than a minute.'
          }
          action={
            own ? (
              <Button className="bg-brand-gradient text-white" onClick={() => setEditor({ open: true, question: null })}>
                <Plus className="size-4" /> Add question
              </Button>
            ) : undefined
          }
        />
      ) : (
        <motion.ol layout className="flex flex-col gap-3">
          <AnimatePresence initial={false}>
            {questions.map((q, i) => (
              <QuestionRow
                key={q.id}
                index={i}
                question={q}
                engine={engine}
                editable={own}
                isFirst={i === 0}
                isLast={i === questions.length - 1}
                busy={move.isPending}
                onEdit={() => setEditor({ open: true, question: q })}
                onDelete={() => removeQuestion.mutate(q)}
                onMove={(dir) => move.mutate({ index: i, dir })}
              />
            ))}
          </AnimatePresence>
        </motion.ol>
      )}

      {own && questions.length > 0 && (
        <Button variant="secondary" className="w-fit" onClick={() => setEditor({ open: true, question: null })}>
          <Plus className="size-4" /> Add another
        </Button>
      )}

      {own && (
        <QuestionEditor
          open={editor.open}
          onOpenChange={(open) => setEditor((s) => ({ ...s, open }))}
          engine={engine}
          packId={pack.id}
          question={editor.question}
          position={nextPosition(questions)}
        />
      )}
    </motion.section>
  )
}

function QuestionRow({
  index,
  question,
  engine,
  editable,
  isFirst,
  isLast,
  busy,
  onEdit,
  onDelete,
  onMove,
}: {
  index: number
  question: Question
  engine: Engine
  editable: boolean
  isFirst: boolean
  isLast: boolean
  busy: boolean
  onEdit: () => void
  onDelete: () => void
  onMove: (dir: -1 | 1) => void
}) {
  const p = previewQuestion(engine, question)
  const discussion = question.kind === 'discussion'
  return (
    <motion.li
      layout
      initial={{ opacity: 0, y: 12, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, x: -30, transition: { duration: 0.18 } }}
      transition={{ type: 'spring', stiffness: 380, damping: 32 }}
      className={cn('glass group flex gap-3 rounded-2xl p-4', discussion && 'border-electric/30 bg-electric/[0.06]')}
    >
      <span
        className={cn(
          'grid size-9 shrink-0 place-items-center rounded-xl text-sm font-black',
          discussion ? 'bg-electric/20 text-electric' : 'bg-overlay/10',
        )}
        aria-label={`Item ${index + 1}`}
      >
        {discussion ? <MessageCircle className="size-4" /> : index + 1}
      </span>
      <div className="min-w-0 flex-1">
        {discussion && (
          <p className="mb-1 text-[0.65rem] font-bold tracking-[0.2em] text-electric uppercase">Discussion round</p>
        )}
        <div className="flex items-start gap-3">
          {p.visual && (
            <span className="shrink-0 text-2xl leading-tight" aria-hidden>
              {p.visual}
            </span>
          )}
          <p className="font-semibold">{p.title}</p>
        </div>
        {p.details.length > 0 && (
          <ul className="mt-2 flex flex-col gap-0.5 text-sm text-muted-foreground">
            {p.details.map((d, i) => (
              <li key={i} className="truncate">
                {d}
              </li>
            ))}
          </ul>
        )}
        {p.answer && (
          <p className="mt-2 inline-flex max-w-full items-center gap-1.5 rounded-full bg-success/15 px-2.5 py-0.5 text-xs font-semibold text-success">
            <Check className="size-3.5 shrink-0" strokeWidth={3} aria-hidden />
            <span className="truncate">{p.answer}</span>
          </p>
        )}
        {question.explanation && (
          <p className="mt-2 flex items-start gap-1.5 text-xs text-muted-foreground italic">
            <Lightbulb className="mt-px size-3.5 shrink-0 text-game-amber" aria-hidden /> {question.explanation}
          </p>
        )}
      </div>
      {editable && (
        <div className="flex shrink-0 flex-col gap-1 sm:flex-row sm:items-start">
          <IconAction label="Move up" disabled={isFirst || busy} onClick={() => onMove(-1)}>
            <ArrowUp className="size-4" />
          </IconAction>
          <IconAction label="Move down" disabled={isLast || busy} onClick={() => onMove(1)}>
            <ArrowDown className="size-4" />
          </IconAction>
          <IconAction label="Edit" onClick={onEdit}>
            <Pencil className="size-4" />
          </IconAction>
          <AlertDialog>
            <Tooltip>
              <TooltipTrigger asChild>
                <AlertDialogTrigger asChild>
                  <Button variant="ghost" size="icon" aria-label="Delete question" className="hover:bg-destructive/20 hover:text-destructive">
                    <Trash2 className="size-4" />
                  </Button>
                </AlertDialogTrigger>
              </TooltipTrigger>
              <TooltipContent>Delete</TooltipContent>
            </Tooltip>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Delete this question?</AlertDialogTitle>
                <AlertDialogDescription>“{p.title}” will be removed from the pack.</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={onDelete}>Delete</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      )}
    </motion.li>
  )
}

function IconAction({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string
  disabled?: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={label} disabled={disabled} onClick={onClick}>
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}
