'use client';

import { AuthProvider } from './_providers/auth';
import { ToastProvider } from './_providers/toast';

export default function Providers({ children }) {
  return (
    <AuthProvider>
      <ToastProvider>{children}</ToastProvider>
    </AuthProvider>
  );
}
