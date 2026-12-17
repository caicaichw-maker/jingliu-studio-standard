import { createRequire, isBuiltin } from 'node:module'
import path from 'node:path'

// Keep native modules, Prisma, Redis workers and their runtime assets external.
// These pure-JS dependency families load hundreds of small files at startup;
// bundling the family together also preserves shared Nest/RxJS class identities.
const selected = /^(?:@nestjs\/(?:common|core|platform-express)(?:\/|$)|rxjs(?:\/|$)|reflect-metadata$|@alicloud\/|@darabonba\/)/

export function compactStartupDependencies() {
  return {
    name: 'compact-startup-dependencies',
    setup(build) {
      build.onResolve({ filter: /^[^./]|^\.[^./]/ }, args => {
        if (isBuiltin(args.path)) return
        if (!selected.test(args.path) && !args.importer.replaceAll('\\', '/').includes('/node_modules/')) return
        const require = createRequire(path.join(args.resolveDir, '__startup-resolver.cjs'))
        let resolved
        try { resolved = require.resolve(args.path) }
        catch { return } // Optional Nest integrations remain optional external imports.
        if (resolved.endsWith('.node')) return
        return { path: resolved }
      })
    },
  }
}
