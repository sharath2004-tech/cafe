import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface Props {
  children: React.ReactNode;
}

interface State {
  hasError: boolean;
}

export class ErrorBoundary extends React.Component<Props, State> {
  declare props: Readonly<Props>;
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: unknown) {
    // Log silently for diagnostics without exposing technical stack traces to staff/customers
    console.error('POS runtime error:', error);
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }
    return (
      <div className="min-h-screen bg-[#FAF6EC] text-[#2B1B12] flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-white rounded-2xl border border-[#E3D5BE] shadow-sm p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-[#FDF4E7] text-[#6E1414] mx-auto flex items-center justify-center">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <h1 className="font-serif text-2xl font-bold text-[#2B1B12]">Something went wrong</h1>
          <p className="text-[14px] text-[#6B584C] leading-relaxed">
            An unexpected display issue occurred. Your orders and data are safe — please refresh to continue.
          </p>
          <div className="pt-2 flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="h-11 px-5 rounded-xl bg-[#6E1414] hover:bg-[#550E0E] text-white text-[14px] font-bold inline-flex items-center gap-2 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              Reload Page
            </button>
            <button
              type="button"
              onClick={() => {
                window.location.hash = '#/';
                window.location.reload();
              }}
              className="h-11 px-5 rounded-xl border border-[#E3D5BE] text-[#2B1B12] text-[14px] font-semibold hover:bg-[#FAF6EC] cursor-pointer"
            >
              Back to Home
            </button>
          </div>
        </div>
      </div>
    );
  }
}
