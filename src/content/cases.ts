import type { Lang } from "../i18n";

/* Cases that teams really solved at past rounds, for the "draw a case" block on the home page. The English
   wording is the `case` of the round in lumora.ts; Russian and Uzbek are translations of it.
   `region` is a key of home.region.*, `round` the id of the round. */
export const CASES: { round: string; region: string; text: Record<Lang, string> }[] = [
  {
    round: "r-bukhara-2026-09",
    region: "bukhara",
    text: {
      en: "Teachers lose hours every week to grading and paperwork.",
      ru: "Учителя каждую неделю теряют часы на проверку работ и бумаги.",
      uz: "O'qituvchilar har hafta ish tekshirish va qog'ozbozlikka soatlab vaqt yo'qotadi.",
    },
  },
  {
    round: "r-sirdaryo-2026-10",
    region: "syrdarya",
    text: {
      en: "The gap between advertised image and real quality in service places. How to build trust?",
      ru: "В заведениях реклама обещает одно, а на деле качество другое. Как вернуть доверие?",
      uz: "Xizmat ko'rsatish joylarida reklama va haqiqiy sifat farq qiladi. Ishonchni qanday qozonish mumkin?",
    },
  },
  {
    round: "r-andijan-2026-10",
    region: "andijan",
    text: {
      en: "Students are losing interest in paper tests. How to digitalize learning?",
      ru: "Ученикам неинтересны бумажные тесты. Как перевести учёбу в цифру?",
      uz: "O'quvchilar qog'oz testlarga qiziqmay qo'ydi. Ta'limni qanday raqamlashtirish mumkin?",
    },
  },
  {
    round: "r-samarkand-2026-08",
    region: "samarkand",
    text: {
      en: "Help startup founders and investors find each other.",
      ru: "Помогите основателям стартапов и инвесторам найти друг друга.",
      uz: "Startap asoschilari va investorlarga bir-birini topishga yordam bering.",
    },
  },
  {
    round: "r-fergana-2026-08",
    region: "fergana",
    text: {
      en: "Investment information is scattered across spreadsheets, emails and notes.",
      ru: "Данные об инвестициях разбросаны по таблицам, письмам и заметкам.",
      uz: "Investitsiya ma'lumotlari jadvallar, xatlar va qaydlar bo'ylab sochilib yotibdi.",
    },
  },
  {
    round: "r-tashkent-2026-08",
    region: "tashkent",
    text: {
      en: "Where does the Codigo programming platform grow next?",
      ru: "Куда дальше расти платформе для программистов Codigo?",
      uz: "Codigo dasturlash platformasi keyin qayerga o'sishi kerak?",
    },
  },
];
