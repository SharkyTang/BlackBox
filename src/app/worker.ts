import { transform } from './transform'
self.onmessage = (event) => self.postMessage(transform(event.data))
