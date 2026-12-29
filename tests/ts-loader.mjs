import fs from "node:fs";
import module from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const rootDir = process.cwd();

module.registerHooks({
  resolve(specifier, context, nextResolve) {
    let candidate = specifier;

    if (specifier === "next/server") {
      return nextResolve("next/server.js", context);
    }

    if (specifier === "next/cache") {
      return nextResolve("next/cache.js", context);
    }

    if (specifier.startsWith("@/")) {
      candidate = path.join(rootDir, specifier.slice(2));
    } else if (
      (specifier.startsWith("./") || specifier.startsWith("../")) &&
      context.parentURL?.startsWith("file:")
    ) {
      const parentDir = path.dirname(fileURLToPath(context.parentURL));
      candidate = path.resolve(parentDir, specifier);
    } else {
      return nextResolve(specifier, context);
    }

    const attempts = [
      candidate,
      `${candidate}.ts`,
      `${candidate}.tsx`,
      path.join(candidate, "index.ts"),
      path.join(candidate, "index.tsx"),
    ];

    for (const filePath of attempts) {
      if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
        return {
          shortCircuit: true,
          url: pathToFileURL(filePath).href,
        };
      }
    }

    return nextResolve(specifier, context);
  },
});
