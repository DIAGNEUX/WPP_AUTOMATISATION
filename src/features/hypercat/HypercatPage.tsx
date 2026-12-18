import { useRef, useState } from "react";
import * as XLSX from "xlsx";
import { PageHeader } from "../../shared/components/PageHeader";
import { parseHypercatExcel, getHypercatErrors, type HypercatData } from "./logic/parser";
import { generateHypercatXml, buildDisplayName } from "./logic/xmlGenerator";

function SharedBannerCard({ banner }: { banner: HypercatData["sharedBanners"][number] }) {
  const [imageUnavailable, setImageUnavailable] = useState(!banner.image);

  return (
    <article className="hc-shared-banner-card">
      <div className="hc-shared-banner-card__preview">
        {!imageUnavailable ? (
          <img
            src={banner.image}
            alt={banner.name}
            loading="lazy"
            onError={() => setImageUnavailable(true)}
          />
        ) : (
          <p role="status">Image non disponible</p>
        )}
      </div>
    </article>
  );
}

export function HypercatPage() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [data, setData] = useState<HypercatData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string>("");
  const [dragging, setDragging] = useState(false);
  const validationErrors = data ? getHypercatErrors(data) : [];

  function processFile(file: File) {
    setFileName(file.name);
    setError(null);
    setData(null);
    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const buffer = evt.target?.result as ArrayBuffer;
        const workbook = XLSX.read(buffer, { type: "array" });
        const parsed = parseHypercatExcel(workbook);
        setData(parsed);
      } catch (err) {
        setError("Erreur lors du parsing : " + String(err));
      }
    };
    reader.readAsArrayBuffer(file);
  }

  function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) processFile(file);
  }

  function handleDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) processFile(file);
  }

  function handleDownload() {
    if (!data || validationErrors.length > 0) return;
    const xml = generateHypercatXml(data);
    const blob = new Blob([xml], { type: "application/xml" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    const timestamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}-${pad(now.getHours())}-${pad(now.getMinutes())}`;
    a.download = `${timestamp}-hypercat.xml`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <>
      <PageHeader
        title="Hypercat"
        subtitle="Importe un fichier Excel pour générer le XML Intershop des banners mensuels."
        badge={data ? `${data.banners.length} banners` : undefined}
      />

      <div className="hc-workspace">
      <section className="content-grid">
        {/* Drop zone */}
        <article className="card" style={{ padding: 0, overflow: "hidden" }}>
          <div
            className={`hc-dropzone${dragging ? " hc-dropzone--over" : ""}${data ? " hc-dropzone--done" : ""}`}
            onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}
            onClick={() => inputRef.current?.click()}
          >
            <input
              ref={inputRef}
              type="file"
              accept=".xlsx,.xls"
              onChange={handleFile}
              style={{ display: "none" }}
            />

            {data ? (
              <>
                <span className="hc-dropzone__icon">✓</span>
                <p className="hc-dropzone__label">{fileName}</p>
                <p className="hc-dropzone__hint">Cliquer pour changer de fichier</p>
              </>
            ) : (
              <>
                <svg width="40" height="40" viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <rect width="40" height="40" rx="8" fill="#1D6F42"/>
                  <text x="50%" y="56%" dominantBaseline="middle" textAnchor="middle" fill="white" fontSize="18" fontWeight="bold" fontFamily="Arial, sans-serif">X</text>
                </svg>
                <p className="hc-dropzone__label">
                  {dragging ? "Déposez le fichier ici" : "Glissez votre fichier Excel ici"}
                </p>
                <p className="hc-dropzone__hint">ou cliquez pour parcourir — .xlsx / .xls</p>
              </>
            )}
          </div>

          {error && (
            <p className="hc-error">{error}</p>
          )}
        </article>

        {/* Global info */}
        {data && (
          <article className="card">
            <p className="field-label" style={{ marginBottom: 12 }}>Données globales</p>
            <div className="hc-meta-row">
              <div className="hc-meta-item">
                <span className="hc-meta-label">From</span>
                <span className="hc-meta-value">{data.global.from}</span>
              </div>
              <div className="hc-meta-sep" />
              <div className="hc-meta-item">
                <span className="hc-meta-label">Until</span>
                <span className="hc-meta-value">{data.global.until}</span>
              </div>
              <div className="hc-meta-sep" />
              <div className="hc-meta-item">
                <span className="hc-meta-label">Segments</span>
                <span className="hc-meta-value">
                  {data.global.segments.map((s) => (
                    <span key={s} className="tool-pill active" style={{ marginRight: 4 }}>{s}</span>
                  ))}
                </span>
              </div>
            </div>
          </article>
        )}

        {/* Shared banners */}
        {data && (
          <article className="card">
            <p className="field-label" style={{ marginBottom: 12 }}>
              Bannières communes (après la bannière de chaque catégorie)
            </p>
            <div className="hc-shared-banners">
              {data.sharedBanners.map((shared) => (
                <SharedBannerCard
                  key={`${shared.name}-${shared.image}`}
                  banner={shared}
                />
              ))}
            </div>
            {data.sharedBanners.length === 0 && <p className="hc-error">Bannières « Boutique cadeaux » et « Bons plans » introuvables.</p>}
          </article>
        )}

        {/* Banners table */}
        {data && (
          <article className="card" style={{ padding: 0, overflow: "hidden" }}>
            <div style={{ padding: "16px 18px 12px", borderBottom: "1px solid var(--line)" }}>
              <p className="field-label" style={{ margin: 0 }}>
                Banners détectés — {data.banners.length}
              </p>
            </div>
            <table className="hc-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Nom</th>
                  <th>Entry Point</th>
                  <th>Composant</th>
                </tr>
              </thead>
              <tbody>
                {data.banners.map((banner, i) => {
                  const ignored = banner.ignored === true;
                  const missing = banner.entryPoint === "" && !ignored;
                  const isContainer = banner.entryPoint.startsWith("cmp_");
                  return (
                    <tr
                      key={banner.id}
                      className={missing ? "hc-row--error" : ignored ? "hc-row--ignored" : ""}
                    >
                      <td><span className={`hc-index${missing ? " hc-index--error" : ""}`}>{i + 1}</span></td>
                      <td><strong>{banner.name || "—"}</strong></td>
                      <td>
                        {ignored
                          ? <span className="hc-entry-ignored">Bannière inconnue — ignorée à l’export</span>
                          : missing
                          ? <span className="hc-entry-missing">⚠ Entry point manquant</span>
                          : <code className="hc-code" title={banner.entryPoint}>{banner.entryPoint}</code>
                        }
                      </td>
                      <td>
                        <code className="hc-code">
                          {ignored ? "Non incluse" : isContainer ? banner.name : buildDisplayName(banner.name, data.global.until)}
                        </code>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </article>
        )}

        {/* Download */}
        {data && validationErrors.length > 0 && (
          <article className="card">
            <p className="field-label" style={{ marginBottom: 8 }}>Erreurs de validation — export bloqué</p>
            {validationErrors.map((message) => (
              <p key={message} className="hc-error" style={{ margin: "4px 0" }}>{message}</p>
            ))}
          </article>
        )}

        {data && (
          <article className="card" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16 }}>
            <div>
              <strong style={{ display: "block", marginBottom: 2 }}>Prêt à exporter</strong>
              <p style={{ margin: 0, color: "var(--muted)", fontSize: 13 }}>
                {data.banners.filter(b => b.entryPoint !== "").length} banners · {data.global.from} → {data.global.until}
              </p>
            </div>
            <button className="hc-download-btn" onClick={handleDownload} disabled={validationErrors.length > 0}>
              ↓ Télécharger le XML
            </button>
          </article>
        )}
      </section>
      </div>
    </>
  );
}
