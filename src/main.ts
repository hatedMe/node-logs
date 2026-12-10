import { createElement } from 'react'
import { createRoot } from 'react-dom/client'
import './styles/theme.css'
import './styles/report.css'
import './styles/layout.css'
import AdminApp from './AdminApp'

const host = document.getElementById('app')
if (host) createRoot(host).render(createElement(AdminApp))
