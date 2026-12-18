import { PageHeader } from "../../shared/components/PageHeader";

export function BatchPage() {
  return (
    <>
      <PageHeader
        title="Batch"
        subtitle="Module de fusion et d’orchestration pour tous les traitements multi-fichiers. L’idée est d’en faire une vraie boîte à outils, pas juste un bouton de fusion."
        badge="Feature cible #3"
      />

      <section className="content-grid">
        <article className="card">
          <h3>Usages visés</h3>
          <ul className="feature-list">
            <li>Fusionner plusieurs briefs dans un seul CSV.</li>
            <li>Comparer deux lots avant export.</li>
            <li>Ajouter des vérifications de cohérence produit.</li>
            <li>Préparer d’autres workflows au-delà de MiniCorner.</li>
          </ul>
        </article>
      </section>
    </>
  );
}
