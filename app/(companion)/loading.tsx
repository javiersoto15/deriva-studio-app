// Waits 320 ms before it appears, so quick tab changes never flash it.
export default function CompanionLoading() {
  return (
    <div className="c-ground">
      <main aria-busy="true" className="c-screen c-screen--tabs">
        <div className="c-late" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <span className="c-skel" style={{ width: "55%", height: 34 }} />
          <span className="c-skel" style={{ height: 88 }} />
          {[0, 1, 2].map((row) => <span key={row} className="c-skel" style={{ height: 44 }} />)}
        </div>
      </main>
    </div>
  );
}
