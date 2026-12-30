import { Server } from '@colyseus/core'
import { WebSocketTransport } from '@colyseus/ws-transport'
import { bundleGame } from './bundle.mjs'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { Alderford } from './Alderford.js'

const file = (relative: string) => fileURLToPath(new URL(relative, import.meta.url))
const hosted=process.env.RENDER==='true'
const host=hosted?'0.0.0.0':'127.0.0.1'
const port=Number(process.env.PORT??2567)
if(!Number.isInteger(port)||port<1||port>65535)throw Error('Invalid PORT')

// Render bundles before replacing the running instance. Local starts always
// use current sources so a developer never needs a separate build command.
const gameScript=hosted
  ? await readFile(file('../game.bundle.js'),'utf8')
  : await bundleGame()
const game = await readFile(file('../../index.html'), 'utf8')
const server = new Server({
  transport: new WebSocketTransport({maxPayload: 40 * 1024}), // 32 KiB save plus message envelope
  express(app) {
    app.get('/healthz', (_, res) => res.status(200).send('ok'))
    app.get(['/', '/play'], (_, res) => res.send(game))
    app.get('/game.js', (_, res) => res.type('js').send(gameScript))
    app.get('/Alderford.svg', (_, res) => res.sendFile(file('../../Alderford.svg')))
  }
})
server.define('alderford', Alderford)
await server.listen(port, host)
console.log('OGscape 7F.5 at http://' + host + ':' + port)
