import { PageHeader } from "../../shared/components/PageHeader";

export function SettingsPage() {
  return (
    <>
      <PageHeader
        title="Settings"
        subtitle="Paramètres applicatifs prévus pour les chemins de sortie, règles d’export et comportements par défaut."
        badge="Shared module"
      />

      <section className="content-grid">
        <article className="card">
          <h3>Paramètres à prévoir</h3>
          <ul className="feature-list">
            <li>Dossier de sortie local.</li>
            <li>Règles métier activables par workflow.</li>
            <li>Préférences de nommage et options batch.</li>
          </ul>
        </article>
      </section>
    </>
  );
}
