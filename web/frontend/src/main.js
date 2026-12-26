import { createApp } from 'vue'
import App from './App.vue'

// 字体本地打包（仅 latin 子集，中文回退到系统字体），不依赖运行时 CDN
import '@fontsource/spectral/latin-400.css'
import '@fontsource/spectral/latin-600.css'
import '@fontsource/ibm-plex-sans/latin-400.css'
import '@fontsource/ibm-plex-sans/latin-500.css'
import '@fontsource/ibm-plex-sans/latin-600.css'
import './styles/main.css'

createApp(App).mount('#app')
