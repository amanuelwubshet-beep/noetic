import { Component, type ReactNode } from 'react'

/** Shows the real error on screen instead of a blank page, so it can be reported and fixed. */
export class ErrorScreen extends Component<{ children: ReactNode }, { error: string | null }> {
  state = { error: null as string | null }

  static getDerivedStateFromError(err: unknown) {
    return { error: err instanceof Error ? `${err.name}: ${err.message}\n${err.stack ?? ''}` : String(err) }
  }

  render() {
    if (this.state.error) {
      return (
        <div style={{ padding: 20, fontFamily: 'monospace', fontSize: 12, color: '#fff', background: '#101014', minHeight: '100vh', whiteSpace: 'pre-wrap' }}>
          <div style={{ fontSize: 16, fontWeight: 700, marginBottom: 10 }}>Noetic hit an error</div>
          {this.state.error}
        </div>
      )
    }
    return this.props.children
  }
}
