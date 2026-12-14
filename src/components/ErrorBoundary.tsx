import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('DriveQR ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      let displayMessage = this.state.message;
      try {
        const parsed = JSON.parse(this.state.message);
        if (parsed && typeof parsed.error === 'string') {
          displayMessage = parsed.error;
        }
      } catch {
        // Keep plain message
      }

      return (
        <div className="min-h-screen bg-[#f4f6f3] text-[#14231c] flex items-center justify-center p-4">
          <div className="w-full max-w-[420px] bg-white border border-[#d5ddd7] rounded-2xl p-6 shadow-sm">
            <h1 className="text-lg font-bold tracking-tight">Something went wrong</h1>
            <p className="mt-2 text-sm text-[#5b6b63] break-words">{displayMessage}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 w-full min-h-[44px] rounded-xl bg-[#0b6b4f] hover:bg-[#08553e] text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              Reload DriveQR
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
