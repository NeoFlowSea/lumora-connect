/* Views of Uzbekistan behind the site pages, from Wikimedia Commons. Licences ask to name the author, so
   `credit` is shown in the footer: do not remove it. The *-d.webp files (depth) and *-b.webp (what the near things hide) are made for photo3d.ts by tools/uz_depth.py:
   white is near, black is the sky. */
const at = (n: string) => `${import.meta.env.BASE_URL}photos/uz/${n}.webp`;

export type UzView = "registan" | "khiva" | "chimgan" | "zinda" | "night";

export const UZ: Record<UzView, { photo: string; depth: string; back: string; focus: [number, number]; walk?: number; night?: number; credit: string; licence: string; page: string }> = {
  registan: { photo: at("registan"), depth: at("registan-d"), back: at("registan-b"), focus: [0.52, 0.72], night: 1, credit: "Arina Pan", licence: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Регистан_вечером.jpg" },
  khiva: { photo: at("khiva"), depth: at("khiva-d"), back: at("khiva-b"), focus: [0.62, 0.72], credit: "Miss Kamola", licence: "CC0", page: "https://commons.wikimedia.org/wiki/File:Ichankala._Old_city_of_Khiva_(4).jpg" },
  chimgan: { photo: at("chimgan"), depth: at("chimgan-d"), back: at("chimgan-b"), focus: [0.45, 0.58], credit: "Галиев Ярослав", licence: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Вид_на_Большой_Чимган_08.05.22.jpg" },
  zinda: { photo: at("zinda"), depth: at("zinda-d"), back: at("zinda-b"), focus: [0.58, 0.6], walk: 0.85, credit: "Panpanchik", licence: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Mausoleum_portals_and_turquoise_dome_view_at_Shah-i_Zinda_Samarkand.jpg" },
  night: { photo: at("night"), depth: at("night-d"), back: at("night-b"), focus: [0.5, 0.66], night: 1, credit: "Kraftabbas", licence: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Самарканд._Площадь-Регистан.jpg" },
};

/** the painted ceiling of a mausoleum in Shah-i-Zinda, behind the case card */
export const CEILING = { photo: at("ceiling"), credit: "Aleksandr Zykov", licence: "CC BY-SA 2.0", page: "https://commons.wikimedia.org/wiki/File:Shah-i-Zinda,_Samarkand_(8592812532).jpg" };
