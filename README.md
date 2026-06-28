# OpenAPI Platform

Enterprise OpenAPI/Swagger code generation platform for React TypeScript applications.

## Generate

```bash
npm install
npm run build
npx openapi-platform generate --input examples/petstore-mini.json --output ./apps/playground --template enterprise-react
```

For the HRM frontend:

```bash
npx openapi-platform generate --input swagger.json --output "D:/Dev/Husha Hrm/Hrm/front" --template husha-hrm --plugin react-query --dry-run
```

Generated files are overwrite-safe. Use `strategy: "merge"` artifacts and protected regions:

```ts
// openapi-platform:region custom
// your code
// openapi-platform:endregion custom
```
