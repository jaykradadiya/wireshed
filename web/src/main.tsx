import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/geist'
import './index.css'
import App from './App.tsx'
import { ScopeProvider } from '@/lib/ScopeContext'
import { TooltipProvider } from '@/components/ui/tooltip'
import { Toaster } from '@/components/ui/sonner'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <TooltipProvider>
      <ScopeProvider>
        <App />
      </ScopeProvider>
      <Toaster />
    </TooltipProvider>
  </StrictMode>,
)
