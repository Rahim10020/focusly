/**
 * @fileoverview Shared layout for authenticated app routes.
 * Provides persistent Header and main container structure for all menu pages.
 */

import Header from "@/components/layout/Header";
import { AppDataProvider } from "@/components/providers/AppDataProvider";
import { PomodoroProvider } from "@/app/(app)/home/_components/pomodoro/PomodoroProvider";
import { TaskReminders } from "@/components/providers/TaskReminders";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-background">
      <TaskReminders />
      <Header />
      <main className="max-w-6xl mx-auto px-6 py-8">
        <AppDataProvider>
          <PomodoroProvider>{children}</PomodoroProvider>
        </AppDataProvider>
      </main>
    </div>
  );
}
