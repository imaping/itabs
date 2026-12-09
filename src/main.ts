import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import './styles/main.css'
import { registerServiceWorker } from './utils/pwa'
import { registerBuiltinWidgets } from './widgets'

registerBuiltinWidgets()

const app = createApp(App)
app.use(createPinia())
app.mount('#app')

registerServiceWorker()
