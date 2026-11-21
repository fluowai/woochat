import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

const RELATIVE_FILE = join('.woodesk', 'license', 'last-seen.json');

let writeQueue: Promise<void> = Promise.resolve();

function storePath(): string {
  return process.env.WOODESK_LICENSE_STATE_FILE || join(process.cwd(), RELATIVE_FILE);
}

type LastSeenStore = Record<string, string>;

async function readStore(): Promise<LastSeenStore> {
  try {
    const raw = await readFile(storePath(), 'utf8');
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }
    const store: LastSeenStore = {};
    for (const [installationId, value] of Object.entries(
      parsed as Record<string, unknown>,
    )) {
      if (typeof value === 'string' && !Number.isNaN(Date.parse(value))) {
        store[installationId] = value;
      }
    }
    return store;
  } catch {
    return {};
  }
}

async function writeStore(store: LastSeenStore): Promise<boolean> {
  try {
    const target = storePath();
    await mkdir(dirname(target), { recursive: true });
    const temp = `${target}.${randomUUID()}.tmp`;
    await writeFile(temp, JSON.stringify(store, null, 2), 'utf8');
    await rename(temp, target);
    return true;
  } catch {
    return false;
  }
}

async function mutateStore(
  mutate: (store: LastSeenStore) => boolean,
): Promise<boolean> {
  const task = writeQueue.then(async () => {
    const store = await readStore();
    if (!mutate(store)) return true;
    return writeStore(store);
  });
  writeQueue = task.then(
    () => undefined,
    () => undefined,
  );
  return task;
}

export async function getLastSeen(installationId: string): Promise<Date | null> {
  if (!installationId) return null;
  const store = await readStore();
  const raw = store[installationId];
  if (!raw) return null;
  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? null : date;
}

export async function recordLastSeen(
  installationId: string,
  now: Date,
): Promise<boolean> {
  if (!installationId || Number.isNaN(now.getTime())) return false;
  return mutateStore((store) => {
    const current = store[installationId];
    if (current) {
      const currentDate = new Date(current);
      if (
        !Number.isNaN(currentDate.getTime()) &&
        now.getTime() <= currentDate.getTime()
      ) {
        return false;
      }
    }
    store[installationId] = now.toISOString();
    return true;
  });
}
