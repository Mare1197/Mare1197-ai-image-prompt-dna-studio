import { readdirSync, readFileSync } from "node:fs";
import { extname, join, relative } from "node:path";

const SOURCE_ROOT = join(process.cwd(), "src");
const SOURCE_EXTENSIONS = new Set([".js", ".jsx", ".ts", ".tsx"]);

function sourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);

    if (entry.isDirectory()) {
      return sourceFiles(path);
    }

    return SOURCE_EXTENSIONS.has(extname(entry.name)) ? [path] : [];
  });
}

const unsafeRules = [
  {
    label: ["dangerously", "SetInnerHTML"].join(""),
    expression: new RegExp(["dangerously", "SetInnerHTML"].join(""), "g"),
  },
  {
    label: ["inner", "HTML"].join(""),
    expression: new RegExp(`\\b${["inner", "HTML"].join("")}\\b`, "g"),
  },
  {
    label: ["document", "write"].join("."),
    expression: new RegExp(
      `${["document", "write"].join("\\.")}\\s*\\(`,
      "g",
    ),
  },
  {
    label: ["ev", "al"].join(""),
    expression: new RegExp(`\\b${["ev", "al"].join("")}\\s*\\(`, "g"),
  },
] as const;

describe("source rendering safety guard", () => {
  it("forbids unsafe rendering and code execution primitives under src", () => {
    const violations = sourceFiles(SOURCE_ROOT).flatMap((file) => {
      const source = readFileSync(file, "utf8");

      return unsafeRules.flatMap(({ label, expression }) => {
        expression.lastIndex = 0;
        return expression.test(source)
          ? [`${relative(process.cwd(), file)} uses ${label}`]
          : [];
      });
    });

    expect(violations).toEqual([]);
  });
});
