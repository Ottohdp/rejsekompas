"use client";

import { Component, ErrorInfo, ReactNode, useState } from "react";

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

/**
 * Error boundary: fanger JavaScript-fejl i nedenstående komponenttræ og viser
 * en pæn fejlmeddelelse i stedet for at hele siden kollapse.
 * Bruges på pageClient.tsx for at indkapsle søge-flowet.
 */
export class ErrorBoundary extends Component<Props, State> {
  readonly state: State = { hasError: false, errorMessage: "" };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, errorMessage: error.message ?? "En fejl opstod." };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    console.error("[rejsekompas ErrorBoundary]", error, errorInfo.componentStack);
  }

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="travel-error-boundary">
          <h2>Noget gik galt</h2>
          <p>{this.state.errorMessage}</p>
          <button
            onClick={() => {
              this.setState({ hasError: false, errorMessage: "" });
            }}
            className="travel-submit"
          >
            Prøv igen
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

/**
 * Hook-tilsvarende error boundary for funktionelle komponenter, der vil
 * indkapsle eget indhold. Bruger useState + onError (React 19+ stil).
 */
export function ErrorBoundaryFallback({
  children,
  fallback,
}: Props & { fallback?: ReactNode }): ReactNode {
  const [state, setState] = useState<State>({ hasError: false, errorMessage: "" });

  // React 19 supports onError on elements; for older React we use a class.
  // This wrapper is kept simple: delegate to class boundary internally.
  return (
    <ErrorBoundary fallback={fallback}>{children}</ErrorBoundary>
  );
}
