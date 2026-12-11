// Stored lab titles start "Day 09.01: …" so the admin portal and the /labs day groups know the course day. Learners, many of
// whom take no course, get the title without it (docs/architecture/labs-level-tables.md section 8). Pure.
export const dayOf = (title: string): number | null => { const m = /^day\s*(\d{1,3})(?!\d)/i.exec(title.trim()); return m ? Number(m[1]) : null; };

// The prefix goes only when a ":" or dash and some text follow it; any other title is returned as it is.
export function splitDayTitle(title: string): { day: number | null; title: string } {
  const m = /^day\s*\d{1,3}(?:\.\d{1,3})?\s*[:–—-]\s*(\S.*)$/i.exec(title.trim());
  return { day: dayOf(title), title: m ? m[1] : title };
}
