import { Component, type ReactNode } from 'react';

export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(error: Error) { console.error('Unhandled UI error', error); }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="container section">
        <div className="empty">
          <h3>Something went wrong</h3>
          <p>Please reload the page. If the problem continues, contact us on WhatsApp.</p>
          <button className="btn btn-navy" onClick={() => location.reload()}>Reload</button>
        </div>
      </div>
    );
  }
}
