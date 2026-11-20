import type { ReactNode } from 'react';

import { signOut } from './actions';

export function DashboardFrame({ children, signedIn, notice }: { children: ReactNode; signedIn?: boolean; notice?: boolean }) {
  return (
    <>
      <header className="site-header">
        <div className="shell header-content">
          <div className="brand">
            <span className="brand-mark" aria-hidden="true">GIU</span>
            <span>GIU Food Court</span>
          </div>
          <div className="header-actions">
            <span className="header-label">Restaurant dashboard</span>
            {signedIn && <form action={signOut}><button type="submit" className="button secondary">Sign out</button></form>}
          </div>
        </div>
      </header>
      <main className="shell dashboard">
        {notice && <p className="feedback error" role="alert">Couldn’t sign out. Try again.</p>}
        {children}
      </main>
    </>
  );
}
