import { useRef, useState } from "react";
import * as XLSX from "xlsx";
import { PageHeader } from "../../shared/components/PageHeader";
import { parseBonsPlansExcel, type BonsPlansData } from "./logic/parser";
import { generateBonsPlansXml } from "./logic/xmlGenerator";

function BonsPlansImage({ image, title }: { image: string; title: string }) {
  const [unavailable, setUnavailable] = useState(false);

  if (!image.trim() || unavailable) {
    return (
      <div
        role="img"
        aria-label={`Image pas encore disponible pour ${title}`}
        style={{
          width: "100%", aspectRatio: "1 / 1", boxSizing: "border-box",
          display: "flex", alignItems: "center", justifyContent: "center",
          padding: 24, background: "#f0f0f0", color: "#666",
          textAlign: "center", fontSize: 14, lineHeight: 1.5,
        }}
      >
        Image pas encore disponible
      </div>
    );
  }

  return (
    <img
      src={`${image}?wid=510`}
      alt={title}
      style={{ width: "100%", aspectRatio: "1 / 1", objectFit: "cover", display: "block", background: "#f0f0f0" }}
      onError={() => setUnavailable(true)}
    />
  );
}

export function BonsPlansPage() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [data, setData] = useState<BonsPlansData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string>("");
  const [dragging, setDragging] = useState(false);
  const [activeFilter, setActiveFilter] = useState<string>("all");

  function processFile(file: File) {
    setFileName(file.name);
    setError(null);
    setData(null);
    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const buffer = evt.target?.result as ArrayBuffer;
        const workbook = XLSX.read(buffer, { type: "array", cellDates: false });
        const parsed = parseBonsPlansExcel(workbook);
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
    if (!data) return;
    const xml = generateBonsPlansXml(data);
    const blob = new Blob([xml], { type: "application/xml" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    const timestamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}-${pad(now.getHours())}-${pad(now.getMinutes())}`;
    a.download = `${timestamp}-bonsplans.xml`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <>
      <PageHeader
        title="Bons Plans"
        subtitle="Importe un fichier Excel pour générer le XML Intershop de la page bons plans."
        badge={data ? `${data.banners.length} bons plans` : undefined}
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
                {data.global.segments.length > 0 && (
                  <>
                    <div className="hc-meta-sep" />
                    <div className="hc-meta-item">
                      <span className="hc-meta-label">Segments</span>
                      <span className="hc-meta-value">
                        {data.global.segments.map((s) => (
                          <span key={s} className="tool-pill active" style={{ marginRight: 4 }}>{s}</span>
                        ))}
                      </span>
                    </div>
                  </>
                )}
              </div>
            </article>
          )}

          {/* Preview visuel */}
          {data && (
            <article className="card">
              {/* Filtres */}
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 20 }}>
                {([["all", "Tous"]] as [string, string][]).concat(
                  Array.from(new Map(data.banners.filter(b => b.filtre).map(b => [b.filtre, b.filtreLabel])))
                ).map(([cssClass, label]) => (
                  <button
                    key={cssClass}
                    onClick={() => setActiveFilter(cssClass)}
                    style={{
                      padding: "5px 12px", borderRadius: 4, fontWeight: 700, fontSize: 11,
                      cursor: "pointer", border: "1px solid #014a94", textTransform: "uppercase",
                      letterSpacing: "0.04em", transition: "all .15s",
                      background: activeFilter === cssClass ? "#014a94" : "white",
                      color: activeFilter === cssClass ? "white" : "#014a94",
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {/* Cards grid */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", gap: 16 }}>
                {data.banners
                  .filter(b => activeFilter === "all" || b.filtre === activeFilter)
                  .map((banner, i) => (
                    <div key={i} style={{
                      border: "1px solid #e0e0e0", borderRadius: 8, overflow: "hidden",
                      background: "white", display: "flex", flexDirection: "column",
                      boxShadow: "0 1px 4px rgba(0,0,0,0.06)",
                    }}>
                      <BonsPlansImage key={banner.image} image={banner.image} title={banner.titre} />
                      <div style={{ padding: "12px 14px 14px", display: "flex", flexDirection: "column", gap: 4, flex: 1 }}>
                        <strong style={{ fontSize: 13, color: "#1a1a1a", lineHeight: 1.3 }}>{banner.titre}</strong>
                        <p style={{ margin: 0, fontSize: 12, color: "#666", lineHeight: 1.4, flex: 1 }}>{banner.sousTitre}</p>
                        <a
                          href={banner.lien}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{
                            marginTop: 10, display: "block", textAlign: "center",
                            background: "#ff0000", color: "white", borderRadius: 20,
                            padding: "8px 12px", fontSize: 11, fontWeight: 700,
                            textDecoration: "none", textTransform: "uppercase", letterSpacing: "0.05em",
                          }}
                        >
                          Profitez-en !
                        </a>
                      </div>
                    </div>
                  ))}
              </div>
            </article>
          )}

          {/* Download */}
          {data && (
            <article className="card" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16 }}>
              <div>
                <strong style={{ display: "block", marginBottom: 2 }}>Prêt à exporter</strong>
                <p style={{ margin: 0, color: "var(--muted)", fontSize: 13 }}>
                  {data.banners.length} bons plans · {data.global.from} → {data.global.until}
                </p>
              </div>
              <button className="hc-download-btn" onClick={handleDownload}>
                ↓ Télécharger le XML
              </button>
            </article>
          )}
        </section>
      </div>
    </>
  );
}
