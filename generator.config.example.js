import { hushaHrmPlugin, reactQueryPlugin } from "@openapi-platform/plugins";

export default (config) => ({
  ...config,
  template: "husha-hrm",
  output: "D:/Dev/Husha Hrm/Hrm/front",
  plugins: [reactQueryPlugin(), hushaHrmPlugin()],
  features: {
    ...config.features,
    auth: true,
    tests: true
  }
});
