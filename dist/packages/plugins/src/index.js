export const reactQueryPlugin = () => ({
    name: "react-query",
    hooks: {
        beforeGenerate(context) {
            context.logger.debug("React Query plugin active");
        }
    }
});
export const shadcnPlugin = () => ({
    name: "shadcn",
    templates: {
        button: "components/ui/button"
    }
});
export const hushaHrmPlugin = () => ({
    name: "husha-hrm",
    configure(config) {
        return { ...config, template: "husha-hrm" };
    },
    hooks: {
        afterGenerate(_context, artifacts) {
            return artifacts.map((artifact) => ({
                ...artifact,
                path: artifact.path.replace(/^src\/generated\//, "src/core/generated/")
            }));
        }
    }
});
//# sourceMappingURL=index.js.map