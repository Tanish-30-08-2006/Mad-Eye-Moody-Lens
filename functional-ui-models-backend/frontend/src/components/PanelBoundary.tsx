import { Component, type ErrorInfo, type ReactNode } from "react";

/**
 * Isolates one optional panel of the result card (Sprint 3, round 5).
 *
 * Without a boundary, React 18 unmounts the whole app on an uncaught render or effect
 * error: one failing heatmap, chart or viewer blanked the page and the user's verdict with
 * it. Now the panel is replaced by a short note and everything else stays.
 */
interface Props {
  name: string;
  children: ReactNode;
}

interface State {
  failed: boolean;
}

export class PanelBoundary extends Component<Props, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // Console only: nothing about the user's file is sent anywhere.
    console.error(`[MML] ${this.props.name} panel failed`, error, info.componentStack);
  }

  render() {
    if (this.state.failed) {
      return (
        <p className="note panel-failed" role="status">
          The {this.props.name} couldn't be shown in this browser. The verdict and the rest of the result are unaffected.
        </p>
      );
    }
    return this.props.children;
  }
}
