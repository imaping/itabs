import { createApp } from 'vue'
import '@/styles/main.css'
import { getExtensionI18nMessage } from '@/utils/extension'
import PopupApp from './PopupApp.vue'

document.title = getExtensionI18nMessage('popupTitle', '收藏到 itabs')

createApp(PopupApp).mount('#popup-app')
