#!/usr/bin/env node
import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { Command } from "commander";
import {
  ConsoleLogger,
  InMemoryTemplateRegistry,
  ServiceContainer,
  createDefaultConfig,
  runGeneratorPipeline,
  type GenerationConfig,
  type Plugin
} from "@openapi-platform/core";
import { enterpriseReactGenerators } from "@openapi-platform/generators";
import { parseOpenApi } from "@openapi-platform/parser";
import { hushaHrmPlugin, reactQueryPlugin, shadcnPlugin } from "@openapi-platform/plugins";
import { registerEnterpriseReactTemplates } from "@openapi-platform/templates";
import { writeArtifacts } from "@openapi-platform/writers";

const program = new Command();

program
  .name("openapi-platform")
  .description("Enterprise OpenAPI code generation platform")
  .version("0.1.0");

program
  .command("generate")
  .requiredOption("--input <path>", "OpenAPI or Swagger document")
  .requiredOption("--output <path>", "Output directory")
  .option("--template <name>", "Template preset", "enterprise-react")
  .option("--plugin <name...>", "Built-in plugin names")
  .option("--config <path>", "generator.config.ts or generator.config.js")
  .option("--dry-run", "Plan generation without writing files", false)
  .option("--diff", "Print a compact diff summary", false)
  .option("--debug", "Enable debug logs", false)
  .option("--no-incremental", "Disable incremental generation")
  .action(async (options) => {
    const logger = new ConsoleLogger(Boolean(options.debug));
    const config = await loadConfig(options, logger);
    for (const plugin of config.plugins) {
      if (plugin.configure) Object.assign(config, await plugin.configure(config));
    }

    logger.info(`Parsing ${config.input}`);
    const ir = await parseOpenApi({ input: config.input });
    const templates = new InMemoryTemplateRegistry();
    registerEnterpriseReactTemplates(templates);
    for (const plugin of config.plugins) {
      for (const [name, template] of Object.entries(plugin.templates ?? {})) templates.register(name, template);
    }

    const context = { ir, config, logger, templates, services: new ServiceContainer() };
    const artifacts = await runGeneratorPipeline(context, enterpriseReactGenerators());
    const summary = await writeArtifacts(artifacts, {
      output: config.output,
      dryRun: config.dryRun,
      diff: config.diff,
      rollback: true,
      protectedRegionPrefix: config.protectedRegionPrefix,
      logger
    });

    logger.info("Generation complete", {
      entities: ir.entities.length,
      operations: ir.operations.length,
      artifacts: artifacts.length,
      written: summary.written,
      skipped: summary.skipped,
      merged: summary.merged
    });
  });

await program.parseAsync(process.argv);

async function loadConfig(options: Record<string, unknown>, logger: ConsoleLogger): Promise<GenerationConfig> {
  const input = resolve(String(options.input));
  const output = resolve(String(options.output));
  const config = createDefaultConfig(input, output);
  config.template = String(options.template ?? config.template);
  config.dryRun = Boolean(options.dryRun);
  config.diff = Boolean(options.diff);
  config.debug = Boolean(options.debug);
  config.incremental = options.incremental !== false;
  config.plugins = builtInPlugins([...(options.plugin as string[] | undefined) ?? [], config.template]);

  const configPath = options.config ? resolve(String(options.config)) : findConfig(process.cwd());
  if (configPath) {
    logger.debug(`Loading config ${configPath}`);
    const module = (await import(pathToFileURL(configPath).href)) as { default?: Partial<GenerationConfig> | ((config: GenerationConfig) => Partial<GenerationConfig>) };
    const userConfig = typeof module.default === "function" ? module.default(config) : module.default;
    Object.assign(config, userConfig ?? {});
  }

  return config;
}

function builtInPlugins(names: string[]): Plugin[] {
  const plugins = new Map<string, Plugin>([
    ["react-query", reactQueryPlugin()],
    ["shadcn", shadcnPlugin()],
    ["husha-hrm", hushaHrmPlugin()]
  ]);
  return [...new Set(names)].map((name) => plugins.get(name)).filter((plugin): plugin is Plugin => Boolean(plugin));
}

function findConfig(cwd: string): string | undefined {
  const candidates = ["generator.config.js", "generator.config.mjs"];
  return candidates.map((name) => resolve(cwd, name)).find((path) => existsSync(path));
}

export const cliDirectory = dirname(fileURLToPath(import.meta.url));
