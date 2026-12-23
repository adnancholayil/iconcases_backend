const DEFAULT_POPUP_SLIDES = [
  {
    id: 'popup-cases',
    eyebrow: 'FLAGSHIP CASES',
    title: 'Atelier Series — Everyday Carry',
    subtitle:
      'Hand-finished Italian leather and N52 MagSafe protection engineered for flagship devices.',
    image: '/uploads/brand-showcase.webp',
    ctaLabel: 'Explore Cases',
    ctaHref: '/shop',
    isActive: true,
    order: 1,
  },
  {
    id: 'popup-accessories',
    eyebrow: 'SMART ACCESSORIES',
    title: 'Watches, Rings & Studio Audio',
    subtitle:
      'Icon Chrono S1, titanium smart rings, ANC earbuds, and slim MagSafe power built for daily carry.',
    image: '/uploads/ad-accessories.webp',
    ctaLabel: 'Shop Accessories',
    ctaHref: '/accessories',
    isActive: true,
    order: 2,
  },
  {
    id: 'popup-armor',
    eyebrow: 'SIGNATURE SERIES',
    title: '600D Aramid & Everyday Armor',
    subtitle:
      '0.95 mm aerospace weave paired with precision camera protection and clean magnetic lock.',
    image: '/uploads/hero-aramid-macro.webp',
    ctaLabel: 'View Armor Series',
    ctaHref: '/collections/armor',
    isActive: true,
    order: 3,
  },
];

function getNormalizedPopupSlides(existingPopup = {}) {
  const saved = Array.isArray(existingPopup?.slides) ? existingPopup.slides : [];
  if (saved.length > 0) {
    return saved
      .map((s, idx) => ({
        id: s.id || `popup-slide-${idx + 1}`,
        eyebrow: s.eyebrow || '',
        title: s.title || 'Featured Collection',
        subtitle: s.subtitle || '',
        image: s.image || '/uploads/f8f97e0a.webp',
        ctaLabel: s.ctaLabel || 'Explore',
        ctaHref: s.ctaHref || '/shop',
        isActive: s.isActive !== false,
        order: typeof s.order === 'number' ? s.order : idx + 1,
      }))
      .sort((a, b) => a.order - b.order);
  }
  return DEFAULT_POPUP_SLIDES.map((s) => ({ ...s }));
}

module.exports = { DEFAULT_POPUP_SLIDES, getNormalizedPopupSlides };
