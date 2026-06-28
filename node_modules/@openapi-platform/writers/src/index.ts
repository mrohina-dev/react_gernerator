import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { dirname, relative, resolve } from "node:path";
import type { FileArtifact, Logger, WriteSummary } from "@openapi-platform/core";

export interface WriterOptions {
  output: string;
  dryRun?: boolean;
  diff?: boolean;
  rollback?: boolean;
  protectedRegionPrefix?: string;
  logger?: Logger;
}

export async function writeArtifacts(artifacts: FileArtifact[], options: WriterOptions): Promise<WriteSummary> {
  const summary: WriteSummary = { written: 0, skipped: 0, merged: 0, conflicts: 0, artifacts };
  const backups: Array<{ file: string; backup: string }> = [];
  try {
    for (const artifact of artifacts) {
      const target = resolve(options.output, artifact.path);
      if (!isInside(resolve(options.output), target)) throw new Error(`Refusing to write outside output root: ${artifact.path}`);
      const existing = await readMaybe(target);
      const strategy = artifact.strategy ?? (artifact.overwrite === false ? "skip" : "replace");
      if (strategy === "skip" && existing !== undefined) {
        summary.skipped += 1;
        continue;
      }
      const next = strategy === "merge" && existing !== undefined ? mergeProtected(existing, artifact.content, options.protectedRegionPrefix ?? "openapi-platform") : artifact.content;
      if (next === existing) {
        summary.skipped += 1;
        continue;
      }
      if (options.diff) options.logger?.info(`Changed ${artifact.path}`, createDiff(existing ?? "", next));
      if (options.dryRun) {
        summary.written += 1;
        continue;
      }
      await mkdir(dirname(target), { recursive: true });
      if (existing !== undefined && options.rollback) {
        const backup = `${target}.bak-${Date.now()}`;
        await writeFile(backup, existing);
        backups.push({ file: target, backup });
      }
      await writeFile(target, next);
      if (strategy === "merge" && existing !== undefined) summary.merged += 1;
      summary.written += 1;
    }
    return summary;
  } catch (error) {
    summary.conflicts += 1;
    if (options.rollback) {
      for (const backup of backups.reverse()) {
        await rename(backup.backup, backup.file).catch(() => undefined);
      }
    }
    throw error;
  } finally {
    if (!options.rollback) {
      await Promise.all(backups.map((backup) => rm(backup.backup, { force: true })));
    }
  }
}

export function mergeProtected(existing: string, generated: string, prefix: string): string {
  const regions = extractProtectedRegions(existing, prefix);
  let next = generated;
  for (const [name, content] of regions) {
    const pattern = protectedRegionPattern(prefix, name);
    next = next.replace(pattern, `$1${content}$3`);
  }
  return next;
}

function extractProtectedRegions(content: string, prefix: string): Map<string, string> {
  const regions = new Map<string, string>();
  const pattern = protectedRegionPattern(prefix, "([^\\s]+)");
  for (const match of content.matchAll(pattern)) {
    regions.set(match[2] ?? "", match[3] ?? "");
  }
  return regions;
}

function protectedRegionPattern(prefix: string, name: string): RegExp {
  return new RegExp(`(\\/\\/ ${prefix}:region ${name}\\n)([\\s\\S]*?)(\\/\\/ ${prefix}:endregion ${name})`, "g");
}

async function readMaybe(path: string): Promise<string | undefined> {
  try {
    return await readFile(path, "utf8");
  } catch {
    return undefined;
  }
}

function isInside(root: string, target: string): boolean {
  const path = relative(root, target);
  return path === "" || (!path.startsWith("..") && !resolve(path).startsWith(".."));
}

function createDiff(before: string, after: string): { beforeBytes: number; afterBytes: number } {
  return { beforeBytes: Buffer.byteLength(before), afterBytes: Buffer.byteLength(after) };
}
