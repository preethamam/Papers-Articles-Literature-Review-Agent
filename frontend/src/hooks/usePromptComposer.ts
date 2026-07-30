import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  composePrompts,
  type GeneratedPrompt,
  type PromptComposeContext,
} from '@/lib/promptComposer'

export type UsePromptComposerOptions = {
  value: string
  onChange: (value: string) => void
  onAccept: (prompt: GeneratedPrompt) => void
  context: PromptComposeContext
  disabled?: boolean
}

export function usePromptComposer({
  value,
  onChange,
  onAccept,
  context,
  disabled = false,
}: UsePromptComposerOptions) {
  const [open, setOpen] = useState(false)
  // -1 = no selection (textbox shows the user's own draft); 0..n-1 = previewing a suggestion.
  const [highlightIndex, setHighlightIndex] = useState(-1)
  const [liveMessage, setLiveMessage] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState(value)

  // The user's typed text, saved when a suggestion preview begins so it can be restored.
  const draftRef = useRef('')
  // True while the textbox shows a previewed suggestion rather than the user's own text.
  const browsingRef = useRef(false)

  useEffect(() => {
    // While previewing a suggestion we pin the list to the typed draft so filling the
    // textbox with a (long) suggestion does not recompute and reshuffle suggestions.
    if (browsingRef.current) return
    const t = window.setTimeout(() => setDebouncedQuery(value), 200)
    return () => window.clearTimeout(t)
  }, [value])

  const composeContext = useMemo(
    (): PromptComposeContext => ({
      ...context,
      partialQuery: debouncedQuery,
    }),
    [context, debouncedQuery],
  )

  const suggestions = useMemo(
    () => (disabled ? [] : composePrompts(composeContext)),
    [composeContext, disabled],
  )

  useEffect(() => {
    setHighlightIndex(-1)
  }, [suggestions])

  const highlighted = highlightIndex >= 0 ? suggestions[highlightIndex] : undefined
  const showDropdown = open && !disabled && suggestions.length > 0

  // Inline "ghost text" (Gmail Smart Compose style): find the best suggestion whose prompt
  // continues exactly what the user has typed, and show the remainder faded after the caret
  // so Tab can complete it in place.
  const inlineSuggestion = useMemo(() => {
    if (!showDropdown) return undefined
    if (!value.trim()) return undefined
    const lower = value.toLowerCase()
    return suggestions.find(
      (s) => s.text.length > value.length && s.text.toLowerCase().startsWith(lower),
    )
  }, [showDropdown, suggestions, value])
  const inlineCompletion = inlineSuggestion ? inlineSuggestion.text.slice(value.length) : ''
  const hasInline = inlineCompletion.length > 0

  const beginBrowse = useCallback(() => {
    if (!browsingRef.current) {
      draftRef.current = value
      browsingRef.current = true
    }
  }, [value])

  const previewAt = useCallback(
    (index: number) => {
      if (disabled || suggestions.length === 0) return
      const clamped = Math.max(0, Math.min(index, suggestions.length - 1))
      const prompt = suggestions[clamped]
      if (!prompt) return
      beginBrowse()
      setHighlightIndex(clamped)
      onChange(prompt.text)
      setLiveMessage(`Previewing suggestion ${clamped + 1} of ${suggestions.length}`)
    },
    [beginBrowse, disabled, onChange, suggestions],
  )

  const restoreDraft = useCallback(() => {
    if (!browsingRef.current) return
    browsingRef.current = false
    setHighlightIndex(-1)
    onChange(draftRef.current)
    setLiveMessage('Restored your draft')
  }, [onChange])

  const acceptSuggestion = useCallback(
    (prompt: GeneratedPrompt, textarea?: HTMLTextAreaElement | null) => {
      browsingRef.current = false
      setHighlightIndex(-1)
      onChange(prompt.text)
      onAccept(prompt)
      setOpen(false)
      setLiveMessage('Suggestion applied')

      requestAnimationFrame(() => {
        if (!textarea) return
        textarea.focus()
        const end = prompt.text.length
        textarea.setSelectionRange(end, end)
      })
    },
    [onAccept, onChange],
  )

  const handleFocus = useCallback(() => {
    if (!disabled) {
      setOpen(true)
      setHighlightIndex(-1)
    }
  }, [disabled])

  const handleBlur = useCallback(() => {
    window.setTimeout(() => {
      // An un-committed preview should not become the value once focus leaves.
      if (browsingRef.current) restoreDraft()
      setOpen(false)
    }, 150)
  }, [restoreDraft])

  const handleChange = useCallback(
    (next: string) => {
      // Genuine typing ends any active preview (programmatic fills don't fire onChange).
      browsingRef.current = false
      onChange(next)
      setHighlightIndex(-1)
      if (!disabled) setOpen(true)
    },
    [disabled, onChange],
  )

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (disabled) return false

      if (e.key === 'Escape') {
        if (showDropdown) {
          e.preventDefault()
          if (browsingRef.current) restoreDraft()
          setOpen(false)
          return true
        }
        return false
      }

      if (showDropdown && e.key === 'ArrowDown') {
        e.preventDefault()
        previewAt(highlightIndex + 1)
        return true
      }

      if (showDropdown && e.key === 'ArrowUp') {
        e.preventDefault()
        if (highlightIndex <= 0) {
          restoreDraft()
        } else {
          previewAt(highlightIndex - 1)
        }
        return true
      }

      if (e.key === 'Tab' && showDropdown) {
        const target = highlighted ?? (hasInline ? inlineSuggestion : undefined)
        if (target) {
          e.preventDefault()
          acceptSuggestion(target, e.currentTarget)
          return true
        }
      }

      // Enter while previewing commits the suggestion (keeps text + mode) instead of sending.
      if (e.key === 'Enter' && !e.shiftKey && showDropdown && browsingRef.current && highlighted) {
        e.preventDefault()
        acceptSuggestion(highlighted, e.currentTarget)
        return true
      }

      return false
    },
    [
      acceptSuggestion,
      disabled,
      hasInline,
      highlighted,
      highlightIndex,
      inlineSuggestion,
      previewAt,
      restoreDraft,
      showDropdown,
    ],
  )

  return {
    suggestions,
    highlightIndex,
    setHighlightIndex,
    showDropdown,
    open,
    setOpen,
    highlighted,
    inlineCompletion,
    liveMessage,
    acceptSuggestion,
    previewAt,
    restoreDraft,
    handleFocus,
    handleBlur,
    handleChange,
    handleKeyDown,
  }
}
