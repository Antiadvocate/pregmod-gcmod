/**
 * A PICTURE IN THE STORY.
 *
 * Wherever a scene is read, its picture sits in it, where it happened. Tap it to see it full size;
 * tap again, or Escape, to go back.
 */
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Loader2, X } from "lucide-react";
import { cx } from "../lib/ui";

export default function SceneImage({ src, className, painting, note }: { src?: string; className?: string; painting?: boolean; note?: string }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [open]);
  if (!src) return painting ? <div className={cx("flex items-center gap-2 dim text-[13px] my-2", className)}><Loader2 size={13} className="animate-spin" /> {note || "painting it"}</div> : null;
  return (
    <>
      <button type="button" className={cx("block w-full my-3 cursor-zoom-in", className)} onClick={() => setOpen(true)} aria-label="Show the picture full size">
        <img src={src} alt="" className="w-full max-h-[420px] object-cover rounded-lg" />
      </button>
      {open ? createPortal(
        <div className="fixed inset-0 z-[100] bg-black/90 flex items-center justify-center p-3 cursor-zoom-out" onClick={() => setOpen(false)} role="dialog" aria-modal="true">
          <img src={src} alt="" className="max-w-full max-h-full object-contain rounded" />
          <button type="button" className="absolute top-3 right-3 btn btn-ghost btn-sm" onClick={() => setOpen(false)} aria-label="close"><X size={18} /></button>
        </div>, document.body) : null}
    </>
  );
}
