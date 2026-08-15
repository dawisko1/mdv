import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@xmled/ui/styles.css'
import { App } from './app'

const host = document.getElementById('root')
if (!host) {
  throw new Error('The renderer document has no #root element')
}

createRoot(host).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
