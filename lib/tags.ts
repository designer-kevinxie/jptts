import { db, type Phrase } from "./db";
import { deletePhrase } from "./phrases";

export type TagCount = { name: string; count: number };

export function tagCounts(): TagCount[] {
  const rows = db().prepare("SELECT tags FROM phrases").all() as Pick<Phrase, "tags">[];
  const map = new Map<string, number>();
  for (const r of rows) {
    let arr: unknown;
    try {
      arr = JSON.parse(r.tags);
    } catch {
      continue;
    }
    if (!Array.isArray(arr)) continue;
    for (const t of arr) {
      if (typeof t === "string" && t) map.set(t, (map.get(t) ?? 0) + 1);
    }
  }
  return [...map.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "zh"));
}

/**
 * 改写所有句子上的某个标签。to 为空则删除该标签。
 *
 * 标签存的是 JSON 数组字符串，所以只能逐行读出来改再写回。放在事务里，
 * 中途出错不会留下改了一半的状态。
 * 如果目标标签已存在于同一行，合并去重（不会出现重复标签）。
 */
export function renameTag(from: string, to: string): number {
  const target = to.trim();
  const rows = db().prepare("SELECT id, tags FROM phrases").all() as {
    id: string;
    tags: string;
  }[];

  const updates: { id: string; tags: string }[] = [];
  for (const r of rows) {
    let arr: unknown;
    try {
      arr = JSON.parse(r.tags);
    } catch {
      continue;
    }
    if (!Array.isArray(arr)) continue;
    const list = arr.filter((t): t is string => typeof t === "string");
    if (!list.includes(from)) continue;

    const next = target
      ? [...new Set(list.map((t) => (t === from ? target : t)))]
      : list.filter((t) => t !== from);
    updates.push({ id: r.id, tags: JSON.stringify(next) });
  }

  const stmt = db().prepare("UPDATE phrases SET tags = ? WHERE id = ?");
  const run = db().transaction((items: typeof updates) => {
    for (const u of items) stmt.run(u.tags, u.id);
  });
  run(updates);
  return updates.length;
}

/**
 * 删除带某个标签的全部句子（连同合成音频、跟读录音、划词标注）。返回删掉的句数。
 *
 * 逐条走 deletePhrase，这样音频文件也会一起清掉，不会留下孤儿文件。
 */
export function deletePhrasesByTag(name: string): number {
  const rows = db().prepare("SELECT id, tags FROM phrases").all() as {
    id: string;
    tags: string;
  }[];
  const ids = rows
    .filter((r) => {
      try {
        const arr: unknown = JSON.parse(r.tags);
        return Array.isArray(arr) && arr.includes(name);
      } catch {
        return false;
      }
    })
    .map((r) => r.id);
  for (const id of ids) deletePhrase(id);
  return ids.length;
}
