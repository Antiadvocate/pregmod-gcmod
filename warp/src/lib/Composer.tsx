/**
 * THE MESSAGE BOX. Everywhere you write to someone: her, a ruler, your assistant, a story.
 *
 * It grows with what you write, up to about six lines, then scrolls inside itself, so a long line
 * to her is something you can read back before you send it. The send button sits inside the box
 * rather than beside it, so the box keeps the width of the screen. On a keyboard, Enter sends and
 * Shift+Enter starts a new line; on a phone, Return is a new line and the button sends.
 */
import { useLayoutEffect, useRef, type ReactNode, type RefObject } from "react";
import { ArrowUp, Loader2, Square } from "lucide-react";
import { cx } from "./ui";

const coarse = () => typeof matchMedia !== "undefined" && matchMedia("(pointer: coarse)").matches;

export function Composer({ value, onChange, onSend, placeholder, disabled, busy, onStop, inputRef, onFocus, onBlur, className, after }: {
  value: string;
  onChange: (v: string) => void;
  onSend: () => void;
  placeholder?: string;
  disabled?: boolean;
  /** Waiting on an answer: the send button turns into a stop button when there's onStop. */
  busy?: boolean;
  onStop?: () => void;
  inputRef?: RefObject<HTMLTextAreaElement | null>;
  onFocus?: () => void;
  onBlur?: () => void;
  className?: string;
  /** Small things that belong to the box (a voice switch), drawn inside it, left of send. */
  after?: ReactNode;
}) {
  const own = useRef<HTMLTextAreaElement>(null);
  const ref = inputRef ?? own;
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [value, ref]);
  const can = !!value.trim() && !busy && !disabled;
  return (
    <form className={cx("composer", disabled && "is-disabled", className)} onSubmit={(e) => { e.preventDefault(); if (can) onSend(); }}>
      <textarea
        ref={ref}
        rows={1}
        value={value}
        disabled={disabled}
        placeholder={placeholder}
        enterKeyHint="enter"
        onChange={(e) => onChange(e.target.value)}
        onFocus={onFocus}
        onBlur={onBlur}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && !coarse()) {
            e.preventDefault();
            if (can) onSend();
          }
        }}
      />
      <div className="composer-side">
        {after}
        {busy && onStop
          ? <button type="button" className="composer-send is-stop" onClick={onStop} aria-label="Stop" title="Stop and throw this reply away"><Square size={14} /></button>
          : <button className="composer-send" disabled={!can} aria-label="Send" onMouseDown={(e) => e.preventDefault()}>
              {busy ? <Loader2 size={16} className="animate-spin" /> : <ArrowUp size={18} strokeWidth={2.25} />}
            </button>}
      </div>
    </form>
  );
}
