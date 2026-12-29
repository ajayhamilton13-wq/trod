import { DatabaseSync } from 'node:sqlite';
export function openDatabaseSync() {
  const db = new DatabaseSync(':memory:');
  return {
    execSync: (s: string) => db.exec(s),
    getFirstSync: (s: string, ...a: any[]) => { const r = db.prepare(s).get(...a); return r ? { ...r } : null; },
    getAllSync: (s: string, ...a: any[]) => db.prepare(s).all(...a).map((r) => ({ ...r })),
    runSync: (s: string, ...a: any[]) => { const r = db.prepare(s).run(...a); return { lastInsertRowId: Number(r.lastInsertRowid) }; },
    withTransactionSync: (f: () => void) => { db.exec('BEGIN'); try { f(); db.exec('COMMIT'); } catch (e) { db.exec('ROLLBACK'); throw e; } },
  };
}
