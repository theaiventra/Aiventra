"use client";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { ExternalLink, Settings as Gear, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { AiModelSettings } from "@/components/AiModelSettings";
import { Label } from "@/components/ui";
import { AI_EVENT, hasChoice, loadAiChoice, type AiChoice } from "@/lib/ai";

/* Settings from anywhere.
   On the landing page the gear simply goes to /settings. On onboarding and the
   interview it opens a panel over the page instead: the interview restarts from
   question one when its page is left, and the onboarding form is not saved until
   it is submitted, so a plain link there would throw a founder's work away. */

const trigger =
  "inline-flex h-6 items-center gap-1.5 rounded px-2 font-mono text-mono-sm uppercase text-ink-500 dark:text-ink-400 " +
  "transition-colors hover:bg-ink-100 hover:text-ink-950 dark:hover:bg-ink-900 dark:hover:text-ink-100";

/** The model choice saved in this browser, kept current as it changes —
    in this tab (the panel) or another one (the Settings page in a new tab). */
export function useAiChoice(): AiChoice {
  const [choice, setChoice] = useState<AiChoice>({});
  useEffect(() => {
    const read = () => setChoice(loadAiChoice());
    read();
    window.addEventListener(AI_EVENT, read);
    window.addEventListener("storage", read);
    return () => {
      window.removeEventListener(AI_EVENT, read);
      window.removeEventListener("storage", read);
    };
  }, []);
  return choice;
}

function GearIcon({ marked }: { marked: boolean }) {
  return (
    <span className="relative inline-flex">
      <Gear size={12} aria-hidden="true" />
      {/* A dot when a model other than the default is chosen. */}
      {marked && <span className="absolute -right-1 -top-1 h-1.5 w-1.5 rounded-full bg-accent-500" aria-hidden="true" />}
    </span>
  );
}

/** Goes to the Settings page. For pages with nothing to lose. */
export function SettingsLink() {
  const marked = hasChoice(useAiChoice());
  return (
    <Link href="/settings" className={trigger}>
      <GearIcon marked={marked} /> Settings
    </Link>
  );
}

/** Opens the panel. The label hides on narrow screens, where headers are tight. */
export function SettingsTrigger({ onClick }: { onClick: () => void }) {
  const marked = hasChoice(useAiChoice());
  return (
    <button type="button" onClick={onClick} className={trigger} aria-haspopup="dialog" aria-label="Settings">
      <GearIcon marked={marked} /> <span className="hidden sm:inline">Settings</span>
    </button>
  );
}

/** Settings over the current page. Nothing underneath is touched. */
export function SettingsPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex justify-end bg-ink-950/25 backdrop-blur-sm"
          onClick={onClose}
        >
          <motion.aside
            initial={{ x: 40, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: 40, opacity: 0 }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="h-full w-full max-w-[440px] overflow-y-auto border-l border-ink-200 bg-ink-50 px-7 py-6 dark:border-ink-800 dark:bg-ink-950"
            role="dialog" aria-modal="true" aria-label="Settings"
          >
            <div className="flex items-start justify-between">
              <h2 className="text-h2 text-ink-950 dark:text-ink-50">Settings</h2>
              <button onClick={onClose} aria-label="Close settings" autoFocus
                className="grid h-7 w-7 place-items-center rounded text-ink-400 hover:bg-ink-100 hover:text-ink-950 dark:hover:bg-ink-900 dark:hover:text-ink-100">
                <X size={15} />
              </button>
            </div>
            <p className="mt-2 text-sm text-ink-500 dark:text-ink-400">
              Changes apply from the next question. Nothing you have answered is lost.
            </p>

            <div className="mt-8">
              <Label>AI model</Label>
              <AiModelSettings compact />
            </div>

            <div className="mt-6 border-t border-ink-200 pt-5 dark:border-ink-800">
              <a href="/settings" target="_blank" rel="noopener"
                className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-900 underline underline-offset-4 hover:text-accent-600 dark:text-ink-100 dark:hover:text-accent-400">
                All settings <ExternalLink size={13} aria-hidden="true" />
              </a>
              <p className="mt-1 text-xs text-ink-500 dark:text-ink-400">Opens in a new tab, so you keep your place here.</p>
            </div>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** Trigger and panel together, for pages that need nothing else from them. */
export function SettingsButton() {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  return (
    <>
      <SettingsTrigger onClick={() => setOpen(true)} />
      <SettingsPanel open={open} onClose={close} />
    </>
  );
}
