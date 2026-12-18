import { useState, type ReactNode } from "react";
import * as XLSX from "xlsx";
import { PageHeader } from "../../shared/components/PageHeader";
import { ExcelTab, type RajafoliesStatus } from "./components/tabs/ExcelTab";
import { FormTab } from "./components/tabs/FormTab";
import { ResultTab } from "./components/tabs/ResultTab";
import { generateRajafoliesOutput, type RajafoliesLabelsSource } from "./logic/generator";
import { detectRajafoliesCountry, parseRajafoliesWorkbook, type RajafoliesParsedWorkbook } from "./logic/parser";
import labelsSourceJson from "./labels.json";
import "./rajafolies.css";

type RajafoliesTab = "excel" | "form" | "json" | "result";

const labelsSource = labelsSourceJson as RajafoliesLabelsSource;
const countryOptions = Object.keys(labelsSource);

function downloadJson(filename: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function RajafoliesWorkflowPage() {
  const [activeTab, setActiveTab] = useState<RajafoliesTab>("excel");
  const [file, setFile] = useState<File | null>(null);
  const [source, setSource] = useState("");
  const [status, setStatus] = useState<RajafoliesStatus>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [formDraft, setFormDraft] = useState<RajafoliesParsedWorkbook | null>(null);
  const [country, setCountry] = useState("");
  const [campaignCode, setCampaignCode] = useState("2611");
  const [countryDetectionSource, setCountryDetectionSource] = useState<"filename" | "sheet" | "workbook" | null>(null);
  const canGenerateJson = Boolean(formDraft && country && labelsSource?.[country]);
  const generatedOutput = canGenerateJson && formDraft
    ? generateRajafoliesOutput(formDraft, { cardSize: "large", country, labelsSource })
    : null;

  async function handleFileReceived(nextFile: File, fileSource: string) {
    setFile(nextFile);
    setSource(fileSource);
    setFormDraft(null);
    setStatus({ tone: "info", message: `Analyse de ${nextFile.name}…` });
    setIsProcessing(true);

    try {
      const workbookData = await nextFile.arrayBuffer();
      const workbook = XLSX.read(workbookData, { type: "array" });
      const parsed = parseRajafoliesWorkbook(workbook);
      const draft = structuredClone(parsed);
      const detection = detectRajafoliesCountry(nextFile.name, parsed.sourceSheetName, countryOptions, workbook);
      const countryMessage = detection.country
        ? `Pays proposé : ${detection.country}.`
        : "Pays à sélectionner dans l’étape suivante.";

      setFormDraft(draft);
      setCountry(detection.country || "");
      setCountryDetectionSource(detection.source);
      setActiveTab("form");
      setStatus({
        tone: "success",
        message: `${parsed.giftEntries.length} cadeau${parsed.giftEntries.length === 1 ? "" : "x"} et ${parsed.mainBannerEntries.length} MainBanner${parsed.mainBannerEntries.length === 1 ? "" : "s"} détectés dans ${parsed.sourceSheetName}. ${countryMessage}`,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Impossible d’analyser le classeur.";
      setStatus({ tone: "error", message });
    } finally {
      setIsProcessing(false);
    }
  }

  function handleFileRemoved() {
    setFile(null);
    setSource("");
    setFormDraft(null);
    setCountry("");
    setCountryDetectionSource(null);
    setStatus(null);
    setActiveTab("excel");
  }

  function handleDownloadJson() {
    if (!generatedOutput) return;
    downloadJson(`${country}-rajafolies.json`, generatedOutput);
  }

  function renderActivePanel(): ReactNode {
    switch (activeTab) {
      case "excel":
        return (
          <div id="rajafolies-excel-panel" role="tabpanel" aria-label="Excel">
            <ExcelTab
              file={file}
              source={source}
              status={status}
              isProcessing={isProcessing}
              onFileReceived={handleFileReceived}
              onFileRemoved={handleFileRemoved}
              onStatusChange={setStatus}
            />
          </div>
        );
      case "form":
        return (
          <div id="rajafolies-form-panel" role="tabpanel" aria-label="Formulaire">
            <FormTab
              draft={formDraft}
              onChange={setFormDraft}
              country={country}
              countryOptions={countryOptions}
              countryDetectionSource={countryDetectionSource}
              onCountryChange={(nextCountry) => {
                setCountry(nextCountry);
                setCountryDetectionSource(null);
              }}
              campaignCode={campaignCode}
              onCampaignCodeChange={setCampaignCode}
            />
          </div>
        );
      case "json":
        return (
          <div id="rajafolies-json-panel" role="tabpanel" aria-label="JSON">
            <section className="content-grid form-layout">
              <article className="card form-card">
                <div className="form-head">
                  <div className="form-copy">
                    <strong>JSON généré</strong>
                    <p>{country} · {formDraft?.giftEntries.length || 0} cadeaux · format large</p>
                  </div>
                  <button className="primary-button" type="button" onClick={handleDownloadJson} disabled={!generatedOutput}>
                    Télécharger le JSON
                  </button>
                </div>
                {generatedOutput ? (
                  <pre className="preview-box rajafolies-json-preview">{JSON.stringify(generatedOutput, null, 2)}</pre>
                ) : (
                  <p className="status-box warning">Sélectionne un pays disponible dans labels-source.json pour générer un JSON avec les bons libellés.</p>
                )}
              </article>
            </section>
          </div>
        );
      case "result":
        return (
          <div id="rajafolies-result-panel" role="tabpanel" aria-label="Résultat visuel">
            <ResultTab output={generatedOutput} />
          </div>
        );
    }
  }

  return (
    <>
      <PageHeader title="Rajafolies" subtitle="Import du brief Excel" />
      <div className="preview-tabs rajafolies-tabs" role="tablist" aria-label="Étapes Rajafolies">
        <button
          className={`preview-tab${activeTab === "excel" ? " active" : ""}`}
          type="button"
          role="tab"
          aria-selected={activeTab === "excel"}
          aria-controls="rajafolies-excel-panel"
          onClick={() => setActiveTab("excel")}
        >
          Excel
        </button>
        <button
          className={`preview-tab${activeTab === "form" ? " active" : ""}`}
          type="button"
          role="tab"
          aria-selected={activeTab === "form"}
          aria-controls="rajafolies-form-panel"
          onClick={() => setActiveTab("form")}
        >
          Formulaire
        </button>
        <button
          className={`preview-tab${activeTab === "json" ? " active" : ""}`}
          type="button"
          role="tab"
          aria-selected={activeTab === "json"}
          aria-controls="rajafolies-json-panel"
          onClick={() => setActiveTab("json")}
          disabled={!canGenerateJson}
          title={!canGenerateJson ? "Importe un brief et sélectionne un pays pour générer le JSON" : undefined}
        >
          JSON
        </button>
        <button
          className={`preview-tab${activeTab === "result" ? " active" : ""}`}
          type="button"
          role="tab"
          aria-selected={activeTab === "result"}
          aria-controls="rajafolies-result-panel"
          onClick={() => setActiveTab("result")}
          disabled={!generatedOutput}
          title={!generatedOutput ? "Génère d’abord le JSON" : undefined}
        >
          Résultat
        </button>
      </div>
      {renderActivePanel()}
    </>
  );
}