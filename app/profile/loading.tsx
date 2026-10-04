export default function ProfileLoading() {
  return (
    <main className="profile-shell" aria-busy="true">
      <div className="profile-loading-card">
        <span className="profile-loading-line" />
        <span className="profile-loading-line short" />
      </div>
    </main>
  );
}
