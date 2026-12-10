import * as React from 'react'
import AdminApp from './AdminApp'
import LandingPage from './views/LandingPage'

function subscribe(onChange: () => void) {
  window.addEventListener('hashchange', onChange)
  return () => window.removeEventListener('hashchange', onChange)
}

function isLandingRoute() {
  const hash = window.location.hash
  return hash === '' || hash === '#capabilities' || hash === '#integration'
}

export default function App() {
  const showLanding = React.useSyncExternalStore(subscribe, isLandingRoute)
  const wasLanding = React.useRef(showLanding)
  React.useLayoutEffect(() => {
    if (wasLanding.current && !showLanding && window.scrollY > 0) window.scrollTo(0, 0)
    wasLanding.current = showLanding
  }, [showLanding])
  return showLanding ? <LandingPage /> : <AdminApp />
}
