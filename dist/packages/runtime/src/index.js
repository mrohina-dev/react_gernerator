export class DependencyRegistry {
    entries = new Map();
    register(entry) {
        this.entries.set(entry.key, entry);
    }
    async resolve(key) {
        const entry = this.entries.get(key);
        if (!entry)
            throw new Error(`Runtime dependency "${key}" is not registered.`);
        if (entry.lazy) {
            entry.value = await entry.lazy();
            entry.lazy = undefined;
        }
        return entry.value;
    }
}
export const createQueryString = (request) => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(request)) {
        if (value === undefined || value === null || value === "")
            continue;
        params.set(key, typeof value === "object" ? JSON.stringify(value) : String(value));
    }
    return params;
};
//# sourceMappingURL=index.js.map