import { Paper } from "../../../src/companion/ui/Planes";
import { CartaHeader } from "./_components/CartaHeader";
import { CartaMenu } from "./_components/CartaMenu";

// The header paints at once; the menu comes from the query cache the layout warms.
export default function CartaPage() {
  return (
    <div className="c-ground">
      <main id="panel-carta" role="tabpanel" aria-labelledby="tab-carta" className="c-screen c-screen--tabs">
        <CartaHeader />
        <Paper wide><CartaMenu /></Paper>
      </main>
    </div>
  );
}
