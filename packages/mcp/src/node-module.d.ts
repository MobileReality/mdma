// This package does not depend on @types/node; delete this file if it ever does.
declare module 'node:module' {
  export function createRequire(filename: string): (id: string) => unknown;
}
