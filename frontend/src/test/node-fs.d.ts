// The one test that reads a file from disk (index.css, which Vitest hands back empty
// as an import) needs these two; not worth @types/node for the whole project.
declare module "node:fs" {
  export function readFileSync(path: string, encoding: "utf8"): string;
}
declare module "node:path" {
  export function resolve(...segments: string[]): string;
}
