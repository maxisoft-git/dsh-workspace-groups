/**
 * Bundle the browser half into the ModuleLoader factory format DSH expects.
 *
 * `lib/client.js` is a CommonJS bundle wrapped in
 * `window.__ModuleLoader__.load({ id, factory })`; React and its JSX runtime
 * stay external because the browser module table supplies them.
 */
import { build } from 'esbuild'
import { readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const pkg = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'))

const external = ['react', 'react/jsx-runtime', 'react-dom', 'react-dom/client']

/** ModuleLoader wrapper: `factory(require)` returns the module exports. */
const banner = `window.__ModuleLoader__.load({ id: ${JSON.stringify(pkg.name)}, factory: (require) => { var module = { exports: {} }; var exports = module.exports;`
const footer = 'return module.exports; } });'

await build({
  entryPoints: [join(root, 'src/client/index.jsx')],
  outfile: join(root, 'lib/client.js'),
  bundle: true,
  format: 'cjs',
  platform: 'browser',
  target: 'es2022',
  jsx: 'automatic',
  charset: 'utf8',
  external,
  banner: { js: banner },
  footer: { js: footer },
  legalComments: 'none',
  logLevel: 'info',
})

console.log(`built lib/client.js for ${pkg.name}`)
