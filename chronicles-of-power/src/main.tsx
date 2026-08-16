import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import ChronicleOfPower from './chronicle-of-power.jsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ChronicleOfPower />
  </StrictMode>,
)