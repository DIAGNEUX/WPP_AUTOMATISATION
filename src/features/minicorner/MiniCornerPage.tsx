import { ChangeEvent, type DragEvent, useRef, useState } from "react";

import { PageHeader } from "../../shared/components/PageHeader";
import { processMiniCornerFiles } from "./logic/minicorner";

type StatusState = {
  tone: "info" | "success" | "warning" | "error";
  message: string;
} | null;

export function MiniCornerPage() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [status, setStatus] = useState<StatusState>(null);
  const [csvPreview, setCsvPreview] = useState("");
  const [dragging, setDragging] = useState(false);

  function updateSelectedFiles(nextFiles: File[]) {
    setFiles(nextFiles);
    setCsvPreview("");

    if (!nextFiles.length) {
      setStatus({ tone: "warning", message: "Aucun fichier sélectionné." });
      return;
    }

    setStatus({
      tone: "info",
      message:
        nextFiles.length > 1
          ? `${nextFiles.length} fichiers prêts à être fusionnés.`
          : `${nextFiles[0].name} prêt à être traité.`,
    });
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const nextFiles = event.target.files ? Array.from(event.target.files) : [];
    updateSelectedFiles(nextFiles);
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    const nextFiles = Array.from(event.dataTransfer.files || []).filter((file) => /\.(xlsx|xls)$/i.test(file.name));
    updateSelectedFiles(nextFiles);
  }

  function handleReset() {
    setFiles([]);
    setCsvPreview("");
    setStatus(null);
  }

  function downloadFile(content: string, filename: string, mimeType: string) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");

    anchor.href = url;
    anchor.download = filename;
    anchor.style.display = "none";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();

    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  async function runMiniCornerProcessing(inputFiles: File[]) {
    if (!inputFiles.length) {
      setStatus({ tone: "warning", message: "Choisis d’abord un ou plusieurs fichiers Excel." });
      return;
    }

    setIsProcessing(true);
    setStatus({
      tone: "info",
      message:
        inputFiles.length > 1
          ? `Traitement en lot de ${inputFiles.length} fichiers en cours...`
          : `Traitement de ${inputFiles[0].name} en cours...`,
    });

    try {
      const result = await processMiniCornerFiles(inputFiles);
      downloadFile(result.csv, result.filename, "text/csv;charset=utf-8");
      setCsvPreview(result.csv);
      setStatus({
        tone: "success",
        message:
          result.filesCount > 1
            ? `${result.filesCount} fichiers traités et fusionnés. CSV exporté: ${result.filename}`
            : `Traitement termine. CSV exporte: ${result.filename}`,
      });
    } catch (error) {
      setStatus({
        tone: "error",
        message: error instanceof Error ? error.message : "Une erreur inconnue est survenue.",
      });
    } finally {
      setIsProcessing(false);
    }
  }

  async function handleJsonExport() {
    if (!files.length) {
      setStatus({ tone: "warning", message: "Choisis d’abord un ou plusieurs fichiers Excel avant d’exporter le JSON." });
      return;
    }

    try {
      setIsProcessing(true);
      setStatus({ tone: "info", message: `Génération des MainBanners depuis ${files.length} fichier(s)...` });

      const result = await processMiniCornerFiles(files);

      const mainBanners = result.processedFiles
        .map((f) => ({
          id: f.resolvedCategoryId || f.sortKey,
          title: f.bannerTitle || f.displayName,
        }))
        .filter((entry) => entry.id && entry.title);

      const filename = files.length === 1
        ? files[0].name.replace(/\.(xlsx|xls)$/i, "") + "-mainbanners.json"
        : "mainbanners.json";
      downloadFile(JSON.stringify(mainBanners, null, 2), filename, "application/json;charset=utf-8");
      setStatus({ tone: "success", message: `JSON exporté : ${filename} — ${mainBanners.length} MainBanner(s) sur ${files.length} fichier(s)` });
    } catch (error) {
      setStatus({
        tone: "error",
        message: error instanceof Error ? error.message : "Impossible de générer le JSON.",
      });
    } finally {
      setIsProcessing(false);
    }
  }

  async function handleRun() {
    await runMiniCornerProcessing(files);
  }

  return (
    <>
      <PageHeader
        title="MiniCorner"
        subtitle=""
      />

      <section className="content-grid form-layout">
        <article className="card form-card minicorner-card">
          <div className="status-box warning">
            Les identifiants ne sont pas vérifiés dans le catalogue. Vérifiez-les manuellement avant utilisation.
          </div>
          <div className="card" style={{ padding: 0, overflow: "hidden" }}>
            <div
              className={`hc-dropzone${dragging ? " hc-dropzone--over" : ""}${files.length ? " hc-dropzone--done" : ""}`}
              onDragOver={(event) => {
                event.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={handleDrop}
              onClick={() => inputRef.current?.click()}
            >
              <input
                ref={inputRef}
                id="minicorner-files"
                className="sr-only"
                type="file"
                accept=".xlsx,.xls"
                multiple
                onChange={handleFileChange}
              />

              {files.length ? (
                <>
                  <span className="hc-dropzone__icon">✓</span>
                  <p className="hc-dropzone__label">
                    {files.length === 1 ? files[0].name : `${files.length} fichiers sélectionnés`}
                  </p>
                  <p className="hc-dropzone__hint">Cliquer pour changer la sélection</p>
                </>
              ) : (
                <>
                  <svg width="40" height="40" viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <rect width="40" height="40" rx="8" fill="#1D6F42"/>
                    <text x="50%" y="56%" dominantBaseline="middle" textAnchor="middle" fill="white" fontSize="18" fontWeight="bold" fontFamily="Arial, sans-serif">X</text>
                  </svg>
                  <p className="hc-dropzone__label">
                    {dragging ? "Déposez vos fichiers ici" : "Glissez vos fichiers Excel ici"}
                  </p>
                  <p className="hc-dropzone__hint">ou cliquez pour parcourir — .xlsx / .xls</p>
                </>
              )}
            </div>

            {files.length ? (
              <div className="mini-file-list">
                {files.slice(0, 5).map((file) => (
                  <span key={`${file.name}-${file.size}-${file.lastModified}`} className="tool-pill active">
                    {file.name}
                  </span>
                ))}
                {files.length > 5 ? <span className="tool-pill">+{files.length - 5} autres</span> : null}
              </div>
            ) : null}
          </div>

          <div className="action-row">
            <button className="primary-button" type="button" onClick={handleRun} disabled={isProcessing}>
              {isProcessing ? "Traitement..." : "Traiter"}
            </button>
            <button className="ghost-button" type="button" onClick={handleJsonExport} disabled={isProcessing || !files.length}>
              Télécharger le JSON
            </button>
            <button className="ghost-button" type="button" onClick={handleReset} disabled={isProcessing || !files.length}>
              Reinitialiser
            </button>
          </div>

          {status ? <div className={`status-box ${status.tone}`}>{status.message}</div> : null}
        </article>

        {csvPreview ? (
          <article className="card form-card minicorner-card">
            <div className="preview-head">
              <h3>Aperçu CSV</h3>
            </div>

            <pre className="preview-box">{csvPreview}</pre>
          </article>
        ) : null}
      </section>
    </>
  );
}
