/**
 * Mapowanie modeli pojazdów na spójne zdjęcia studyjne w katalogu /public/images/cars/.
 * Jeśli pojazd ma wgrane własne zdjęcie (zdjecie_url), zawsze ma ono pierwszeństwo.
 */
export function pobierzZdjecieSamochodu(
  marka: string,
  model: string,
  wlasneZdjecieUrl?: string | null,
): string {
  if (wlasneZdjecieUrl && wlasneZdjecieUrl.trim().length > 0) {
    return wlasneZdjecieUrl.trim();
  }

  const tekst = `${marka} ${model}`.toLowerCase();

  if (tekst.includes("octavia") || tekst.includes("skoda") || tekst.includes("škoda")) {
    return "/images/cars/skoda-octavia.jpg";
  }
  if (tekst.includes("corolla")) {
    return "/images/cars/toyota-corolla.jpg";
  }
  if (tekst.includes("golf") || tekst.includes("volkswagen") || tekst.includes("vw")) {
    return "/images/cars/vw-golf.jpg";
  }
  if (tekst.includes("tucson") || tekst.includes("hyundai") || tekst.includes("suv")) {
    return "/images/cars/hyundai-tucson.jpg";
  }
  if (tekst.includes("ceed") || tekst.includes("kia")) {
    return "/images/cars/kia-ceed.jpg";
  }
  if (tekst.includes("yaris") || tekst.includes("cross")) {
    return "/images/cars/toyota-yaris-cross.jpg";
  }
  if (tekst.includes("bmw") || tekst.includes("seria 3") || tekst.includes("touring")) {
    return "/images/cars/bmw-seria3.jpg";
  }
  if (tekst.includes("clio") || tekst.includes("renault")) {
    return "/images/cars/renault-clio.jpg";
  }

  return "/images/cars/skoda-octavia.jpg";
}

export const HERO_IMAGE_URL = "/images/hero-rzeszow.jpg";
