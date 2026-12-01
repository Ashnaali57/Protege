const IMG_HERO = require('../../assets/images/ppt_hero.jpg');
const IMG_GREENVIEW = require('../../assets/images/pg_greenview.jpg');
const IMG_ARAVALLI = require('../../assets/images/pg_aravalli.jpg');
const IMG_KATRA = require('../../assets/images/pg_katra.jpg');

export const sectionImages = {
  hero: IMG_HERO,
  greenview: IMG_GREENVIEW,
  aravalli: IMG_ARAVALLI,
  katra: IMG_KATRA,
};

export function getPgCoverImage(pg: { name?: string; area?: string; photoUrl?: string | null }) {
  if (pg.photoUrl && /^https?:\/\//i.test(pg.photoUrl)) {
    return { uri: pg.photoUrl };
  }
  const lower = (pg.name || '').toLowerCase();
  if (lower.includes('green view')) return IMG_GREENVIEW;
  if (lower.includes('aravalli')) return IMG_ARAVALLI;
  if (lower.includes('katra')) return IMG_KATRA;
  if (lower.includes('north campus')) return IMG_GREENVIEW;

  const areaLower = (pg.area || '').toLowerCase();
  if (areaLower.includes('satya')) return IMG_ARAVALLI;
  if (areaLower.includes('lajpat')) return IMG_GREENVIEW;
  return IMG_KATRA;
}

export function getPgGalleryImages(pg: { name?: string; area?: string; photoUrl?: string | null }) {
  const primary = getPgCoverImage(pg);
  return [
    { key: 'exterior', label: 'Building & Safety', source: primary },
    { key: 'room', label: 'Room & Ventilation', source: IMG_ARAVALLI },
    { key: 'neighborhood', label: 'Delhi Hub', source: IMG_HERO },
  ];
}
