import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface SectionErrorBoundaryProps {
  children: ReactNode;
  sectionName?: string;
  compact?: boolean;
  onReset?: () => void;
}

interface SectionErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class SectionErrorBoundary extends Component<
  SectionErrorBoundaryProps,
  SectionErrorBoundaryState
> {
  state: SectionErrorBoundaryState = {
    hasError: false,
    errorMessage: '',
  };

  static getDerivedStateFromError(error: Error): SectionErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Unexpected rendering error',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(
      `[LOCUS ErrorBoundary${this.props.sectionName ? `: ${this.props.sectionName}` : ''}]`,
      error,
      info.componentStack,
    );
  }

  handleReloadSection = () => {
    const msg = this.state.errorMessage.toLowerCase();
    const isStaleChunk =
      msg.includes('unable to preload css') ||
      msg.includes('dynamically imported module') ||
      msg.includes('chunkloaderror') ||
      msg.includes('loading chunk');
    if (isStaleChunk && typeof window !== 'undefined') {
      window.location.reload();
      return;
    }
    this.setState({ hasError: false, errorMessage: '' });
    this.props.onReset?.();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div
        role="alert"
        className={
          this.props.compact
            ? 'flex flex-col items-center justify-center gap-2 rounded-locus-md border border-rose-500/25 bg-rose-500/5 p-4 text-center'
            : 'mx-auto my-8 flex max-w-md flex-col items-center justify-center gap-3 rounded-locus-lg border border-rose-500/25 bg-[var(--bg-surface)] p-6 text-center shadow-sm'
        }
      >
        <div className="grid h-10 w-10 place-items-center rounded-full bg-rose-500/15 text-rose-500">
          <AlertTriangle size={18} aria-hidden="true" />
        </div>
        <div className="space-y-1">
          <p className="text-sm font-semibold text-[var(--text-primary)]">
            Something went wrong
            {this.props.sectionName ? ` in ${this.props.sectionName}` : ''}
          </p>
          {this.state.errorMessage && (
            <p className="line-clamp-2 text-xs text-[var(--text-muted)]">
              {this.state.errorMessage}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={this.handleReloadSection}
          className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-3.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--accent-border)] hover:text-[var(--accent-primary)]"
        >
          <RotateCcw size={12} aria-hidden="true" />
          Reload this section
        </button>
      </div>
    );
  }
}
