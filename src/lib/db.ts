import { get, set } from 'idb-keyval';

const DIRS_KEY = 'local-music-player-dirs-v2';

export async function saveDirectory(data: any): Promise<void> {
  const dirs = await getDirectories();
  const filtered = dirs.filter((d: any) => d.rootName !== data.rootName);
  filtered.push(data);
  await set(DIRS_KEY, filtered);
}

export async function getDirectories(): Promise<any[]> {
  const dirs = await get(DIRS_KEY);
  return dirs || [];
}

export async function deleteDirectory(rootName: string): Promise<void> {
  const dirs = await getDirectories();
  const updated = dirs.filter((d: any) => d.rootName !== rootName);
  await set(DIRS_KEY, updated);
}

export async function saveDirectories(dirs: any[]): Promise<void> {
  await set(DIRS_KEY, dirs);
}


