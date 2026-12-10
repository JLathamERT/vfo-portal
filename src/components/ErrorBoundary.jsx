import React from 'react'
import * as Sentry from '@sentry/react'
import TokenShell from './shared/TokenShell'
import { IconBadge } from './shared/ProfileKit'
import { btnPrimary, btnSecondary } from './shared/buttonStyles'

// App-wide error boundary (H2). Catches any uncaught render/runtime error in the
// React tree and shows a branded fallback instead of a blank white screen.
// Styles are inline on purpose. componentDidCatch is the hook for error
// reporting (H3/Sentry).
class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false }
  }

  static getDerivedStateFromError() {
    return { hasError: true }
  }

  componentDidCatch(error, info) {
    console.error('Unhandled UI error:', error, info?.componentStack)
    // Report React render crashes to Sentry (H3) — these don't reach the global
    // handler because React catches them here.
    Sentry.captureException(error, { extra: { componentStack: info?.componentStack } })
  }

  handleReset = () => {
    this.setState({ hasError: false })
  }

  render() {
    if (!this.state.hasError) return this.props.children
    return <ErrorPage onRetry={this.handleReset} />
  }
}

// The fallback page (2026-12-10, Jake): the portal's own look for a page on its
// own - the blue top bar with the VFO Services wordmark, the page background and
// a white card with the gradient strip (TokenShell), the portal's outline
// warning icon in a gold badge, and the house buttons. Every colour carries its
// light-mode value as a fallback, so it still reads if the app's CSS failed.
export function ErrorPage({ onRetry }) {
  return (
    <TokenShell maxWidth={480}>
      <div style={{ textAlign: 'center', fontFamily: 'Inter, sans-serif' }}>
        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '14px' }}>
          <IconBadge icon="alert" tone="gold" size={48} />
        </div>
        <h1 style={{ fontSize: '20px', fontWeight: 800, letterSpacing: '-0.02em', color: 'var(--vfo-heading, #002973)', margin: '0 0 10px' }}>Something went wrong</h1>
        <p style={{ fontSize: '14px', color: 'var(--vfo-muted, #5b6b8c)', lineHeight: 1.6, margin: '0 0 24px' }}>
          This page couldn't load. Your information is safe. Please try again, and if it keeps happening, reload the page or sign in again.
        </p>
        <div style={{ display: 'flex', gap: '10px', justifyContent: 'center', flexWrap: 'wrap' }}>
          <button type="button" style={btnPrimary} onClick={onRetry}>Try again</button>
          <button type="button" style={btnSecondary} onClick={() => window.location.reload()}>Reload page</button>
        </div>
      </div>
    </TokenShell>
  )
}

export default ErrorBoundary
