import '@fontsource/schibsted-grotesk/latin-700.css'
import '@fontsource-variable/inter/wght.css'
import '@fontsource/dm-mono/latin-400.css'
import './styles/ios.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Shell } from './ui/shell'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Shell />
  </StrictMode>,
)
