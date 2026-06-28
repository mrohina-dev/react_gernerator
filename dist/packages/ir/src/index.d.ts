export type HttpMethod = "get" | "post" | "put" | "patch" | "delete" | "head" | "options" | "trace";
export type FieldKind = "string" | "number" | "integer" | "boolean" | "date" | "dateTime" | "file" | "array" | "object" | "enum" | "union" | "unknown";
export interface PermissionModel {
    roles: string[];
    permissions: string[];
}
export interface FieldModel {
    name: string;
    typeName: string;
    kind: FieldKind;
    required: boolean;
    nullable: boolean;
    readOnly: boolean;
    writeOnly: boolean;
    description?: string;
    enumValues?: Array<string | number | boolean>;
    fields?: FieldModel[];
    item?: FieldModel;
    union?: FieldModel[];
    discriminator?: string;
    refName?: string;
}
export interface EntityModel {
    name: string;
    fields: FieldModel[];
    description?: string;
    circular: boolean;
    discriminator?: string;
    variants: string[];
}
export interface OperationParameterModel extends FieldModel {
    location: "path" | "query" | "header" | "cookie";
}
export interface OperationModel {
    id: string;
    method: HttpMethod;
    path: string;
    tag: string;
    summary?: string;
    description?: string;
    permissions: PermissionModel;
    parameters: OperationParameterModel[];
    requestBody?: FieldModel;
    response?: FieldModel;
    isList: boolean;
    isCreate: boolean;
    isUpdate: boolean;
    isDelete: boolean;
    isDetail: boolean;
}
export interface ServiceModel {
    name: string;
    tag: string;
    basePath: string;
    operations: OperationModel[];
}
export interface RouteModel {
    id: string;
    path: string;
    name: string;
    entity?: string;
    operation?: string;
    componentName: string;
    lazy: boolean;
    layout?: string;
    permissions: PermissionModel;
    children: RouteModel[];
    meta: {
        breadcrumb: string[];
        sidebar?: string;
        menuGroup?: string;
    };
}
export interface FormModel {
    name: string;
    entity: string;
    mode: "create" | "edit" | "search";
    fields: FieldModel[];
    submitOperation?: string;
}
export interface TableModel {
    name: string;
    entity: string;
    columns: FieldModel[];
    listOperation?: string;
    rowActions: string[];
}
export interface LayoutModel {
    name: string;
    routePrefix: string;
    navigation: RouteModel[];
}
export interface OpenApiIR {
    source: {
        title: string;
        version: string;
        openapiVersion: string;
    };
    entities: EntityModel[];
    operations: OperationModel[];
    services: ServiceModel[];
    routes: RouteModel[];
    forms: FormModel[];
    tables: TableModel[];
    permissions: PermissionModel[];
    layouts: LayoutModel[];
    diagnostics: Diagnostic[];
}
export interface Diagnostic {
    level: "info" | "warning" | "error";
    code: string;
    message: string;
    path?: string;
}
export declare const emptyPermissions: () => PermissionModel;
//# sourceMappingURL=index.d.ts.map