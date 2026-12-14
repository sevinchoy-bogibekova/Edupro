import { Component, type ReactNode } from "react";
import ServerErrorPage from "@/pages/server-error";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message?: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(error: unknown) {
    let message = "Noma'lum xatolik";
    if (error instanceof Error) {
      message = error.message || error.name;
    } else if (typeof error === "string") {
      message = error;
    }
    return { hasError: true, message };
  }

  componentDidCatch(error: unknown) {
    console.error("Kutilmagan xatolik:", error);
  }

  render() {
    if (this.state.hasError) {
      return <ServerErrorPage detail={this.state.message} />;
    }
    return this.props.children;
  }
}
