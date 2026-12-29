// Run with Node 22 after the prod stage has deployed.
import {setTimeout as delay} from 'node:timers/promises'

function ping(url) {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(url)
    const timer = setTimeout(() => finish(new Error('WebSocket timeout')), 12000)
    function finish(error) {
      clearTimeout(timer)
      error ? reject(error) : resolve()
      socket.close()
    }
    socket.onopen = () => socket.send('{"action":"ping"}')
    socket.onmessage = ({data}) => {
      try {
        if (JSON.parse(data).action !== 'pong') throw Error('Expected pong')
        finish()
      } catch (error) { finish(error) }
    }
    socket.onerror = () => finish(new Error('WebSocket error'))
    socket.onclose = () => finish(new Error('Closed before pong'))
  })
}

for (let attempt = 1; attempt <= 3; attempt++) {
  try {
    await ping(process.argv[2])
    console.log('WebSocket ping passed')
    break
  } catch (error) {
    if (attempt === 3) throw error
    await delay(5000)
  }
}
