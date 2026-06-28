export interface RegistryEntry<T> {
    key: string;
    value: T;
    lazy?: () => Promise<T>;
}
export declare class DependencyRegistry<T> {
    private readonly entries;
    register(entry: RegistryEntry<T>): void;
    resolve(key: string): Promise<T>;
}
export interface PaginationRequest {
    pageNumber?: number;
    pageSize?: number;
    search?: string;
    sort?: string;
    filters?: Record<string, unknown>;
}
export declare const createQueryString: (request: PaginationRequest) => URLSearchParams;
//# sourceMappingURL=index.d.ts.map