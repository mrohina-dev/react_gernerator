import type { FileArtifact } from "@openapi-platform/core";

export function findArtifact(artifacts: FileArtifact[], path: string): FileArtifact {
  const artifact = artifacts.find((item) => item.path === path);
  if (!artifact) throw new Error(`Artifact "${path}" was not generated.`);
  return artifact;
}

export function expectNoPlaceholders(artifacts: FileArtifact[]): void {
  const offender = artifacts.find((artifact) => /\bTODO\b|throw new Error\("Not implemented"\)/.test(artifact.content));
  if (offender) throw new Error(`Artifact "${offender.path}" contains a placeholder.`);
}
