// Matches the template's MQTT signaling interface for the optional local preview server.
export class LocalSignal {
  constructor(url, id, message, disconnect) {
    this.url = new URL(url, location.href)
    this.message = message
    this.disconnect = disconnect
    this.queue = Promise.resolve()
  }

  connectAndSubscribe(topic) {
    this.url.searchParams.set('room', topic.split('/').at(-2))
    return new Promise((resolve, reject) => {
      const events = (this.events = new EventSource(this.url))
      events.onmessage = (e) => this.message(JSON.parse(e.data))
      events.onopen = () => {
        this.ready = true
        resolve()
      }
      events.onerror = () => {
        const connected = this.ready
        this.close()
        if (connected) this.disconnect()
        else reject(Error('本机房间服务连接失败'))
      }
    })
  }

  publish(topic, obj) {
    if (!this.ready) return false
    this.queue = this.queue
      .then(() =>
        fetch(this.url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(obj),
          keepalive: true,
        })
      )
      .catch(() => {})
    return true
  }

  close() {
    this.ready = false
    this.events?.close()
  }
}
