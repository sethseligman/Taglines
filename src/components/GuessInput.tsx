"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { searchAutocompleteSuggestions } from "@/actions/movies";
import { normalizeForAutocompleteMatch } from "@/lib/answerNormalize";
import { titleKey } from "@/lib/titleMatch";
import type { SuggestionCatalogItem } from "@/types/suggestion";

const LIST_MAX_HEIGHT_PX = 256;
/** About two and a half suggestions, so it is clear the list scrolls. */
const LIST_MIN_HEIGHT_PX = 120;
/** Finger movement still counted as a tap. */
const TAP_SLOP_PX = 10;

interface GuessInputProps {
  onSubmit: (value: string) => void;
  /** Fires on every input change (for parent idle timers, etc.). */
  onInputValueChange?: (value: string) => void;
  /** Remaining guesses (e.g. MAX_GUESSES - guessesUsed). Drives submit button label when set. */
  remainingGuesses?: number;
  disabled?: boolean;
  placeholder?: string;
  "aria-label"?: string;
  /** Optional: show a Guess button (for mobile / clarity). Enter and selection still submit. */
  showSubmitButton?: boolean;
  /** Input and Guess on one row: input flex-1, fixed-width Guess button. */
  submitInline?: boolean;
  /**
   * `false` while the guess field is focused (compact layout); `true` when relaxed after blur.
   * Lets the parent add breathing room when the keyboard is not active.
   */
  onLayoutBreathingChange?: (relaxed: boolean) => void;
  /** Incrementing signal from parent to trigger duplicate feedback animation. */
  duplicateSignal?: number;
  /** Optional extra classes on the submit button (e.g. ambient pulse). */
  submitButtonClassName?: string;
}

export function GuessInput({
  onSubmit,
  onInputValueChange,
  remainingGuesses,
  disabled = false,
  placeholder = "Type a title — or leave blank for a hint",
  "aria-label": ariaLabel = "Guess the movie",
  showSubmitButton = true,
  submitInline = false,
  onLayoutBreathingChange,
  duplicateSignal = 0,
  submitButtonClassName,
}: GuessInputProps) {
  const [value, setValue] = useState("");
  const [open, setOpen] = useState(false);
  /** Suggestion shown in the box while arrowing through the list; -1 shows what the player typed. */
  const [highlightIndex, setHighlightIndex] = useState(-1);
  const [filtered, setFiltered] = useState<SuggestionCatalogItem[]>([]);
  const [showDuplicateFeedback, setShowDuplicateFeedback] = useState(false);
  const [listMaxHeight, setListMaxHeight] = useState(LIST_MAX_HEIGHT_PX);
  const [shakeActive, setShakeActive] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const blurLayoutTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const queryRequestIdRef = useRef(0);
  const lastDuplicateSignalRef = useRef(duplicateSignal);
  const duplicateClearTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shakeResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Query the current suggestions were fetched for; null while they are out of date. */
  const filteredQueryRef = useRef<string | null>(null);
  const latestValueRef = useRef("");

  const clearDuplicateFeedback = useCallback(() => {
    if (duplicateClearTimerRef.current) {
      clearTimeout(duplicateClearTimerRef.current);
      duplicateClearTimerRef.current = null;
    }
    if (shakeResetTimerRef.current) {
      clearTimeout(shakeResetTimerRef.current);
      shakeResetTimerRef.current = null;
    }
    setShowDuplicateFeedback(false);
    setShakeActive(false);
  }, []);

  const triggerDuplicateFeedback = useCallback(() => {
    clearDuplicateFeedback();
    setValue("");
    setShowDuplicateFeedback(true);
    setShakeActive(true);
    shakeResetTimerRef.current = setTimeout(() => {
      setShakeActive(false);
      shakeResetTimerRef.current = null;
    }, 400);
    duplicateClearTimerRef.current = setTimeout(() => {
      setShowDuplicateFeedback(false);
      duplicateClearTimerRef.current = null;
    }, 2000);
  }, [clearDuplicateFeedback]);

  const clearAfterSubmit = useCallback(() => {
    setValue("");
    setOpen(false);
    setHighlightIndex(-1);
  }, []);

  /** Every successful guess path ends here: same clear, blur (dismiss keyboard), relaxed layout. */
  const finishSubmit = useCallback(
    (guess: string) => {
      const trimmed = guess.trim();
      if (blurLayoutTimeoutRef.current) {
        clearTimeout(blurLayoutTimeoutRef.current);
        blurLayoutTimeoutRef.current = null;
      }
      setOpen(false);
      onSubmit(trimmed);
      if (!trimmed) return;
      clearAfterSubmit();
      onLayoutBreathingChange?.(true);
      requestAnimationFrame(() => {
        inputRef.current?.blur();
      });
    },
    [onSubmit, clearAfterSubmit, onLayoutBreathingChange]
  );

  const showDropdown = open && filtered.length > 0;
  const shownValue =
    showDropdown && highlightIndex >= 0 ? (filtered[highlightIndex]?.title ?? value) : value;

  const submitCurrent = useCallback(() => {
    finishSubmit(shownValue);
  }, [shownValue, finishSubmit]);

  /** Put a suggestion in the box without spending a guess. Focus is left alone: a closed phone keyboard stays closed. */
  const fillWith = useCallback((title: string) => {
    setValue(title);
    setOpen(false);
    setHighlightIndex(-1);
  }, []);

  useEffect(() => {
    latestValueRef.current = value;
    setHighlightIndex(-1);
  }, [value]);

  useEffect(() => {
    filteredQueryRef.current = null;
    if (!open || disabled) {
      setFiltered([]);
      return;
    }
    const trimmed = value.trim();
    if (normalizeForAutocompleteMatch(trimmed).length < 2) {
      setFiltered([]);
      return;
    }
    const requestId = ++queryRequestIdRef.current;
    const timeoutId = window.setTimeout(async () => {
      try {
        const results = await searchAutocompleteSuggestions(trimmed);
        if (queryRequestIdRef.current !== requestId) return;
        filteredQueryRef.current = trimmed;
        setHighlightIndex(-1);
        setFiltered(results);
      } catch {
        if (queryRequestIdRef.current !== requestId) return;
        setFiltered([]);
      }
    }, 120);
    return () => window.clearTimeout(timeoutId);
  }, [value, open, disabled]);

  useEffect(() => {
    return () => {
      clearDuplicateFeedback();
      if (blurLayoutTimeoutRef.current) {
        clearTimeout(blurLayoutTimeoutRef.current);
      }
    };
  }, [clearDuplicateFeedback]);

  useEffect(() => {
    if (duplicateSignal === lastDuplicateSignalRef.current) return;
    lastDuplicateSignalRef.current = duplicateSignal;
    if (duplicateSignal <= 0) return;
    triggerDuplicateFeedback();
  }, [duplicateSignal, triggerDuplicateFeedback]);

  const handleInputFocus = useCallback(() => {
    clearDuplicateFeedback();
    if (blurLayoutTimeoutRef.current) {
      clearTimeout(blurLayoutTimeoutRef.current);
      blurLayoutTimeoutRef.current = null;
    }
    onLayoutBreathingChange?.(false);
    setOpen(true);
    const el = inputRef.current;
    if (!el) return;
    requestAnimationFrame(() => {
      el.scrollIntoView({ block: "center", inline: "nearest", behavior: "smooth" });
    });
    window.setTimeout(() => {
      el.scrollIntoView({ block: "center", inline: "nearest", behavior: "smooth" });
    }, 160);
  }, [onLayoutBreathingChange, clearDuplicateFeedback]);

  const handleInputBlur = useCallback(() => {
    blurLayoutTimeoutRef.current = setTimeout(() => {
      onLayoutBreathingChange?.(true);
      blurLayoutTimeoutRef.current = null;
    }, 180);
  }, [onLayoutBreathingChange]);

  /**
   * Enter never submits a title the player can't see in the box. A partial title is completed
   * first ("shawsh" → "The Shawshank Redemption") and the next Enter submits it.
   */
  const handleEnter = useCallback(async () => {
    const typed = value.trim();
    if (!open || highlightIndex >= 0 || normalizeForAutocompleteMatch(typed).length < 2) {
      finishSubmit(shownValue);
      return;
    }
    let suggestions = filtered;
    if (filteredQueryRef.current !== typed) {
      try {
        suggestions = await searchAutocompleteSuggestions(typed);
      } catch {
        suggestions = [];
      }
      if (latestValueRef.current.trim() !== typed) return;
    }
    const typedKey = titleKey(typed);
    if (suggestions.length === 0 || suggestions.some((s) => titleKey(s.title) === typedKey)) {
      finishSubmit(typed);
    } else {
      fillWith(suggestions[0]!.title);
    }
  }, [value, open, highlightIndex, shownValue, filtered, finishSubmit, fillWith]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === "Enter") {
        e.preventDefault();
        void handleEnter();
        return;
      }
      if (!showDropdown) return;
      // -1 is the player's own text, so arrowing past either end brings it back.
      switch (e.key) {
        case "ArrowDown":
          e.preventDefault();
          setHighlightIndex((i) => (i + 1 >= filtered.length ? -1 : i + 1));
          break;
        case "ArrowUp":
          e.preventDefault();
          setHighlightIndex((i) => (i < 0 ? filtered.length - 1 : i - 1));
          break;
        case "Escape":
          setOpen(false);
          setHighlightIndex(-1);
          break;
        default:
          break;
      }
    },
    [showDropdown, filtered.length, handleEnter]
  );

  useEffect(() => {
    if (showDropdown && highlightIndex >= 0 && listRef.current) {
      const el = listRef.current.children[highlightIndex] as HTMLElement | undefined;
      el?.scrollIntoView({ block: "nearest", behavior: "auto" });
    }
  }, [showDropdown, highlightIndex]);

  useEffect(() => {
    if (!open) return;
    let tap: { x: number; y: number; hadKeyboard: boolean } | null = null;
    const isOutside = (e: PointerEvent) => !containerRef.current?.contains(e.target as Node | null);
    const close = () => {
      // Keep the suggestion on show, so tapping Guess submits what the player sees.
      setValue(shownValue);
      setOpen(false);
      onLayoutBreathingChange?.(true);
    };
    const handlePointerDown = (e: PointerEvent) => {
      tap = null;
      if (!isOutside(e)) return;
      const onControl = (e.target as Element | null)?.closest?.("button, a, input");
      if (e.pointerType !== "touch" || !showDropdown || onControl) {
        close();
        return;
      }
      tap = {
        x: e.clientX,
        y: e.clientY,
        hadKeyboard: document.activeElement === inputRef.current,
      };
    };
    // On touch, the first tap outside only drops the keyboard, so the list it covered can be
    // scrolled. The next tap closes the list. Dragging the page does neither.
    const handlePointerUp = (e: PointerEvent) => {
      const started = tap;
      tap = null;
      if (!started || Math.hypot(e.clientX - started.x, e.clientY - started.y) > TAP_SLOP_PX) return;
      if (started.hadKeyboard) inputRef.current?.blur();
      else close();
    };
    window.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("pointerup", handlePointerUp);
    return () => {
      window.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("pointerup", handlePointerUp);
    };
  }, [open, showDropdown, shownValue, onLayoutBreathingChange]);

  // Fit the list above the phone keyboard; it grows back when the keyboard closes.
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!showDropdown || !viewport) return;
    const fit = () => {
      const input = inputRef.current;
      if (!input) return;
      const room = viewport.offsetTop + viewport.height - input.getBoundingClientRect().bottom - 12;
      setListMaxHeight(Math.round(Math.min(LIST_MAX_HEIGHT_PX, Math.max(LIST_MIN_HEIGHT_PX, room))));
    };
    fit();
    viewport.addEventListener("resize", fit);
    viewport.addEventListener("scroll", fit);
    window.addEventListener("scroll", fit, true);
    return () => {
      viewport.removeEventListener("resize", fit);
      viewport.removeEventListener("scroll", fit);
      window.removeEventListener("scroll", fit, true);
    };
  }, [showDropdown]);

  const inputClassName = submitInline
    ? "w-full rounded-xl border border-white/15 bg-surface px-4 py-3 text-base text-foreground outline-none transition-[border-color,box-shadow] duration-150 ease-out focus:border-gold/50 focus:ring-2 focus:ring-gold/20 disabled:opacity-50"
    : "w-full rounded-xl border border-white/15 bg-surface px-5 py-4 text-lg text-foreground outline-none transition-[border-color,box-shadow] duration-150 ease-out focus:border-gold/50 focus:ring-2 focus:ring-gold/20 disabled:opacity-50";

  const submitButtonLabel =
    remainingGuesses === undefined
      ? "Guess"
      : remainingGuesses === 1
        ? "Guess · Last Try"
        : `Guess · ${remainingGuesses} left`;

  const fieldBlock = (
    <div ref={containerRef} className={submitInline ? "relative min-w-0 flex-1" : "relative w-full"}>
      <input
        ref={inputRef}
        type="text"
        value={shownValue}
        onChange={(e) => {
          const v = e.target.value;
          setValue(v);
          onInputValueChange?.(v);
          setOpen(true);
        }}
        onFocus={handleInputFocus}
        onBlur={handleInputBlur}
        onKeyDown={handleKeyDown}
        disabled={disabled}
        placeholder={showDuplicateFeedback ? "Already guessed" : placeholder}
        aria-label={ariaLabel}
        aria-autocomplete="list"
        aria-expanded={showDropdown}
        aria-controls="guess-suggestions"
        aria-activedescendant={showDropdown && highlightIndex >= 0 ? `guess-option-${highlightIndex}` : undefined}
        id="guess-input"
        autoComplete="off"
        inputMode="search"
        className={`${inputClassName} ${showDuplicateFeedback ? "placeholder:text-[#C0392B]" : "placeholder:text-muted"} ${
          shakeActive ? "guess-input-shake" : ""
        }`}
      />
      {showDropdown && (
        <ul
          id="guess-suggestions"
          ref={listRef}
          role="listbox"
          className="absolute top-full left-0 right-0 z-10 mt-1 overflow-auto overscroll-contain rounded-xl border border-white/15 bg-surface py-2 backdrop-blur-sm touch-pan-y"
          style={{ maxHeight: listMaxHeight }}
        >
          {filtered.map((item, i) => (
            <li
              key={`${item.tmdbId}-${item.title}-${item.year}`}
              id={`guess-option-${i}`}
              role="option"
              aria-selected={i === highlightIndex}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => fillWith(item.title)}
              className={`cursor-pointer select-none px-5 py-3 text-left text-foreground transition-colors duration-150 ease-out touch-manipulation ${
                i === highlightIndex ? "bg-gold/25 text-gold" : "[@media(hover:hover)_and_(pointer:fine)]:hover:bg-white/10"
              }`}
            >
              <div className="flex items-center justify-between gap-3">
                <span className="break-words">{item.title}</span>
                {item.year > 0 && (
                  <span className={`shrink-0 text-xs ${i === highlightIndex ? "text-gold/90" : "text-muted"}`}>
                    {item.year}
                  </span>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      <style jsx global>{`
        @keyframes inputShake {
          0%,
          100% {
            transform: translateX(0);
          }
          20% {
            transform: translateX(-6px);
          }
          40% {
            transform: translateX(6px);
          }
          60% {
            transform: translateX(-4px);
          }
          80% {
            transform: translateX(4px);
          }
        }
        .guess-input-shake {
          animation: inputShake 300ms var(--ease-in-out);
        }
        @media (prefers-reduced-motion: reduce) {
          .guess-input-shake {
            animation: none;
            border-color: #c0392b;
          }
        }
      `}</style>
    </div>
  );

  if (submitInline && showSubmitButton) {
    return (
      <div className="flex w-full items-stretch gap-2" style={{ gap: 8 }}>
        {fieldBlock}
        <button
          type="button"
          onClick={submitCurrent}
          disabled={disabled}
          className={`shrink-0 whitespace-nowrap rounded-xl bg-gold px-3 py-3 text-sm font-semibold text-background hover:bg-gold/90 disabled:cursor-not-allowed disabled:opacity-50 active:scale-[0.99] ${submitButtonClassName ?? ""} ${submitButtonClassName ? "" : "transition"}`}
          style={{ minWidth: 130 }}
        >
          {submitButtonLabel}
        </button>
      </div>
    );
  }

  return (
    <div className="relative w-full">
      {fieldBlock}
      {showSubmitButton && (
        <button
          type="button"
          onClick={submitCurrent}
          disabled={disabled}
          className={`mt-4 w-full rounded-xl bg-gold py-4 font-semibold text-background transition hover:bg-gold/90 disabled:cursor-not-allowed disabled:opacity-50 active:scale-[0.99] ${submitButtonClassName ?? ""}`}
        >
          {submitButtonLabel}
        </button>
      )}
    </div>
  );
}
