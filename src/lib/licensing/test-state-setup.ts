import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

export default async function setup() {
  const directory = await mkdtemp(join(tmpdir(), "woodesk-license-vitest-"));
  const previous = process.env.WOODESK_LICENSE_STATE_FILE;
  process.env.WOODESK_LICENSE_STATE_FILE = join(directory, "last-seen.json");
  return async () => {
    if (previous === undefined) delete process.env.WOODESK_LICENSE_STATE_FILE;
    else process.env.WOODESK_LICENSE_STATE_FILE = previous;
    await rm(directory, { recursive: true, force: true });
  };
}
