// tests/storage/helpers/globals.ts — installs test doubles on globalThis in a
// way that holds under BOTH vitest environments used by this repo: the node
// aggregate runner (vitest.config.ts) and the jsdom coverage runners, where
// `localStorage` is an accessor on the jsdom window and a plain strict-mode
// assignment would throw.

export function installGlobal(name: string, value: unknown): void {
  const scope = globalThis as { [key: string]: unknown };
  if (name in scope && Object.getOwnPropertyDescriptor(scope, name)?.configurable === false) {
    delete scope[name];
  }
  Object.defineProperty(scope, name, {
    value,
    configurable: true,
    writable: true,
    enumerable: true,
  });
}
