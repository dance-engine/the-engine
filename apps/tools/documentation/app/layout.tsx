import { ClerkProvider } from '@clerk/nextjs';
import { RootProvider } from 'fumadocs-ui/provider/next';
import { appName } from '@/lib/shared';
import './global.css';

export const metadata = {
  title: { default: appName, template: `%s | ${appName}` },
  robots: { index: false, follow: false },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-GB" suppressHydrationWarning>
      <body className="flex flex-col min-h-screen">
        <ClerkProvider signInUrl="/user/sign-in" afterSignOutUrl="/user/sign-in">
          <RootProvider>{children}</RootProvider>
        </ClerkProvider>
      </body>
    </html>
  );
}
