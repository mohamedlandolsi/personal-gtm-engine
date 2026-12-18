"use client";

import { useEffect, useEffectEvent, useRef, useState, useTransition } from "react";
import { ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { saveLabel } from "@/app/(console)/lab/bakeoff/actions";
import { NOTE_MAX, type LabelItem } from "@/lib/bakeoff";
import { toastError } from "@/lib/feedback";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

// Blind label queue (Sprint 19). It knows blind codes and facts only, see lib/bakeoff.ts.

type Form = { correct: boolean | null; relevant: number | null; stale: boolean; masked: boolean; note: string };
type Show = "todo" | "done";

const GUIDE: Record<string, string> = {
  L1: "Correct: the facts match the job post. Stale: the posting is closed.",
  L2: "Correct: the facts match the company page, above all the size. Stale: the page is out of date.",
  L3: "Correct: the source is about this company and the date matches. Stale: the news is outside the 90 days before the run.",
  L4: "Correct: this is the right person at this company. Stale: they have left.",
  L5: "Correct: the title and employer match the profile. Stale: they have left the company.",
};
const RELEVANCE = [
  { value: 0, label: "0 None" },
  { value: 1, label: "1 Maybe" },
  { value: 2, label: "2 Strong" },
];

// A confirmed label shows itself; otherwise Claude's proposal fills the buttons, without its note.
function startForm(it: LabelItem): Form {
  const v = it.confirmed ? it : it.hint;
  return {
    correct: v?.correct ?? null,
    relevant: v?.relevant ?? null,
    stale: v?.stale ?? false,
    masked: v?.masked ?? false,
    note: it.note,
  };
}

function hintWords(h: NonNullable<LabelItem["hint"]>): string {
  return [
    h.correct === null ? null : h.correct ? "correct" : "wrong",
    h.relevant === null ? null : `relevance ${h.relevant}`,
    h.stale ? "stale" : null,
    h.masked ? "masked" : null,
  ]
    .filter(Boolean)
    .join(", ");
}

function Kbd({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="ml-1 hidden rounded border border-current/30 px-1 font-sans text-[0.6875rem] leading-4 opacity-70 lg:inline">
      {children}
    </kbd>
  );
}

function Choice({
  on,
  onClick,
  disabled,
  children,
}: {
  on: boolean;
  onClick: () => void;
  disabled: boolean;
  children: React.ReactNode;
}) {
  return (
    <Button
      variant={on ? "default" : "outline"}
      aria-pressed={on}
      disabled={disabled}
      onClick={onClick}
      className="h-11 min-w-0 flex-1 rounded-md sm:h-9"
    >
      {children}
    </Button>
  );
}

function Fact({ term, children }: { term: string; children: React.ReactNode }) {
  if (children === null || children === undefined || children === "") return null;
  return (
    <div className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-3">
      <dt className="text-[0.8125rem] leading-[1.6] font-medium text-muted-foreground">{term}</dt>
      <dd className="tabular wrap-anywhere whitespace-pre-line">{children}</dd>
    </div>
  );
}

export function LabelQueue({ items }: { items: LabelItem[] }) {
  const [show, setShow] = useState<Show>(items.some((i) => !i.confirmed) ? "todo" : "done");
  const [code, setCode] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, Form>>({});
  const [pending, startTransition] = useTransition();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const articleRef = useRef<HTMLElement>(null);
  const moved = useRef(false);

  const todo = items.filter((i) => !i.confirmed);
  const done = items.filter((i) => i.confirmed);
  const list = show === "todo" ? todo : done;
  const index = Math.max(0, list.findIndex((i) => i.code === code));
  const item: LabelItem | undefined = list[index];
  const form = item ? (drafts[item.code] ?? startForm(item)) : null;
  const ready = form !== null && form.correct !== null && (!form.correct || form.relevant !== null);

  // Bring the next item to the top after a move, and give screen readers its name.
  const shown = item?.code;
  useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    // Phones: straight to the item, past the filters. Wider screens show both at once.
    if (window.matchMedia("(max-width: 639px)").matches) articleRef.current?.scrollIntoView({ block: "start" });
    else window.scrollTo({ top: 0 });
    headingRef.current?.focus({ preventScroll: true });
  }, [shown]);

  function set(patch: Partial<Form>) {
    if (!item || !form) return;
    setDrafts((d) => ({ ...d, [item.code]: { ...form, ...patch } }));
  }

  function go(step: 1 | -1) {
    const next = list[index + step];
    if (!next) return;
    moved.current = true;
    setCode(next.code);
  }

  function switchTo(next: Show) {
    setShow(next);
    setCode(null);
  }

  function save() {
    if (!item || !form || form.correct === null || !ready || pending) return;
    const { code: saved } = item;
    const { correct, relevant, stale, masked, note } = form;
    const next = list[index + 1] ?? (show === "todo" ? list.find((i) => i.code !== saved) : undefined);
    startTransition(async () => {
      const res = await saveLabel({ code: saved, correct, relevant, stale, masked, note });
      if (!res.ok) {
        toastError(res.error);
        return;
      }
      toast.success("Label saved");
      moved.current = next !== undefined;
      startTransition(() => {
        setDrafts((d) => Object.fromEntries(Object.entries(d).filter(([k]) => k !== saved)));
        if (next) setCode(next.code);
      });
    });
  }

  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey || pending || !item || !form) return;
    const el = e.target as HTMLElement | null;
    if (el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName))) return;
    const key = e.key.toLowerCase();
    if (key === "c") set({ correct: true });
    else if (key === "w") set({ correct: false });
    else if (key === "0" || key === "1" || key === "2") set({ relevant: Number(key) });
    else if (key === "s") set({ stale: !form.stale });
    else if (key === "m") set({ masked: !form.masked });
    else if (key === "j") go(1);
    else if (key === "k") go(-1);
    else if (key === "enter" && !el?.closest("button, a")) save();
    else return;
    e.preventDefault();
  });
  useEffect(() => {
    const handler = (e: KeyboardEvent) => onKey(e);
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div role="group" aria-label="Which items" className="grid w-full grid-cols-2 gap-1 rounded-md bg-secondary p-1 sm:flex sm:w-fit">
          {([["todo", "To label", todo.length], ["done", "Confirmed", done.length]] as const).map(([key, label, count]) => (
            <button
              key={key}
              type="button"
              aria-pressed={show === key}
              disabled={pending}
              onClick={() => switchTo(key)}
              className={cn(
                "flex h-11 items-center justify-center gap-1.5 rounded border border-transparent px-2.5 text-[0.8125rem] font-medium text-muted-foreground sm:h-8",
                show === key && "border-border bg-card text-foreground",
              )}
            >
              {label}
              <span className="tabular text-ink-3">{count}</span>
            </button>
          ))}
        </div>
        {item ? (
          <p className="tabular text-[0.8125rem] text-ink-3">
            Item {index + 1} of {list.length}, code <span className="font-mono">{item.code}</span>
          </p>
        ) : null}
      </div>

      {!item || !form ? (
        <p className="rounded-lg border bg-card px-4 py-8 text-center">
          {show === "todo" ? "Every label in this lane is confirmed." : "No confirmed labels in this lane yet."}
        </p>
      ) : (
        <div className="grid gap-4 pb-16 sm:pb-0 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
          <article ref={articleRef} className="scroll-mt-16 space-y-4 rounded-lg border bg-card p-4 sm:p-6">
            <div className="space-y-1">
              <h2 ref={headingRef} tabIndex={-1} className="text-[1.0625rem] leading-snug font-medium wrap-anywhere focus-visible:outline-none!">
                {item.title ?? item.company ?? "No title"}
              </h2>
              {item.title && item.company ? <p className="text-muted-foreground wrap-anywhere">{item.company}</p> : null}
            </div>
            {item.link ? (
              <a
                href={item.link}
                target="_blank"
                rel="noopener noreferrer"
                referrerPolicy="no-referrer"
                className="inline-flex min-h-11 items-center gap-1.5 font-medium underline underline-offset-4 sm:min-h-0"
              >
                Open the source
                <ExternalLink className="size-3.5 shrink-0" aria-hidden />
              </a>
            ) : (
              <p className="text-muted-foreground">This item has no source link.</p>
            )}
            {item.check ? <p className="font-medium">{item.check}</p> : null}
            <dl className="space-y-2 text-[0.9375rem]">
              <Fact term="Person">{item.person}</Fact>
              <Fact term="Headline">{item.headline}</Fact>
              <Fact term="Posted">{item.posted}</Fact>
              <Fact term="Publisher">{item.publisher}</Fact>
              <Fact term="Location">{item.location}</Fact>
              <Fact term="Website">{item.website}</Fact>
              <Fact term="Employees">{item.size === null ? null : item.size.toLocaleString("en-US")}</Fact>
              <Fact term="Country">{item.country}</Fact>
              <Fact term="Description">{item.description}</Fact>
            </dl>
          </article>

          <section aria-label="Your label" className="space-y-4 rounded-lg border bg-card p-4 lg:sticky lg:top-18">
            {item.hint ? (
              <div className="space-y-1 rounded-md bg-secondary p-3 text-[0.8125rem]">
                <p>
                  <span className="font-medium">Claude proposes:</span> {hintWords(item.hint) || "no verdict"}
                </p>
                {item.hint.note ? <p className="text-muted-foreground wrap-anywhere">{item.hint.note}</p> : null}
              </div>
            ) : null}
            <p className="text-[0.8125rem] text-muted-foreground">{GUIDE[item.lane]}</p>
            <div role="group" aria-label="Correct or wrong" className="flex gap-2">
              <Choice on={form.correct === true} disabled={pending} onClick={() => set({ correct: true })}>
                Correct<Kbd>C</Kbd>
              </Choice>
              <Choice on={form.correct === false} disabled={pending} onClick={() => set({ correct: false })}>
                Wrong<Kbd>W</Kbd>
              </Choice>
            </div>
            <div className="space-y-1.5">
              <p className="text-[0.8125rem] font-medium" id="relevance-label">
                Relevance, how well it fits your ideal customer{form.correct === false ? " (optional)" : ""}
              </p>
              <div role="group" aria-labelledby="relevance-label" className="flex gap-2">
                {RELEVANCE.map((r) => (
                  <Choice key={r.value} on={form.relevant === r.value} disabled={pending} onClick={() => set({ relevant: r.value })}>
                    {r.label}
                  </Choice>
                ))}
              </div>
            </div>
            <div className="space-y-1.5">
              <div role="group" aria-label="Flags" className="flex gap-2">
                <Choice on={form.stale} disabled={pending} onClick={() => set({ stale: !form.stale })}>
                  Stale<Kbd>S</Kbd>
                </Choice>
                <Choice on={form.masked} disabled={pending} onClick={() => set({ masked: !form.masked })}>
                  Masked<Kbd>M</Kbd>
                </Choice>
              </div>
              <p className="text-[0.8125rem] text-muted-foreground">Masked: the page hides the fact, for example behind a login.</p>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="label-note" className="text-[0.8125rem] font-medium">
                Note (optional)
              </label>
              <Textarea
                id="label-note"
                value={form.note}
                maxLength={NOTE_MAX}
                disabled={pending}
                onChange={(e) => set({ note: e.target.value })}
              />
            </div>
            {/* Phones: fixed above the tab bar (h-14). From sm up: the last row of the panel. */}
            <div className="fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-30 border-t bg-popover px-3 py-2 shadow-lg sm:static sm:z-auto sm:border-0 sm:bg-transparent sm:p-0 sm:shadow-none">
              <div className="flex items-center gap-2">
                <Button className="h-11 flex-[2] sm:h-9" disabled={!ready || pending} onClick={save}>
                  {pending ? "Saving" : "Save label"}
                  <Kbd>Enter</Kbd>
                </Button>
                <Button variant="outline" className="h-11 flex-1 sm:h-9" disabled={index === 0 || pending} onClick={() => go(-1)}>
                  Previous
                </Button>
                <Button variant="outline" className="h-11 flex-1 sm:h-9" disabled={index >= list.length - 1 || pending} onClick={() => go(1)}>
                  Next
                </Button>
              </div>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
