import { Component } from 'react';
import type { ErrorInfo, ReactNode } from 'react';

interface GameErrorBoundaryProps {
  children: ReactNode;
  /** Called once with the error; the shell uses it to show the friendly message. */
  onError(error: unknown): void;
}

/**
 * Around the game screen (home-and-settings requirement 8.6): when the scene throws, nothing technical reaches the
 * player. The error goes to `console.error` and to `onError`, and the game screen is replaced by nothing; the
 * loading screen's "Oops, the toys got stuck!" with Try again covers the page.
 */
export class GameErrorBoundary extends Component<GameErrorBoundaryProps, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  override componentDidCatch(error: unknown, info: ErrorInfo): void {
    console.error('The game screen could not start.', error, info.componentStack);
    this.props.onError(error);
  }

  override render(): ReactNode {
    return this.state.failed ? null : this.props.children;
  }
}
