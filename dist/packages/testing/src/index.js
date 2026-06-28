export function findArtifact(artifacts, path) {
    const artifact = artifacts.find((item) => item.path === path);
    if (!artifact)
        throw new Error(`Artifact "${path}" was not generated.`);
    return artifact;
}
export function expectNoPlaceholders(artifacts) {
    const offender = artifacts.find((artifact) => /\bTODO\b|throw new Error\("Not implemented"\)/.test(artifact.content));
    if (offender)
        throw new Error(`Artifact "${offender.path}" contains a placeholder.`);
}
//# sourceMappingURL=index.js.map