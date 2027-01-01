import { CartaMenu } from "./_components/CartaMenu";
import { CartaHeader } from "./_components/CartaHeader";

// The header paints at once; the menu comes from the query cache the layout warms.
export default function CartaPage() {
  return (
    <div className="c-ground">
      <main id="panel-carta" role="tabpanel" aria-labelledby="tab-carta" className="c-screen c-screen--tabs">
        <CartaHeader />
        <CartaMenu />
      </main>
    </div>
  );
}
