import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const appRoot = path.resolve(__dirname, "..");
const srcRoot = path.join(appRoot, "src");

function collectTests(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) collectTests(full, out);
    else if (entry.name.endsWith(".test.ts")) out.push(full);
  }
  return out;
}

const testFiles = collectTests(srcRoot);
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), "mediconnect-web-tests-"));
const compiled = path.join(temporary, "compiled");
let status = 1;

try {
  const config = path.join(temporary, "tsconfig.json");
  fs.writeFileSync(
    config,
    JSON.stringify({
      compilerOptions: {
        target: "ES2024",
        lib: ["ES2024", "DOM"],
        module: "commonjs",
        moduleResolution: "node",
        esModuleInterop: true,
        strict: true,
        skipLibCheck: true,
        types: ["node"],
        typeRoots: [
          path.dirname(path.dirname(require.resolve("@types/node/package.json"))),
        ],
        jsx: "react-jsx",
        rootDir: srcRoot,
        outDir: compiled,
        paths: { "@/*": [path.join(srcRoot, "*")] },
      },
      files: testFiles,
    }),
  );

  const typeCheck = spawnSync(
    process.execPath,
    [require.resolve("typescript/bin/tsc"), "-p", config],
    { cwd: appRoot, stdio: "inherit" },
  );

  if (typeCheck.status === 0) {
    const aliases = path.join(temporary, "aliases.cjs");
    fs.writeFileSync(
      aliases,
      "const Module = require('node:module'); const path = require('node:path'); const original = Module._resolveFilename; Module._resolveFilename = function(request, ...args) { return original.call(this, request.startsWith('@/') ? path.join(" +
        JSON.stringify(compiled) +
        ", request.slice(2)) : request, ...args); };\n",
    );
    const compiledTests = testFiles.map((file) =>
      path.join(compiled, path.relative(srcRoot, file).replace(/\.ts$/, ".js")),
    );
    const result = spawnSync(
      process.execPath,
      ["--require", aliases, "--test", ...compiledTests],
      {
        cwd: appRoot,
        stdio: "inherit",
        env: {
          ...process.env,
          NODE_PATH: [
            path.join(appRoot, "node_modules"),
            path.resolve(appRoot, "../../node_modules"),
            process.env.NODE_PATH,
          ]
            .filter(Boolean)
            .join(path.delimiter),
        },
      },
    );
    status = result.status ?? 1;
  }
} finally {
  if (
    path.dirname(temporary) === path.resolve(os.tmpdir()) &&
    path.basename(temporary).startsWith("mediconnect-web-tests-")
  ) {
    fs.rmSync(temporary, { recursive: true, force: true });
  }
}

process.exitCode = status;
