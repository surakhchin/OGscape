import { writeFile } from 'node:fs/promises'
import { bundleGame } from './bundle.mjs'

await writeFile(new URL('../game.bundle.js',import.meta.url),await bundleGame())
