import { describe, expect, it } from "vitest";
import { ConsoleLogger, InMemoryTemplateRegistry, ServiceContainer, createDefaultConfig, runGeneratorPipeline } from "@openapi-platform/core";
import { enterpriseReactGenerators } from "./index.js";
describe("enterpriseReactGenerators", () => {
    it("generates TypeScript services and React surfaces", async () => {
        const ir = {
            source: { title: "Test", version: "1.0.0", openapiVersion: "3.0.3" },
            entities: [
                {
                    name: "Pet",
                    circular: false,
                    variants: [],
                    fields: [
                        { name: "id", typeName: "string", kind: "string", required: true, nullable: false, readOnly: false, writeOnly: false },
                        { name: "name", typeName: "string", kind: "string", required: true, nullable: false, readOnly: false, writeOnly: false }
                    ]
                }
            ],
            operations: [
                {
                    id: "listPets",
                    method: "get",
                    path: "/pets",
                    tag: "Pet",
                    permissions: { roles: [], permissions: [] },
                    parameters: [],
                    response: {
                        name: "response",
                        typeName: "Pet[]",
                        kind: "array",
                        required: true,
                        nullable: false,
                        readOnly: false,
                        writeOnly: false,
                        item: { name: "item", typeName: "Pet", kind: "object", required: true, nullable: false, readOnly: false, writeOnly: false, refName: "Pet" }
                    },
                    isList: true,
                    isCreate: false,
                    isUpdate: false,
                    isDelete: false,
                    isDetail: false
                }
            ],
            services: [
                {
                    name: "PetService",
                    tag: "Pet",
                    basePath: "/pets",
                    operations: [
                        {
                            id: "listPets",
                            method: "get",
                            path: "/pets",
                            tag: "Pet",
                            permissions: { roles: [], permissions: [] },
                            parameters: [],
                            isList: true,
                            isCreate: false,
                            isUpdate: false,
                            isDelete: false,
                            isDetail: false
                        }
                    ]
                }
            ],
            routes: [
                {
                    id: "Pet.listPets",
                    path: "/pet",
                    name: "listPets",
                    entity: "Pet",
                    operation: "listPets",
                    componentName: "ListPetsPage",
                    lazy: true,
                    layout: "DashboardLayout",
                    permissions: { roles: [], permissions: [] },
                    children: [],
                    meta: { breadcrumb: ["Pet", "listPets"], sidebar: "Pet" }
                }
            ],
            forms: [{ name: "PetCreateForm", entity: "Pet", mode: "create", fields: [] }],
            tables: [{ name: "PetTable", entity: "Pet", columns: [], rowActions: ["details", "edit", "delete"], listOperation: "listPets" }],
            permissions: [],
            layouts: [],
            diagnostics: []
        };
        const artifacts = await runGeneratorPipeline({
            ir,
            config: createDefaultConfig("input.json", "out"),
            logger: new ConsoleLogger(false),
            templates: new InMemoryTemplateRegistry(),
            services: new ServiceContainer()
        }, enterpriseReactGenerators());
        expect(artifacts.some((artifact) => artifact.path === "src/generated/types.ts")).toBe(true);
        expect(artifacts.some((artifact) => artifact.path.includes("services"))).toBe(true);
        expect(artifacts.some((artifact) => artifact.path.includes("route-registry"))).toBe(true);
    });
});
//# sourceMappingURL=generators.test.js.map