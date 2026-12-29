import {readFileSync,writeFileSync} from 'node:fs'
const read=file=>readFileSync(file,'utf8')
const source=read('world.js').replace(/^export /gm,'')+read('motion.js').replace(/^export /gm,'')+read('multiplayer.js').replace(/^export /gm,'')+read('game.js').replace(/^import .*\n/gm,'').replace("import('./node_modules/three/build/three.module.js').catch(()=>import('https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js'))","import('https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js')").replace('Run npm install with internet access and reload.', 'Check your internet connection and reload.')
writeFileSync('Play.html',read('index.html').replace('<script type="module" src="./game.js"></script>',()=>'<script type="module">\n'+source+'</script>'))
