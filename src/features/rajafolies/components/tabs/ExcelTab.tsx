import { type ChangeEvent, type DragEvent, useRef, useState } from "react";
import { downloadRajafoliesExcel, isRajafoliesExcelFile } from "../../logic/excel";

export type RajafoliesStatus = {
  tone: "info" | "success" | "warning" | "error";
  message: string;
} | null;

type ExcelTabProps = Readonly<{
  file: File | null;
  source: string;
  status: RajafoliesStatus;
  isProcessing: boolean;
  onFileReceived: (file: File, source: string) => Promise<void>;
  onFileRemoved: () => void;
  onStatusChange: (status: RajafoliesStatus) => void;
}>;

export function ExcelTab({
  file,
  source,
  status,
  isProcessing,
  onFileReceived,
  onFileRemoved,
  onStatusChange,
}: ExcelTabProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);


  async function acceptFile(nextFile: File, fileSource: string) {
    if (!isRajafoliesExcelFile(nextFile)) {
      onStatusChange({ tone: "error", message: "Format non pris en charge. Sélectionne un fichier .xlsx ou .xls." });
      return;
    }
    await onFileReceived(nextFile, fileSource);
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const selectedFile = event.currentTarget.files?.[0];
    if (selectedFile) void acceptFile(selectedFile, "Ordinateur");
    event.currentTarget.value = "";
  }

  function handleDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    setIsDragging(false);
    if (event.dataTransfer.files.length !== 1) {
      onStatusChange({ tone: "warning", message: "Dépose un seul fichier Excel à la fois." });
      return;
    }
    void acceptFile(event.dataTransfer.files[0], "Ordinateur");
  }

  return (
    <section className="content-grid form-layout rajafolies-import-layout">
      <article className="card form-card minicorner-card">
        <div className="form-head">
          <div className="form-copy">
            <strong>Depuis l’ordinateur</strong>
            <p>Excel · .xlsx ou .xls</p>
          </div>
        </div>
        <input
          ref={inputRef}
          id="rajafolies-excel-input"
          className="sr-only"
          type="file"
          accept=".xlsx,.xls"
          onChange={handleFileChange}
          disabled={isProcessing}
        />
        <label
          htmlFor="rajafolies-excel-input"
          className={`hc-dropzone${isDragging ? " hc-dropzone--over" : ""}${file && source === "Ordinateur" ? " hc-dropzone--done" : ""}`}
          onDragOver={(event) => {
            event.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
        >
          {file && source === "Ordinateur" ? (
            <>
              <span className="hc-dropzone__icon">✓</span>
              <p className="hc-dropzone__label">{file.name}</p>
              <p className="hc-dropzone__hint">Cliquer pour changer de fichier</p>
            </>
          ) : (
            <>
              <svg aria-hidden="true" width="40" height="40" viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg">
                <rect width="40" height="40" rx="8" fill="#1D6F42" />
                <text x="50%" y="56%" dominantBaseline="middle" textAnchor="middle" fill="white" fontSize="18" fontWeight="bold" fontFamily="Arial, sans-serif">X</text>
              </svg>
              <p className="hc-dropzone__label">
                {isDragging ? "Dépose le fichier ici" : "Glisse ton fichier Excel ici"}
              </p>
              <p className="hc-dropzone__hint">ou clique pour parcourir — .xlsx / .xls</p>
            </>
          )}
        </label>
      </article>

      {status ? <output className={`status-box ${status.tone}`}>{status.message}</output> : null}

      {file ? (
        <article className="card form-card rajafolies-file-card">
          <div className="form-copy">
            <strong>{file.name}</strong>
            <p>{source} · {(file.size / 1024).toLocaleString("fr-FR", { maximumFractionDigits: 0 })} Ko</p>
          </div>
          <div className="action-row">
            <button className="primary-button" type="button" onClick={() => downloadRajafoliesExcel(file)}>
              Télécharger l’Excel
            </button>
            <button className="ghost-button" type="button" onClick={onFileRemoved} disabled={isProcessing}>
              Retirer
            </button>
          </div>
        </article>
      ) : null}
    </section>
  );
}