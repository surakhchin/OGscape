import { createHash } from 'node:crypto'
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import { bundleGame } from './bundle.mjs'

const script = await bundleGame('https://ogscape-game.onrender.com')
const hash = createHash('sha256').update(script).digest('hex').slice(0,16)
const filename = 'game.' + hash + '.js'
const html = await readFile('index.html','utf8')
if (!html.includes('src="./game.js"')) throw Error('Game entry point missing')
await mkdir('_site',{recursive:true})
await writeFile('_site/'+filename,script)
await writeFile('_site/index.html',html.replace('src="./game.js"', 'src="./'+filename+'"'))
await copyFile('Alderford.svg','_site/Alderford.svg')
