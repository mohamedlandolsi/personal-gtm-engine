"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { NOTE_MAX } from "@/lib/bakeoff";
import { sql } from "@/lib/db";
import { requireSession } from "@/lib/session";
import type { ActionResult } from "../../queue/actions";

// Sprint 19: the label queue writes only through bk_save_label() in Postgres, by blind code.
// labeled_by is fixed here and never read from the browser: only confirmed labels count in the score.
const LabelInput = z
  .object({
    code: z.string().regex(/^[0-9a-z]{4,32}$/),
    correct: z.boolean(),
    relevant: z.number().int().min(0).max(2).nullable(),
    stale: z.boolean(),
    masked: z.boolean(),
    note: z.string().trim().max(NOTE_MAX),
  })
  .refine((v) => !v.correct || v.relevant !== null);

export async function saveLabel(input: z.input<typeof LabelInput>): Promise<ActionResult> {
  await requireSession();
  const parsed = LabelInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid_label: pick correct or wrong, and a relevance for a correct item" };
  const { code, correct, relevant, stale, masked, note } = parsed.data;
  const label = JSON.stringify({
    blind_code: code,
    correct,
    relevant,
    stale,
    masked,
    note: note || null,
    labeled_by: "mohamed",
  });
  try {
    const [row] = (await sql`select bk_save_label(${label}::jsonb)::int as saved`) as { saved: number }[];
    if (row?.saved !== 1) return { ok: false, error: "label_not_found: no queue item has this code" };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "db_error" };
  }
  revalidatePath("/lab/bakeoff");
  return { ok: true };
}
