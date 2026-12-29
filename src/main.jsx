import { render } from 'preact'
import './index.css'
import { App } from './app.jsx'
import { restorePersistedTabs } from './store.js'
import { registerGlobalShortcuts } from './utils/shortcuts.js'

registerGlobalShortcuts()
const appRoot = document.getElementById('app')
if (!appRoot) throw new Error('The app root element was not found.')

restorePersistedTabs()
  .catch((error) => {
    console.error('Could not restore the previous file session:', error)
  })
  .finally(() => {
    render(<App />, appRoot)
  })
