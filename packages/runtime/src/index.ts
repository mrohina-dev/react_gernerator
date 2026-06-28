export interface RegistryEntry<T> {
  key: string;
  value: T;
  lazy?: () => Promise<T>;
}

export class DependencyRegistry<T> {
  private readonly entries = new Map<string, RegistryEntry<T>>();

  register(entry: RegistryEntry<T>): void {
    this.entries.set(entry.key, entry);
  }

  async resolve(key: string): Promise<T> {
    const entry = this.entries.get(key);
    if (!entry) throw new Error(`Runtime dependency "${key}" is not registered.`);
    if (entry.lazy) {
      entry.value = await entry.lazy();
      entry.lazy = undefined;
    }
    return entry.value;
  }
}

export interface PaginationRequest {
  pageNumber?: number;
  pageSize?: number;
  search?: string;
  sort?: string;
  filters?: Record<string, unknown>;
}

export const createQueryString = (request: PaginationRequest): URLSearchParams => {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(request)) {
    if (value === undefined || value === null || value === "") continue;
    params.set(key, typeof value === "object" ? JSON.stringify(value) : String(value));
  }
  return params;
};
