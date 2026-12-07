// entry-edit.ts — the rules behind Day Detail's Edit (the Add flow reopened on
// a logged entry, without the album search): which journal write a save
// becomes, and what the days step warns about before it overwrites anything.
// Plain functions, so the rules are testable without the modal.

import type { Album } from "@/lib/day-of-music/data";

/** What saving an edited entry does, given the days picked for it.
 *  - update: still only its own day — rating / note change in place.
 *  - move: exactly one other day — the same move as drag-and-drop and the
 *    detail's date field, so a day that holds another entry swaps with it.
 *  - relog: several days — logged on each (replacing what they hold, like the
 *    Add flow), and taken off its own day unless that day is still picked. */
export type EntryEditPlan =
  | { kind: "update" }
  | { kind: "move"; to: string }
  | { kind: "relog"; days: string[]; dropOriginal: boolean };

export function planEntryEdit(from: string, picked: Iterable<string>): EntryEditPlan {
  // YYYY-MM-DD sorts lexically, so days[0] is the earliest.
  const days = [...new Set(picked)].sort();
  if (days.length === 1) {
    return days[0] === from ? { kind: "update" } : { kind: "move", to: days[0] };
  }
  return { kind: "relog", days, dropOriginal: !days.includes(from) };
}

/** A picked day that already holds an entry, by the title shown in the warning. */
export type TakenDay = { date: string; title: string };

/** What the days step warns about: the one day a move would swap with, or the
 *  picked days whose entries a save would replace. Null when nothing is in the
 *  way. */
export type DayConflict = { kind: "swap"; day: TakenDay } | { kind: "replace"; days: TakenDay[] };

/**
 * `ownDate` is the day of the entry being edited or replaced — the flow is
 * about that entry, so it is never warned about. `editing` makes a single
 * other day a move (see planEntryEdit), which swaps instead of replacing.
 */
export function dayConflict(
  picked: Iterable<string>,
  albumsByDate: Readonly<Record<string, Pick<Album, "title"> | undefined>>,
  { ownDate, editing = false }: { ownDate?: string; editing?: boolean } = {},
): DayConflict | null {
  const days = [...new Set(picked)].sort();
  const taken: TakenDay[] = [];
  for (const date of days) {
    const there = date === ownDate ? undefined : albumsByDate[date];
    if (there) taken.push({ date, title: there.title });
  }
  if (taken.length === 0) return null;
  if (editing && ownDate && days.length === 1) return { kind: "swap", day: taken[0] };
  return { kind: "replace", days: taken };
}
