import type Database from 'better-sqlite3';
import type { RegistrationCategory } from '../../src/shared/types.ts';

export const REGISTRATION_CATEGORY_ORDER = [
  'General',
  'VIP',
  'Student',
  'Speaker',
  'Sponsor',
  'Media',
  'Staff',
] as const;

export const DEMO_CATEGORY_BASELINE: Record<
  string,
  { id: string; capacity: number; registered_count: number; waitlist_limit: number }
> = {
  General: { id: 'reg_gen', capacity: 650, registered_count: 584, waitlist_limit: 80 },
  VIP: { id: 'reg_vip', capacity: 120, registered_count: 108, waitlist_limit: 20 },
  Student: { id: 'reg_stu', capacity: 130, registered_count: 126, waitlist_limit: 40 },
  Speaker: { id: 'reg_spk', capacity: 40, registered_count: 30, waitlist_limit: 5 },
  Sponsor: { id: 'reg_spn', capacity: 60, registered_count: 48, waitlist_limit: 10 },
  Media: { id: 'reg_med', capacity: 30, registered_count: 22, waitlist_limit: 10 },
  Staff: { id: 'reg_stf', capacity: 70, registered_count: 64, waitlist_limit: 10 },
};

export function sortRegistrationCategories<T extends { category_name: string }>(categories: T[]): T[] {
  const order = new Map<string, number>(REGISTRATION_CATEGORY_ORDER.map((name, idx) => [name, idx]));
  return [...categories].sort((a, b) => {
    const ia = order.get(a.category_name) ?? 99;
    const ib = order.get(b.category_name) ?? 99;
    return ia - ib || a.category_name.localeCompare(b.category_name);
  });
}

export function getConfirmedAttendeeCountsByCategory(
  db: Database.Database,
  eventId: string,
  liveOnly = false
): Record<string, number> {
  const rows = db
    .prepare(
      `SELECT category, COUNT(*) as c
       FROM attendees
       WHERE event_id = ? AND registration_status = 'Confirmed' ${liveOnly ? 'AND is_demo = 0' : ''}
       GROUP BY category`
    )
    .all(eventId) as Array<{ category: string; c: number }>;

  const map: Record<string, number> = {};
  for (const r of rows) {
    map[r.category] = Number(r.c) || 0;
  }
  return map;
}

export function reconcileEventRegistrationCategories(
  db: Database.Database,
  eventId: string,
  options?: { isDemoRepair?: boolean }
): RegistrationCategory[] {
  const ev = db.prepare('SELECT id, venue_capacity, is_demo FROM events WHERE id = ?').get(eventId) as
    | { id: string; venue_capacity: number; is_demo: number }
    | undefined;
  if (!ev) return [];

  const isDemoEvent = Boolean(ev.is_demo) || options?.isDemoRepair;
  const existing = db
    .prepare('SELECT * FROM registration_categories WHERE event_id = ?')
    .all(eventId) as RegistrationCategory[];
  const byName = new Map(existing.map((c) => [c.category_name, c]));
  const confirmedAll = getConfirmedAttendeeCountsByCategory(db, eventId, false);
  const confirmedLive = getConfirmedAttendeeCountsByCategory(db, eventId, true);

  db.transaction(() => {
    for (const catName of REGISTRATION_CATEGORY_ORDER) {
      const current = byName.get(catName);
      const confirmedCount = confirmedAll[catName] ?? 0;
      const liveCount = confirmedLive[catName] ?? 0;
      const demoBase = isDemoEvent ? DEMO_CATEGORY_BASELINE[catName] : undefined;

      if (!current) {
        const capacity = demoBase?.capacity ?? (catName === 'Sponsor' ? 40 : catName === 'Media' ? 20 : 50);
        const registeredCount = demoBase
          ? Math.max(demoBase.registered_count + liveCount, confirmedCount)
          : confirmedCount;
        const waitlistLimit = demoBase?.waitlist_limit ?? 25;
        const id = demoBase ? `${demoBase.id}_${eventId.slice(-6)}` : `reg_${catName.toLowerCase()}_${Date.now()}`;
        db.prepare(
          `INSERT INTO registration_categories (id, event_id, category_name, capacity, registered_count, waitlist_limit)
           VALUES (?, ?, ?, ?, ?, ?)`
        ).run(id, eventId, catName, capacity, registeredCount, waitlistLimit);
      } else {
        let nextCap = current.capacity;
        let nextReg = Math.max(current.registered_count, confirmedCount);
        let nextWaitlist = current.waitlist_limit;

        // Heal wiped demo counts/tiers if an earlier replan dropped Sponsor/Media or reset counts to 0
        if (demoBase && current.registered_count === 0) {
          nextReg = Math.max(demoBase.registered_count + liveCount, confirmedCount);
          nextCap = Math.max(current.capacity, demoBase.capacity);
          nextWaitlist = Math.max(current.waitlist_limit, demoBase.waitlist_limit);
        }

        if (nextCap !== current.capacity || nextReg !== current.registered_count || nextWaitlist !== current.waitlist_limit) {
          db.prepare(
            `UPDATE registration_categories
             SET capacity = ?, registered_count = ?, waitlist_limit = ?
             WHERE id = ?`
          ).run(nextCap, nextReg, nextWaitlist, current.id);
        }
      }
    }
  })();

  const refreshed = db
    .prepare('SELECT * FROM registration_categories WHERE event_id = ?')
    .all(eventId) as RegistrationCategory[];
  return sortRegistrationCategories(refreshed);
}

export function adjustCategoryCountOnStatusChange(
  db: Database.Database,
  eventId: string,
  categoryName: string,
  prevStatus: string,
  nextStatus: string
): void {
  if (prevStatus === nextStatus) return;
  const cat = db
    .prepare('SELECT * FROM registration_categories WHERE event_id = ? AND category_name = ?')
    .get(eventId, categoryName) as RegistrationCategory | undefined;
  if (!cat) return;

  const confirmedInDb = getConfirmedAttendeeCountsByCategory(db, eventId, false)[categoryName] ?? 0;
  let nextCount = cat.registered_count;

  if (prevStatus !== 'Confirmed' && nextStatus === 'Confirmed') {
    nextCount = Math.max(cat.registered_count + 1, confirmedInDb);
  } else if (prevStatus === 'Confirmed' && nextStatus !== 'Confirmed') {
    nextCount = Math.max(confirmedInDb, cat.registered_count - 1);
  }

  if (nextCount !== cat.registered_count) {
    db.prepare('UPDATE registration_categories SET registered_count = ? WHERE id = ?').run(nextCount, cat.id);
  }
}
