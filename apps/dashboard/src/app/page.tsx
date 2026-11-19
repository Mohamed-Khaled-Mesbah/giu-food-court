export default function DashboardPage() {
  return (
    <>
      <header className="site-header">
        <div className="shell header-content">
          <div className="brand">
            <span className="brand-mark" aria-hidden="true">GIU</span>
            <span>GIU Food Court</span>
          </div>
          <span className="header-label">Restaurant dashboard</span>
        </div>
      </header>

      <main className="shell dashboard">
        <div className="page-heading">
          <h1>Pickup overview</h1>
          <p>Preview of the workspace for restaurant teams at GIU.</p>
        </div>

        <section className="queue" aria-labelledby="queue-heading">
          <span className="preview-label">Local preview</span>
          <h2 id="queue-heading">Pickup queue</h2>
          <p>Incoming orders and pickup statuses will appear here once ordering is connected.</p>
        </section>

        <div className="dashboard-grid">
          <section className="panel" aria-labelledby="menu-heading">
            <h2 id="menu-heading">Menu management</h2>
            <p>Restaurant staff will manage their own items and availability here.</p>
          </section>
          <section className="panel" aria-labelledby="access-heading">
            <h2 id="access-heading">Staff access</h2>
            <p>Staff sign-in and restaurant permissions are planned for a later phase.</p>
          </section>
        </div>
      </main>
    </>
  );
}
