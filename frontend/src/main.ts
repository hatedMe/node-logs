import { createElement } from 'react'
import { createRoot } from 'react-dom/client'
import './styles/theme.css'
import './styles/report.css'
import './styles/layout.css'
import App from './App'

const host = document.getElementById('app')
if (host) createRoot(host).render(createElement(App))
