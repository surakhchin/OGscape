import { build } from 'esbuild'
import { fileURLToPath } from 'node:url'

const file = relative => fileURLToPath(new URL(relative, import.meta.url))
export async function bundleGame(origin = '') {
  const bundle = await build({
    define: { OGSCAPE_GAME_ORIGIN: JSON.stringify(origin) },
    entryPoints: [file('../../game.js')],
    bundle: true, write: false, format: 'esm', target: 'es2022',
    plugins: [{
      name: 'colyseus-client',
      setup(builder) {
        builder.onResolve({ filter: /^\.\/multiplayer\.js$/ }, () => ({ path: file('./client.ts') }))
        builder.onResolve({ filter: /node_modules\/three\/build\/three\.module\.js$/ },
          () => ({ path: file('../node_modules/three/build/three.module.js') }))
      }
    }]
  })
  return bundle.outputFiles[0].text
}
