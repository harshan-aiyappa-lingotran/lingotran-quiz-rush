import { useState, type FormEvent, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Check, Loader2, MessageCircle, Plus, VenetianMask, X } from 'lucide-react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { createQuestion, updateQuestion } from '@/data/catalog'
import type { Engine, Question } from '@/data/types'
import {
  LIMITS,
  emptyForm,
  formFromQuestion,
  formToInput,
  validateForm,
  type FormErrors,
  type QuestionForm,
} from '@/game/content'
import { ANSWER_COLORS, ENGINE_LABEL } from '@/game/modes'
import { cn } from '@/lib/utils'
import { FieldError } from './FieldError'

/**
 * Per-engine question editor. One dialog handles create + edit for every
 * game mode; fields switch on the pack's engine, and any question can be
 * turned into a "discussion round" (prompt + optional reveal, no answers).
 */
type EditorProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  engine: Engine
  packId: string
  question: Question | null
  position: number
}

export function QuestionEditor(props: EditorProps) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-2xl">
        {/* Radix unmounts closed content, so the form remounts fresh on every open (and per question). */}
        <QuestionEditorBody key={props.question?.id ?? 'new'} {...props} />
      </DialogContent>
    </Dialog>
  )
}

function QuestionEditorBody({ onOpenChange, engine, packId, question, position }: EditorProps) {
  const queryClient = useQueryClient()
  const [form, setForm] = useState<QuestionForm>(() => (question ? formFromQuestion(engine, question) : emptyForm(engine)))
  const [errors, setErrors] = useState<FormErrors>({})

  const save = useMutation({
    mutationFn: async (f: QuestionForm) => {
      const input = formToInput(engine, f)
      if (question) await updateQuestion(question.id, input)
      else await createQuestion(packId, position, input)
    },
    onSuccess: () => {
      toast.success(question ? 'Question saved' : 'Question added')
      void queryClient.invalidateQueries({ queryKey: ['questions', packId] })
      void queryClient.invalidateQueries({ queryKey: ['packs'] })
      onOpenChange(false)
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const set = <K extends keyof QuestionForm>(key: K, value: QuestionForm[K]) => setForm((f) => ({ ...f, [key]: value }))
  const setItem = (key: 'options' | 'statements' | 'clues', index: number, value: string) =>
    setForm((f) => ({ ...f, [key]: f[key].map((v, i) => (i === index ? value : v)) }))

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const errs = validateForm(engine, form)
    setErrors(errs)
    if (Object.keys(errs).length === 0) save.mutate(form)
    else toast.error('Please fix the highlighted fields')
  }

  const discussion = form.kind === 'discussion'

  return (
    <>
        <DialogHeader>
          <DialogTitle>{question ? 'Edit question' : 'Add a question'}</DialogTitle>
          <DialogDescription>
            {discussion ? 'Discussion round — a prompt for the room, no answers or points.' : `${ENGINE_LABEL[engine]} question`}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="flex flex-col gap-5" noValidate>
          <label className="glass flex cursor-pointer items-center gap-3 rounded-2xl p-3">
            <MessageCircle className="size-5 shrink-0 text-electric" />
            <span className="flex-1">
              <span className="block text-sm font-semibold">Discussion round</span>
              <span className="block text-xs text-muted-foreground">
                Pause the game for a conversation. Optionally reveal something at the end.
              </span>
            </span>
            <Switch
              checked={discussion}
              onCheckedChange={(on) => {
                set('kind', on ? 'discussion' : 'question')
                setErrors({})
              }}
              aria-label="Discussion round"
            />
          </label>

          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={discussion ? 'discussion' : engine}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.18 }}
              className="flex flex-col gap-4"
            >
              {discussion ? (
                <>
                  <Field id="q-dprompt" label="Prompt" error={errors.discussionPrompt} count={[form.discussionPrompt, LIMITS.discussionPrompt[1]]}>
                    <Textarea
                      id="q-dprompt"
                      rows={3}
                      value={form.discussionPrompt}
                      maxLength={LIMITS.discussionPrompt[1]}
                      onChange={(e) => set('discussionPrompt', e.target.value)}
                      placeholder="What is harder: teaching a language or getting students to practise it?"
                      aria-invalid={Boolean(errors.discussionPrompt)}
                    />
                  </Field>
                  <Field id="q-dexample" label="Example (optional)" error={errors.discussionExample} hint="Shown with the prompt to get people started.">
                    <Textarea
                      id="q-dexample"
                      rows={2}
                      value={form.discussionExample}
                      maxLength={LIMITS.discussionExample[1]}
                      onChange={(e) => set('discussionExample', e.target.value)}
                      aria-invalid={Boolean(errors.discussionExample)}
                    />
                  </Field>
                  <Field id="q-dreveal" label="Reveal (optional)" error={errors.discussionReveal} hint="Hidden until the host reveals the round.">
                    <Textarea
                      id="q-dreveal"
                      rows={2}
                      value={form.discussionReveal}
                      maxLength={LIMITS.discussionReveal[1]}
                      onChange={(e) => set('discussionReveal', e.target.value)}
                      aria-invalid={Boolean(errors.discussionReveal)}
                    />
                  </Field>
                </>
              ) : (
                <>
                  {engine === 'poll' && (
                    <>
                      <Field id="q-pprompt" label="Prompt (optional)" error={errors.pollPrompt} hint="e.g. “Would you rather…” — leave blank for a plain A vs B.">
                        <Input
                          id="q-pprompt"
                          value={form.pollPrompt}
                          maxLength={LIMITS.pollPrompt[1]}
                          onChange={(e) => set('pollPrompt', e.target.value)}
                          aria-invalid={Boolean(errors.pollPrompt)}
                        />
                      </Field>
                      <div className="grid gap-4 sm:grid-cols-2">
                        {(['A', 'B'] as const).map((side, i) => {
                          const optKey = side === 'A' ? 'optionA' : 'optionB'
                          const emoKey = side === 'A' ? 'emojiA' : 'emojiB'
                          return (
                            <div
                              key={side}
                              className={cn(
                                'flex flex-col gap-3 rounded-2xl bg-linear-to-br p-[1.5px]',
                                i === 0 ? 'from-game-coral to-game-pink' : 'from-game-sky to-electric',
                              )}
                            >
                              <div className="flex flex-col gap-3 rounded-[calc(1rem-1.5px)] bg-navy-900 p-3">
                                <Field id={`q-opt-${side}`} label={`Option ${side}`} error={errors[optKey]}>
                                  <Input
                                    id={`q-opt-${side}`}
                                    value={form[optKey]}
                                    maxLength={LIMITS.pollOption[1]}
                                    onChange={(e) => set(optKey, e.target.value)}
                                    aria-invalid={Boolean(errors[optKey])}
                                  />
                                </Field>
                                <Field id={`q-emo-${side}`} label="Emoji (optional)" error={errors[emoKey]}>
                                  <Input
                                    id={`q-emo-${side}`}
                                    value={form[emoKey]}
                                    maxLength={LIMITS.pollEmoji[1]}
                                    onChange={(e) => set(emoKey, e.target.value)}
                                    className="w-24 text-center text-xl"
                                    aria-invalid={Boolean(errors[emoKey])}
                                  />
                                </Field>
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    </>
                  )}

                  {engine === 'quiz' && (
                    <>
                      <Field id="q-qprompt" label="Question" error={errors.quizPrompt} count={[form.quizPrompt, LIMITS.quizPrompt[1]]}>
                        <Textarea
                          id="q-qprompt"
                          rows={2}
                          value={form.quizPrompt}
                          maxLength={LIMITS.quizPrompt[1]}
                          onChange={(e) => set('quizPrompt', e.target.value)}
                          aria-invalid={Boolean(errors.quizPrompt)}
                        />
                      </Field>
                      <Field id="q-visual" label="Visual (optional)" error={errors.visual} hint="Emoji shown above the question, e.g. 📏 ⬜⬜">
                        <Input
                          id="q-visual"
                          value={form.visual}
                          maxLength={LIMITS.visual[1]}
                          onChange={(e) => set('visual', e.target.value)}
                          className="text-xl"
                          aria-invalid={Boolean(errors.visual)}
                        />
                      </Field>
                      <fieldset className="flex flex-col gap-2">
                        <legend className="mb-1 text-sm font-medium">Answer options · select the correct one</legend>
                        <div role="radiogroup" aria-label="Correct answer" className="flex flex-col gap-2">
                          <AnimatePresence initial={false}>
                            {form.options.map((opt, i) => {
                              const color = ANSWER_COLORS[i % ANSWER_COLORS.length]!
                              return (
                                <motion.div
                                  key={i}
                                  layout
                                  initial={{ opacity: 0, height: 0 }}
                                  animate={{ opacity: 1, height: 'auto' }}
                                  exit={{ opacity: 0, height: 0 }}
                                  className="flex flex-col gap-1"
                                >
                                  <div className="flex items-center gap-2">
                                    <button
                                      type="button"
                                      role="radio"
                                      aria-checked={form.correct === i}
                                      aria-label={`Mark option ${color.label} as correct`}
                                      onClick={() => set('correct', i)}
                                      className={cn(
                                        'grid size-10 shrink-0 place-items-center rounded-xl text-sm font-black text-navy-950 transition',
                                        color.bg,
                                        form.correct === i ? 'ring-4 ring-success' : 'opacity-60 hover:opacity-100',
                                      )}
                                    >
                                      {form.correct === i ? <Check className="size-4" strokeWidth={3} aria-label="Correct" /> : color.label}
                                    </button>
                                    <Input
                                      value={opt}
                                      maxLength={LIMITS.quizOption[1]}
                                      onChange={(e) => setItem('options', i, e.target.value)}
                                      placeholder={`Option ${color.label}`}
                                      aria-label={`Option ${color.label}`}
                                      aria-invalid={Boolean(errors[`options.${i}`])}
                                    />
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="icon"
                                      disabled={form.options.length <= LIMITS.quizOptions[0]}
                                      onClick={() =>
                                        setForm((f) => ({
                                          ...f,
                                          options: f.options.filter((_, j) => j !== i),
                                          correct: f.correct === i ? 0 : f.correct > i ? f.correct - 1 : f.correct,
                                        }))
                                      }
                                      aria-label={`Remove option ${color.label}`}
                                    >
                                      <X className="size-4" />
                                    </Button>
                                  </div>
                                  <FieldError message={errors[`options.${i}`]} />
                                </motion.div>
                              )
                            })}
                          </AnimatePresence>
                        </div>
                        {form.options.length < LIMITS.quizOptions[1] && (
                          <Button type="button" variant="secondary" size="sm" className="w-fit" onClick={() => set('options', [...form.options, ''])}>
                            <Plus className="size-4" /> Add option
                          </Button>
                        )}
                        <FieldError message={errors.options ?? errors.correct} />
                      </fieldset>
                    </>
                  )}

                  {engine === 'lie' && (
                    <fieldset className="flex flex-col gap-2">
                      <legend className="mb-1 text-sm font-medium">Three statements · mark the lie</legend>
                      <div role="radiogroup" aria-label="Which statement is the lie" className="flex flex-col gap-2">
                        {form.statements.map((s, i) => (
                          <div key={i} className="flex flex-col gap-1">
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                role="radio"
                                aria-checked={form.lieIndex === i}
                                aria-label={`Statement ${i + 1} is the lie`}
                                onClick={() => set('lieIndex', i)}
                                className={cn(
                                  'shrink-0 rounded-xl px-3 py-2 text-xs font-black transition',
                                  form.lieIndex === i ? 'bg-game-coral text-navy-950' : 'bg-overlay/5 text-muted-foreground hover:bg-overlay/10',
                                )}
                              >
                                {form.lieIndex === i ? (
                                  <span className="inline-flex items-center gap-1">
                                    <VenetianMask className="size-3.5" aria-hidden /> LIE
                                  </span>
                                ) : (
                                  'TRUE'
                                )}
                              </button>
                              <Input
                                value={s}
                                maxLength={LIMITS.statement[1]}
                                onChange={(e) => setItem('statements', i, e.target.value)}
                                placeholder={`Statement ${i + 1}`}
                                aria-label={`Statement ${i + 1}`}
                                aria-invalid={Boolean(errors[`statements.${i}`])}
                              />
                            </div>
                            <FieldError message={errors[`statements.${i}`]} />
                          </div>
                        ))}
                      </div>
                      <FieldError message={errors.statements ?? errors.lieIndex} />
                    </fieldset>
                  )}

                  {engine === 'clues' && (
                    <>
                      <Field id="q-category" label="Category (optional)" error={errors.category}>
                        <Input
                          id="q-category"
                          value={form.category}
                          maxLength={LIMITS.category[1]}
                          onChange={(e) => set('category', e.target.value)}
                          placeholder="Scientist, Landmark…"
                          aria-invalid={Boolean(errors.category)}
                        />
                      </Field>
                      <fieldset className="flex flex-col gap-2">
                        <legend className="mb-1 text-sm font-medium">Clues · revealed one at a time, hardest first</legend>
                        <AnimatePresence initial={false}>
                          {form.clues.map((c, i) => (
                            <motion.div
                              key={i}
                              layout
                              initial={{ opacity: 0, height: 0 }}
                              animate={{ opacity: 1, height: 'auto' }}
                              exit={{ opacity: 0, height: 0 }}
                              className="flex flex-col gap-1"
                            >
                              <div className="flex items-center gap-2">
                                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-overlay/5 text-sm font-black">{i + 1}</span>
                                <Input
                                  value={c}
                                  maxLength={LIMITS.clue[1]}
                                  onChange={(e) => setItem('clues', i, e.target.value)}
                                  placeholder={`Clue ${i + 1}`}
                                  aria-label={`Clue ${i + 1}`}
                                  aria-invalid={Boolean(errors[`clues.${i}`])}
                                />
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  disabled={form.clues.length <= LIMITS.clues[0]}
                                  onClick={() => set('clues', form.clues.filter((_, j) => j !== i))}
                                  aria-label={`Remove clue ${i + 1}`}
                                >
                                  <X className="size-4" />
                                </Button>
                              </div>
                              <FieldError message={errors[`clues.${i}`]} />
                            </motion.div>
                          ))}
                        </AnimatePresence>
                        {form.clues.length < LIMITS.clues[1] && (
                          <Button type="button" variant="secondary" size="sm" className="w-fit" onClick={() => set('clues', [...form.clues, ''])}>
                            <Plus className="size-4" /> Add clue
                          </Button>
                        )}
                        <FieldError message={errors.clues} />
                      </fieldset>
                    </>
                  )}

                  {engine === 'guess' && (
                    <>
                      <Field id="q-emojis" label="Emoji" error={errors.emojis}>
                        <Input
                          id="q-emojis"
                          value={form.emojis}
                          maxLength={LIMITS.emojis[1]}
                          onChange={(e) => set('emojis', e.target.value)}
                          placeholder="🦁👑"
                          className="h-14 text-3xl"
                          aria-invalid={Boolean(errors.emojis)}
                        />
                      </Field>
                      <div className="grid gap-4 sm:grid-cols-2">
                        <Field id="q-category" label="Category (optional)" error={errors.category}>
                          <Input
                            id="q-category"
                            value={form.category}
                            maxLength={LIMITS.category[1]}
                            onChange={(e) => set('category', e.target.value)}
                            placeholder="Movie, Idiom…"
                            aria-invalid={Boolean(errors.category)}
                          />
                        </Field>
                        <Field id="q-hint" label="Hint (optional)" error={errors.hint}>
                          <Input
                            id="q-hint"
                            value={form.hint}
                            maxLength={LIMITS.hint[1]}
                            onChange={(e) => set('hint', e.target.value)}
                            placeholder="Very heavy rain"
                            aria-invalid={Boolean(errors.hint)}
                          />
                        </Field>
                      </div>
                    </>
                  )}

                  {(engine === 'clues' || engine === 'guess') && (
                    <div className="grid gap-4 sm:grid-cols-2">
                      <Field id="q-answer" label="Answer" error={errors.answer}>
                        <Input
                          id="q-answer"
                          value={form.answer}
                          maxLength={LIMITS.answer[1]}
                          onChange={(e) => set('answer', e.target.value)}
                          aria-invalid={Boolean(errors.answer)}
                        />
                      </Field>
                      <Field
                        id="q-accept"
                        label="Also accept (optional)"
                        error={errors.accept}
                        hint="Comma separated. Case, punctuation, “the/a” and small typos are already forgiven."
                      >
                        <Input
                          id="q-accept"
                          value={form.accept}
                          onChange={(e) => set('accept', e.target.value)}
                          placeholder="Einstein, A. Einstein"
                          aria-invalid={Boolean(errors.accept)}
                        />
                      </Field>
                    </div>
                  )}

                  <Field
                    id="q-explanation"
                    label="Explanation / fun fact (optional)"
                    error={errors.explanation}
                    hint="Shown to everyone when the answer is revealed."
                    count={[form.explanation, LIMITS.explanation[1]]}
                  >
                    <Textarea
                      id="q-explanation"
                      rows={2}
                      value={form.explanation}
                      maxLength={LIMITS.explanation[1]}
                      onChange={(e) => set('explanation', e.target.value)}
                      aria-invalid={Boolean(errors.explanation)}
                    />
                  </Field>
                </>
              )}
            </motion.div>
          </AnimatePresence>

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={save.isPending} className="bg-brand-gradient text-white">
              {save.isPending && <Loader2 className="size-4 animate-spin" />}
              {question ? 'Save question' : 'Add question'}
            </Button>
          </DialogFooter>
        </form>
    </>
  )
}

function Field({
  id,
  label,
  error,
  hint,
  count,
  children,
}: {
  id: string
  label: string
  error?: string
  hint?: string
  count?: [string, number]
  children: ReactNode
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-end justify-between gap-2">
        <Label htmlFor={id}>{label}</Label>
        {count && (
          <span className="text-xs text-muted-foreground tabular-nums">
            {[...count[0]].length}/{count[1]}
          </span>
        )}
      </div>
      {children}
      {hint && !error && <p className="text-xs text-muted-foreground">{hint}</p>}
      <FieldError message={error} />
    </div>
  )
}
