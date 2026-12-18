import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import type { RajafoliesParsedEntry, RajafoliesParsedWorkbook } from "../../logic/parser";
import { createRajafoliesImageAssets } from "../../logic/imageAssets";

type FormTabProps = Readonly<{
  draft: RajafoliesParsedWorkbook | null;
  onChange: (draft: RajafoliesParsedWorkbook) => void;
  country: string;
  countryOptions: string[];
  countryDetectionSource: "filename" | "sheet" | "workbook" | null;
  onCountryChange: (country: string) => void;
  campaignCode: string;
  onCampaignCodeChange: (campaignCode: string) => void;
}>;

function getCountryDetectionLabel(source: FormTabProps["countryDetectionSource"]): string {
  switch (source) {
    case "filename": return "le nom du fichier";
    case "sheet": return "la feuille Excel";
    case "workbook": return "le contenu Excel";
    default: return "";
  }
}

function createEmptyGift(): RajafoliesParsedEntry {
  return {
    rawTitle: "",
    title: "",
    id: "",
    amount: null,
    thresholdText: "",
    description: "",
    detailedDescription: "",
    badge: "",
    codePromo: "",
    codeInstruction: "",
    detailsCta: "",
    legalMentions: "",
    image: "",
    imageLarge: "",
    logo: "",
    giftLabel: "",
    slider: [],
  };
}

function isImageUrl(value: string): boolean {
  return /^(https?:\/\/|\/)/iu.test(value);
}

export function FormTab({
  draft,
  onChange,
  country,
  countryOptions,
  countryDetectionSource,
  onCountryChange,
  campaignCode,
  onCampaignCodeChange,
}: FormTabProps) {
  const [activeGiftTabs, setActiveGiftTabs] = useState<Record<number, "gift" | "description">>({});
  const [imageGenerationMessage, setImageGenerationMessage] = useState("");

  if (!draft) {
    return (
      <section className="content-grid">
        <article className="card form-card">
          <p className="status-box info">Importe un brief Excel pour préremplir le formulaire.</p>
        </article>
      </section>
    );
  }

  const currentDraft = draft as RajafoliesParsedWorkbook;

  function updateGift(index: number, updates: Partial<RajafoliesParsedEntry>) {
    onChange({
      ...currentDraft,
      giftEntries: currentDraft.giftEntries.map((gift, giftIndex) =>
        giftIndex === index ? { ...gift, ...updates } : gift,
      ),
    });
  }

  function removeGift(index: number) {
    onChange({
      ...currentDraft,
      giftEntries: currentDraft.giftEntries.filter((_, giftIndex) => giftIndex !== index),
    });
  }

  function addGift() {
    onChange({ ...currentDraft, giftEntries: [...currentDraft.giftEntries, createEmptyGift()] });
  }

  function completeGiftImageUrls() {
    let updatedCount = 0;
    const unsupportedGifts: number[] = [];
    const giftEntries = currentDraft.giftEntries.map((gift, index) => {
      const assets = createRajafoliesImageAssets(campaignCode, country, index + 1);
      if (!assets) {
        unsupportedGifts.push(index + 1);
        return gift;
      }

      const nextGift = {
        ...gift,
        image: isImageUrl(gift.image) ? gift.image : assets.basket,
        imageLarge: isImageUrl(gift.imageLarge) ? gift.imageLarge : assets.lp,
        logo: isImageUrl(gift.logo) ? gift.logo : assets.logo,
        slider: gift.slider.some(isImageUrl) ? gift.slider.filter(isImageUrl) : assets.popup,
      };
      if (
        nextGift.image !== gift.image
        || nextGift.imageLarge !== gift.imageLarge
        || nextGift.logo !== gift.logo
        || nextGift.slider.length !== gift.slider.length
      ) {
        updatedCount += 1;
      }
      return nextGift;
    });

    onChange({ ...currentDraft, giftEntries });
    setImageGenerationMessage(unsupportedGifts.length
      ? `URLs complétées pour ${updatedCount} cadeau${updatedCount === 1 ? "" : "x"}. Nomenclature indisponible pour les cadeaux ${unsupportedGifts.join(", ")}.`
      : `URLs complétées pour ${updatedCount} cadeau${updatedCount === 1 ? "" : "x"}. Les URLs valides ont été conservées.`);
  }

  return (
    <section className="content-grid form-layout rajafolies-form-layout">
      <article className="card form-card">
        <div className="form-head">
          <div className="form-copy">
            <strong>Conditions générales</strong>
                <p>Feuille source : {currentDraft.sourceSheetName}</p>
          </div>
              <span className="badge">{currentDraft.mainBannerEntries.length} MainBanner</span>
        </div>
        <div className="field-group rajafolies-country-field">
          <label className="field-label" htmlFor="rajafolies-country">Pays utilisé pour les libellés</label>
          <select
            id="rajafolies-country"
            className="select-input"
            value={country}
            onChange={(event) => onCountryChange(event.target.value)}
          >
            <option value="">Choisir un pays</option>
            {countryOptions.map((countryOption) => (
              <option key={countryOption} value={countryOption}>{countryOption}</option>
            ))}
          </select>
          {countryDetectionSource ? (
            <span className="rajafolies-country-hint">Pays détecté depuis {getCountryDetectionLabel(countryDetectionSource)}.</span>
          ) : null}
        </div>
        <div className="rajafolies-image-controls">
          <div className="field-group">
            <label className="field-label" htmlFor="rajafolies-image-campaign">Code campagne visuels</label>
            <input
              id="rajafolies-image-campaign"
              className="json-input text-input"
              value={campaignCode}
              onChange={(event) => onCampaignCodeChange(event.target.value)}
            />
          </div>
          <button
            className="ghost-button rajafolies-generate-images"
            type="button"
            onClick={completeGiftImageUrls}
            disabled={!country || !campaignCode.trim() || !currentDraft.giftEntries.length}
          >
            Générer les URLs des images
          </button>
          {imageGenerationMessage ? <output className="rajafolies-image-generation-message" role="status">{imageGenerationMessage}</output> : null}
        </div>
        <div className="field-group">
          <label className="field-label" htmlFor="rajafolies-modal-conditions">Mentions générales</label>
          <textarea
            id="rajafolies-modal-conditions"
            className="json-input"
            rows={4}
            value={currentDraft.modalConditions}
            onChange={(event) => onChange({ ...currentDraft, modalConditions: event.target.value })}
          />
        </div>
      </article>

      {currentDraft.giftEntries.map((gift, index) => {
        const fieldId = `rajafolies-gift-${index}`;
        const activeTab = activeGiftTabs[index] || "gift";
        const giftLabel = gift.rawTitle || `Cadeau ${index + 1}`;
        return (
          <details className="accordion-item rajafolies-gift-accordion" key={index}>
            <summary className="accordion-summary">
              <span className="accordion-title-row">
                <strong>{giftLabel}</strong>
                <span className="rajafolies-gift-chevron" aria-hidden="true" />
              </span>
              <span className="accordion-description">Cadeau {index + 1}</span>
            </summary>

            <div className="accordion-body">
              <div className="preview-tabs rajafolies-gift-tabs" role="tablist" aria-label={`Sections de ${giftLabel}`}>
                <button
                  id={`${fieldId}-gift-tab`}
                  className={`preview-tab${activeTab === "gift" ? " active" : ""}`}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === "gift"}
                  aria-controls={`${fieldId}-gift-panel`}
                  onClick={() => setActiveGiftTabs((tabs) => ({ ...tabs, [index]: "gift" }))}
                >
                  Carte cadeau
                </button>
                <button
                  id={`${fieldId}-description-tab`}
                  className={`preview-tab${activeTab === "description" ? " active" : ""}`}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === "description"}
                  aria-controls={`${fieldId}-description-panel`}
                  onClick={() => setActiveGiftTabs((tabs) => ({ ...tabs, [index]: "description" }))}
                >
                  Description
                </button>
              </div>

              {activeTab === "gift" ? (
                <div id={`${fieldId}-gift-panel`} className="rajafolies-gift-panel" role="tabpanel" aria-labelledby={`${fieldId}-gift-tab`}>
                  <div className="rajafolies-form-grid">
                    <div className="field-group">
                      <label className="field-label" htmlFor={`${fieldId}-name`}>Nom du cadeau</label>
                      <input id={`${fieldId}-name`} className="json-input text-input" value={gift.rawTitle} onChange={(event) => updateGift(index, { rawTitle: event.target.value })} />
                    </div>
                    <div className="field-group">
                      <label className="field-label" htmlFor={`${fieldId}-amount`}>Seuil d’achat</label>
                      <input
                        id={`${fieldId}-amount`}
                        className="json-input text-input"
                        type="number"
                        min="0"
                        step="0.01"
                        value={gift.amount ?? ""}
                        onChange={(event) => updateGift(index, { amount: event.target.value === "" ? null : Number(event.target.value) })}
                      />
                    </div>
                    <div className="field-group">
                      <label className="field-label" htmlFor={`${fieldId}-threshold-text`}>Texte du seuil</label>
                      <input id={`${fieldId}-threshold-text`} className="json-input text-input" value={gift.thresholdText} onChange={(event) => updateGift(index, { thresholdText: event.target.value })} />
                    </div>
                    <div className="field-group">
                      <label className="field-label" htmlFor={`${fieldId}-description`}>Description courte</label>
                      <textarea id={`${fieldId}-description`} className="json-input" rows={3} value={gift.description} onChange={(event) => updateGift(index, { description: event.target.value })} />
                    </div>
                    <div className="field-group">
                      <label className="field-label" htmlFor={`${fieldId}-promo-code`}>Code promo</label>
                      <input id={`${fieldId}-promo-code`} className="json-input text-input" value={gift.codePromo} onChange={(event) => updateGift(index, { codePromo: event.target.value })} />
                    </div>
                    <div className="field-group">
                      <label className="field-label" htmlFor={`${fieldId}-code-instruction`}>Instruction du code</label>
                      <input id={`${fieldId}-code-instruction`} className="json-input text-input" value={gift.codeInstruction} onChange={(event) => updateGift(index, { codeInstruction: event.target.value })} />
                    </div>
                    <div className="field-group">
                      <label className="field-label" htmlFor={`${fieldId}-details-cta`}>CTA détails</label>
                      <input id={`${fieldId}-details-cta`} className="json-input text-input" value={gift.detailsCta} onChange={(event) => updateGift(index, { detailsCta: event.target.value })} />
                    </div>
                    <div className="field-group">
                      <label className="field-label" htmlFor={`${fieldId}-logo`}>URL logo</label>
                      <input id={`${fieldId}-logo`} className="json-input text-input" type="url" value={gift.logo} onChange={(event) => updateGift(index, { logo: event.target.value })} />
                    </div>
                    <div className="field-group">
                      <label className="field-label" htmlFor={`${fieldId}-image`}>URL Basket gift (400 px)</label>
                      <input id={`${fieldId}-image`} className="json-input text-input" type="url" value={gift.image} onChange={(event) => updateGift(index, { image: event.target.value })} />
                    </div>
                    <div className="field-group">
                      <label className="field-label" htmlFor={`${fieldId}-image-large`}>URL LP-Gift (900 px)</label>
                      <input id={`${fieldId}-image-large`} className="json-input text-input" type="url" value={gift.imageLarge} onChange={(event) => updateGift(index, { imageLarge: event.target.value })} />
                    </div>
                  </div>
                </div>
              ) : (
                <div id={`${fieldId}-description-panel`} className="rajafolies-gift-panel" role="tabpanel" aria-labelledby={`${fieldId}-description-tab`}>
                  <div className="rajafolies-form-grid">
                    <div className="field-group">
                      <label className="field-label" htmlFor={`${fieldId}-title`}>Titre de la description</label>
                      <input id={`${fieldId}-title`} className="json-input text-input" value={gift.title} onChange={(event) => updateGift(index, { title: event.target.value })} />
                    </div>
                    <div className="field-group rajafolies-form-field-wide">
                      <label className="field-label" htmlFor={`${fieldId}-detailed-description`}>Description détaillée</label>
                      <textarea id={`${fieldId}-detailed-description`} className="json-input" rows={4} value={gift.detailedDescription} onChange={(event) => updateGift(index, { detailedDescription: event.target.value })} />
                    </div>
                    <div className="field-group rajafolies-form-field-wide">
                      <span className="field-label">Images du pop-up</span>
                      <div className="rajafolies-image-list">
                        {gift.slider.map((imageUrl, imageIndex) => {
                          const imageFieldId = `${fieldId}-slider-${imageIndex}`;
                          const isImageUrl = /^(https?:\/\/|\/)/iu.test(imageUrl);

                          return (
                            <div className="rajafolies-image-row" key={imageFieldId}>
                              <div className="rajafolies-image-preview">
                                {isImageUrl ? (
                                  <img src={imageUrl} alt="" loading="lazy" />
                                ) : (
                                  <span>{imageUrl ? "URL invalide" : "Aperçu"}</span>
                                )}
                              </div>
                              <input
                                id={imageFieldId}
                                className="json-input text-input"
                                type="url"
                                aria-label={`URL de l’image ${imageIndex + 1} du pop-up`}
                                placeholder="https://..."
                                value={imageUrl}
                                onChange={(event) => updateGift(index, {
                                  slider: gift.slider.map((url, currentIndex) => currentIndex === imageIndex ? event.target.value : url),
                                })}
                                onPaste={(event) => {
                                  const pastedUrls = event.clipboardData.getData("text").split(/\r?\n/u).map((url) => url.trim()).filter(Boolean);
                                  if (pastedUrls.length < 2) return;
                                  event.preventDefault();
                                  const slider = [...gift.slider];
                                  slider.splice(imageIndex, 1, ...pastedUrls);
                                  updateGift(index, { slider });
                                }}
                              />
                              <button
                                className="ghost-button rajafolies-image-remove"
                                type="button"
                                aria-label={`Supprimer l’image ${imageIndex + 1} du pop-up`}
                                title="Supprimer l’image"
                                onClick={() => updateGift(index, { slider: gift.slider.filter((_, currentIndex) => currentIndex !== imageIndex) })}
                              >
                                <Trash2 size={17} aria-hidden="true" />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                      <button
                        className="ghost-button rajafolies-add-image"
                        type="button"
                        onClick={() => updateGift(index, { slider: [...gift.slider, ""] })}
                      >
                        <Plus size={17} aria-hidden="true" />
                        Ajouter une image
                      </button>
                    </div>
                    <div className="field-group rajafolies-form-field-wide">
                      <label className="field-label" htmlFor={`${fieldId}-legal-mentions`}>Mentions légales</label>
                      <textarea id={`${fieldId}-legal-mentions`} className="json-input" rows={4} value={gift.legalMentions} onChange={(event) => updateGift(index, { legalMentions: event.target.value })} />
                    </div>
                  </div>
                </div>
              )}

              <div className="accordion-actions">
                <button className="ghost-button" type="button" onClick={() => removeGift(index)}>
                  Supprimer
                </button>
              </div>
            </div>
          </details>
        );
      })}

      <div className="action-row">
        <button className="primary-button" type="button" onClick={addGift}>Ajouter un cadeau</button>
      </div>
    </section>
  );
}