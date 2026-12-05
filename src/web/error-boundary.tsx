import { Component, type ReactNode } from "react";

type Props = { fallback: ReactNode; children: ReactNode };

// React has no hook for render errors yet, so this stays a class component. It keeps one
// malformed card from blanking the whole page: only the wrapped part shows the fallback.
export class ErrorBoundary extends Component<Props, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.error(error);
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}
