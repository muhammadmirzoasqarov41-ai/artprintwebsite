"use client";

import * as React from "react";
import { Button } from "@/components/ui/button";
import { AlertTriangle } from "lucide-react";

interface Props {
  children: React.ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string | null;
}

export class FirebaseErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, errorMessage: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, errorMessage: error.message };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error("Application error boundary caught:", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      let displayMessage = this.state.errorMessage || "Kutilmagan xatolik yuz berdi.";
      try {
        const parsed = JSON.parse(displayMessage);
        if (parsed && typeof parsed.error === "string") {
          displayMessage = parsed.error;
        }
      } catch {
        // Keep raw error message if not JSON
      }

      return (
        <div className="flex flex-1 items-center justify-center p-6 min-h-[60vh]">
          <div className="max-w-md w-full rounded-xl border border-destructive/30 bg-card p-6 shadow-lg text-center space-y-4">
            <AlertTriangle className="h-10 w-10 text-destructive mx-auto" />
            <h2 className="text-xl font-semibold">Xatolik yuz berdi</h2>
            <p className="text-sm text-muted-foreground break-words">
              {displayMessage}
            </p>
            <Button
              onClick={() => this.setState({ hasError: false, errorMessage: null })}
              variant="outline"
            >
              Qayta urinish
            </Button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
