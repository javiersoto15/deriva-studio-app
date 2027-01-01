import { Paper, Room } from "../../src/companion/ui/Planes";

// The planes paint at once; the bars wait 320 ms, so quick tab changes never flash them.
export default function CompanionLoading() {
  return (
    <div className="c-ground">
      <main aria-busy="true" className="c-screen c-screen--tabs">
        <Room className="c-room--plain"><span className="c-skel c-late" style={{ width: "55%", height: 38 }} /></Room>
        <Paper>
          <div className="c-late c-stack">
            <span className="c-skel" style={{ height: 160, borderRadius: 20 }} />
            {[0, 1, 2].map((row) => <span key={row} className="c-skel" style={{ height: 84, borderRadius: 20 }} />)}
          </div>
        </Paper>
      </main>
    </div>
  );
}
