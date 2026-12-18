import { useEffect, useState, type ReactNode } from "react";
import { Check, ChevronLeft, ChevronRight, Copy } from "lucide-react";
import type { RajafoliesGift, RajafoliesLabels, RajafoliesOutput, RajafoliesProduct } from "../../logic/generator";

type ResultTabProps = Readonly<{
  output: RajafoliesOutput | null;
}>;

type GiftSelection = Readonly<{
  product: RajafoliesProduct;
  gift: RajafoliesGift;
}>;

function getLabel(labels: RajafoliesLabels, key: string, fallback: string): string {
  const value = labels[key];
  return typeof value === "string" ? value : fallback;
}

function renderSafeMarkup(markup: string): ReactNode {
  const parsed = new DOMParser().parseFromString(markup, "text/html");

  function renderNode(node: Node, key: number): ReactNode {
    if (node.nodeType === 3) return node.textContent;
    if (!(node instanceof Element)) return null;

    const children = Array.from(node.childNodes).map((child, index) => renderNode(child, index));
    switch (node.tagName.toLowerCase()) {
      case "br": return <br key={key} />;
      case "p": return <p key={key}>{children}</p>;
      case "sup": return <sup key={key}>{children}</sup>;
      case "strong": return <strong key={key}>{children}</strong>;
      case "em": return <em key={key}>{children}</em>;
      case "a": {
        const href = node.getAttribute("href") || "";
        const isSafeLink = /^(https?:\/\/|\/)/iu.test(href);
        return isSafeLink
          ? <a key={key} href={href} target="_blank" rel="noreferrer">{children}</a>
          : <span key={key}>{children}</span>;
      }
      default: return <span key={key}>{children}</span>;
    }
  }

  return <>{Array.from(parsed.body.childNodes).map((node, index) => renderNode(node, index))}</>;
}

function getImageUrl(value: string): string {
  return /^(https?:\/\/|\/)/iu.test(value) ? value : "";
}

function getCardImageUrl(gift: RajafoliesGift): string {
  return getImageUrl(gift.GiftImageLarge) || getImageUrl(gift.GiftImage);
}

function getGiftImages(gift: RajafoliesGift): string[] {
  const popinImages = gift.GiftContent.flatMap((content) => content.slider);
  return [...new Set(popinImages.map(getImageUrl).filter(Boolean))];
}

function formatAmount(value: number): string {
  return new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(value);
}

export function ResultTab({ output }: ResultTabProps) {
  const [selectedGift, setSelectedGift] = useState<GiftSelection | null>(null);
  const [activeImage, setActiveImage] = useState(0);
  const [copiedGiftId, setCopiedGiftId] = useState<string | null>(null);
  const labels = output?.labels || {};
  const products = output?.products || [];

  useEffect(() => {
    if (!selectedGift) return undefined;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setSelectedGift(null);
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [selectedGift]);

  async function copyPromoCode(gift: RajafoliesGift) {
    if (!gift.GiftPromoCode) return;
    try {
      await navigator.clipboard.writeText(gift.GiftPromoCode);
      setCopiedGiftId(String(gift.id));
    } catch {
      setCopiedGiftId(null);
    }
  }

  if (!output || !products.some((product) => product.seuilGifts.length)) {
    return <p className="status-box info">Génère le JSON pour afficher l’aperçu Rajafolies.</p>;
  }

  const thresholdBefore = getLabel(labels, "TextSeuilBefore", "");
  const thresholdAfter = getLabel(labels, "TextSeuilAfter", "");
  const copyLabel = getLabel(labels, "TextCopyCode", "");
  const copiedLabel = getLabel(labels, "TextCopied", "Copié !");
  const detailsLabel = getLabel(labels, "TextMoreDetails", "Voir les détails");

  return (
    <section className="rajafolies-result" aria-label="Aperçu Rajafolies">
      {products.flatMap((product, productIndex) => product.seuilGifts.map((gift, giftIndex) => {
        const image = getCardImageUrl(gift);
        const logo = getImageUrl(gift.GiftLogo);
        const cardKey = `${productIndex}-${String(gift.id)}-${giftIndex}`;
        const imageIncludesLogo = /-LP-gift-/iu.test(image);
        const hasLogo = Boolean(logo && gift.options.logo && !imageIncludesLogo);

        return (
          <article className={`rajafolies-card rajafolies-card--${output.cardSize}`} key={cardKey}>
            <div className="rajafolies-card__visual">
              {image ? <img className="rajafolies-card__image" src={image} alt={gift.GiftName} /> : null}
              {hasLogo ? <img className="rajafolies-card__logo" src={logo} alt="" /> : null}
              {!image ? <span className="rajafolies-card__image-fallback">{gift.GiftName}</span> : null}
            </div>

            <div className="rajafolies-card__content">
              <h2>{gift.GiftName}</h2>
              {gift.GiftIntro ? <p className="rajafolies-card__intro">{gift.GiftIntro}</p> : null}
              <div className="rajafolies-card__threshold rajafolies-card--color">
                {thresholdBefore ? <span>{renderSafeMarkup(thresholdBefore)} </span> : null}
                <strong>{formatAmount(product.seuilMontant)}</strong>
                {thresholdAfter ? <span>{renderSafeMarkup(thresholdAfter)}</span> : null}
              </div>
              <div className="rajafolies-card__promo rajafolies-card--background">
                {copyLabel ? <span className="rajafolies-card__promo-label">{copyLabel}</span> : null}
                <div className="rajafolies-card__promo-code rajafolies-card--border">
                  <strong>{gift.GiftPromoCode}</strong>
                  <button
                    className="rajafolies-card__copy"
                    type="button"
                    aria-label={copiedGiftId === String(gift.id) ? copiedLabel : copyLabel || "Copier le code promo"}
                    title={copiedGiftId === String(gift.id) ? copiedLabel : "Copier le code promo"}
                    onClick={() => void copyPromoCode(gift)}
                    disabled={!gift.GiftPromoCode}
                  >
                    {copiedGiftId === String(gift.id) ? <Check size={19} aria-hidden="true" /> : <Copy size={19} aria-hidden="true" />}
                  </button>
                </div>
              </div>
              <button
                className="rajafolies-card__details rajafolies-card--color"
                type="button"
                onClick={() => {
                  setSelectedGift({ product, gift });
                  setActiveImage(0);
                }}
              >
                {detailsLabel}<span aria-hidden="true">→</span>
              </button>
            </div>
          </article>
        );
      }))}

      {selectedGift ? (() => {
        const { gift, product } = selectedGift;
        const images = getGiftImages(gift);
        const currentImage = images[activeImage] || images[0] || "";
        const logo = getImageUrl(gift.GiftLogo);
        const hasLogo = Boolean(logo && gift.options.logo);
        const conditions = gift.GiftLabel || getLabel(labels, "ModalConditions", "");
        const threshold = `${thresholdBefore} ${formatAmount(product.seuilMontant)} ${thresholdAfter}`.trim();

        return (
          <dialog open className="rajafolies-modal" aria-labelledby="rajafolies-modal-title" onClick={(event) => {
            if (event.target === event.currentTarget) setSelectedGift(null);
          }}>
            <section className="rajafolies-modal__dialog">
              <button className="rajafolies-modal__close" type="button" aria-label="Fermer" onClick={() => setSelectedGift(null)}>×</button>
              <header className="rajafolies-modal__header">
                {threshold ? <strong className="rajafolies-modal--color">{renderSafeMarkup(threshold)}</strong> : null}
                <h2 id="rajafolies-modal-title">{gift.GiftDescTitle || gift.GiftName}</h2>
              </header>
              <div className={`rajafolies-modal__intro${hasLogo ? " has-logo" : ""}`}>
                {hasLogo ? <img className="rajafolies-modal__logo" src={logo} alt="" /> : null}
                {gift.GiftDescText ? <p>{gift.GiftDescText}</p> : null}
              </div>
              <div className="rajafolies-modal__gallery">
                <div className={`rajafolies-modal__gallery-stage${images.length > 1 ? " has-multiple" : ""}`}>
                  {images.length > 1 ? (
                    <button
                      className="rajafolies-modal__gallery-nav"
                      type="button"
                      aria-label="Image précédente"
                      onClick={() => setActiveImage((index) => (index - 1 + images.length) % images.length)}
                    >
                      <ChevronLeft size={20} aria-hidden="true" />
                    </button>
                  ) : null}
                  <div className="rajafolies-modal__image-frame">
                    {currentImage ? <img className="rajafolies-modal__main-image" src={currentImage} alt={gift.GiftDescTitle || gift.GiftName} /> : <p className="rajafolies-modal__empty">Aucune image de détail</p>}
                  </div>
                  {images.length > 1 ? (
                    <button
                      className="rajafolies-modal__gallery-nav"
                      type="button"
                      aria-label="Image suivante"
                      onClick={() => setActiveImage((index) => (index + 1) % images.length)}
                    >
                      <ChevronRight size={20} aria-hidden="true" />
                    </button>
                  ) : null}
                </div>
                {images.length > 1 ? (
                  <div className="rajafolies-modal__thumbnails" aria-label="Images du cadeau">
                    {images.map((imageUrl, index) => (
                      <button
                        className={`rajafolies-modal__thumbnail${index === activeImage ? " active" : ""}`}
                        type="button"
                        key={`${imageUrl}-${index}`}
                        aria-label={`Afficher l’image ${index + 1}`}
                        aria-pressed={index === activeImage}
                        onClick={() => setActiveImage(index)}
                      >
                        <img src={imageUrl} alt="" />
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
              <footer className="rajafolies-modal__footer rajafolies-modal--background">
                <strong>{renderSafeMarkup(threshold)}</strong>
                {copyLabel ? <span>{copyLabel}</span> : null}
                <div className="rajafolies-modal__promo rajafolies-modal--border">
                  <strong>{gift.GiftPromoCode}</strong>
                  <button
                    className="rajafolies-modal__copy"
                    type="button"
                    aria-label={copiedGiftId === String(gift.id) ? copiedLabel : "Copier le code promo"}
                    title={copiedGiftId === String(gift.id) ? copiedLabel : "Copier le code promo"}
                    onClick={() => void copyPromoCode(gift)}
                  >
                    {copiedGiftId === String(gift.id) ? <Check size={18} aria-hidden="true" /> : <Copy size={18} aria-hidden="true" />}
                  </button>
                </div>
              </footer>
              {conditions ? <div className="rajafolies-modal__conditions">{renderSafeMarkup(conditions)}</div> : null}
            </section>
          </dialog>
        );
      })() : null}
    </section>
  );
}