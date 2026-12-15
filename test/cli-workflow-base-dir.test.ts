import { spawnSync } from "node:child_process";
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { bioflowCommand } from "../scripts/lib/process-command.js";

describe("workflow evidence directory", () => {
  it.each(["default", "relative", "absolute"])("run, verify and report agree for %s paths", async mode => {
    const cwd = await mkdtemp(path.join(tmpdir(), "bioflow-evidence-"));
    try {
      const env = { ...process.env, BIOFLOW_CONFIG_PATH: path.join(cwd, "config.json") } as NodeJS.ProcessEnv;
      delete env.BIOFLOW_BASE_DIR;
      const folder = mode === "default" ? ".bioflow" : "custom evidence";
      if (mode !== "default") env.BIOFLOW_BASE_DIR = mode === "relative" ? folder : path.join(cwd, folder);
      const run = (...args: string[]) => {
        const child = spawnSync(...bioflowCommand(args), { cwd, env, encoding: "utf8", timeout: 15_000 });
        expect(child.status, child.stderr).toBe(0);
        return child.stdout;
      };
      await writeFile(path.join(cwd, "input.txt"), "local test input\n");
      run("init", "example.yaml");
      const output = run("run", "example.yaml", "--input", "input.txt");
      const id = /^Run (\S+) -> completed/m.exec(output)?.[1];
      if (!id) throw new Error(output);
      expect(output).toContain(path.join(cwd, folder, "runs", id, "execution.json"));
      if (mode !== "default") expect(await readdir(cwd)).not.toContain(".bioflow");
      expect(run("verify", id)).toContain("OK: " + id);
      run("report", id, "--format", "markdown", "--out", "reports");
      expect(await readFile(path.join(cwd, "reports", id + "-gxp-report.md"), "utf8")).toContain(id);
    } finally {
      await rm(cwd, { recursive: true, force: true });
    }
  }, 30_000);
});
