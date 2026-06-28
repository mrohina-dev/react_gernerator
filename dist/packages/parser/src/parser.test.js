import { describe, expect, it } from "vitest";
import { buildIR } from "./index.js";
describe("buildIR", () => {
    it("normalizes schemas, operations, permissions, forms and tables", () => {
        const ir = buildIR({
            openapi: "3.0.3",
            info: { title: "Test", version: "1.0.0" },
            paths: {
                "/users": {
                    get: {
                        operationId: "listUsers",
                        tags: ["users"],
                        "x-permissions": ["users.read"],
                        responses: {
                            "200": {
                                content: {
                                    "application/json": {
                                        schema: { type: "array", items: { $ref: "#/components/schemas/User" } }
                                    }
                                }
                            }
                        }
                    }
                }
            },
            components: {
                schemas: {
                    UserBase: {
                        type: "object",
                        required: ["name"],
                        properties: { name: { type: "string" } }
                    },
                    User: {
                        allOf: [
                            { $ref: "#/components/schemas/UserBase" },
                            { type: "object", properties: { id: { type: "string", readOnly: true } } }
                        ]
                    }
                }
            }
        });
        expect(ir.entities.find((entity) => entity.name === "User")?.fields.map((field) => field.name)).toContain("name");
        expect(ir.operations[0]?.permissions.permissions).toEqual(["users.read"]);
        expect(ir.services[0]?.name).toBe("UsersService");
        expect(ir.forms.length).toBeGreaterThan(0);
        expect(ir.tables.length).toBeGreaterThan(0);
    });
});
//# sourceMappingURL=parser.test.js.map