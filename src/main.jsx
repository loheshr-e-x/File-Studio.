import { render } from 'preact'
import './index.css'
import { App } from './app.jsx'
import { registerGlobalShortcuts } from './utils/shortcuts.js'

registerGlobalShortcuts()
render(<App />, document.getElementById('app'))
