// Lumora bot (@Lumora_connect_bot). Deployed as the Supabase Edge Function "tg-bot" with JWT
// verification off, because Telegram calls it directly; Telegram's calls carry a secret header.
//
// Secrets (Edge Functions > Secrets): TELEGRAM_BOT_TOKEN. SUPABASE_URL and
// SUPABASE_SERVICE_ROLE_KEY are provided by Supabase.
//
// From Telegram (webhook):
//   /start l_<id>     sign in on the site: the bot asks to confirm, the site then gets a session
//   /start r_<code>   a friend invited by someone (counts once when subscribed to the channel)
//   /status           the person's teams and where each stands (registered, confirm, pass, arrived)
//   /pass             the QR pass (confirmed team + subscribed to the channel)
//   /invite           a personal link to invite friends to the channel (optional, gives no pass)
//   menu button       opens the site as a Telegram Mini App (APP_URL), signed in with Telegram
//   /start <code>     connect this Telegram to a site account (code from channel_code())
//   /start t_<code>   confirm a place in a team before the event (code = teams.confirm_code)
//   buttons           t:<code> check again, m:<code> a small team agrees to be merged
// From the site, not signed in:
//   { action: "login_start" }               a sign-in request: { id, secret, link }
//   { action: "login_poll", id, secret }    "waiting" | "expired" | { status: "ok", token_hash }
//   { action: "webapp_login", initData }   inside the Mini App: { status: "ok", token_hash } after checking
//                                          Telegram's signature of initData
//   { action: "judge_login", token }        a judge link #/judge/<token>: { status: "ok", token_hash } for the
//                                          link's judge account (made the first time), or "bad" (migration 0035)
//   GET                                      health: bot, webhook and channel state (no secrets)
// From the site, signed in:
//   { action: "recheck" }                   check the channel again for the connected Telegram
//   { action: "setup" }          (super/moderator)  point the bot's webhook here, report the channel
//   { action: "request_confirm", hid }  (super/moderator)  ask every team of an event to confirm
// The database side is supabase/migrations/0004 and 0005.

import { createClient } from "npm:@supabase/supabase-js@2";
import QRCode from "npm:qrcode@1.5.4";

const TOKEN = Deno.env.get("TELEGRAM_BOT_TOKEN") ?? "";
const PROJECT_URL = "https://ijynoxlgcpsckrepbyhw.supabase.co";
const BOT = "Lumora_connect_bot";
// the channel people subscribe to (main channel since 11 Dec 2026; testing used @Lumora_test1)
const CHANNEL = "@thelumoraa";
const CHANNEL_URL = `https://t.me/${CHANNEL.slice(1)}`;
/** friends to invite before the QR pass. 0 since 9 Dec 2026: the channel alone is enough (owner) */
const FRIENDS_NEEDED = 0;
/** QR passes go only to members of confirmed teams; invites give no pass (owner, 3 Dec 2026) */
const REFERRAL_PASS = false;
const SITE = "https://lumorahackathon.uz/";
/** the site as a Telegram Mini App: ?tg=1 tells it to sign in with Telegram; go = the page to open */
const appUrl = (go = "/app/competitions") => `${SITE}?tg=1&go=${encodeURIComponent(go)}`;

const db = createClient(Deno.env.get("SUPABASE_URL") ?? PROJECT_URL, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "", {
  auth: { persistSession: false, autoRefreshToken: false },
});

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "content-type": "application/json" } });

/** the webhook secret is derived from the bot token, so there is only one secret to keep */
async function webhookSecret(): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`lumora-webhook:${TOKEN}`));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 48);
}

// deno-lint-ignore no-explicit-any
async function tg(method: string, body: Record<string, unknown>): Promise<{ ok: boolean; result?: any; description?: string }> {
  const r = await fetch(`https://api.telegram.org/bot${TOKEN}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  return await r.json();
}

/** true / false, or null when Telegram would not say (the bot is not an admin of the channel) */
async function inChannel(tgId: number): Promise<boolean | null> {
  const r = await tg("getChatMember", { chat_id: CHANNEL, user_id: tgId });
  if (!r.ok) return null;
  const s = r.result.status;
  return s === "creator" || s === "administrator" || s === "member" || (s === "restricted" && r.result.is_member === true);
}

/* ---------- texts ---------- */

type Lang = "ru" | "uz" | "en";
const pickLang = (code?: string): Lang => (code?.startsWith("uz") ? "uz" : code?.startsWith("en") ? "en" : "ru");
type Vars = Record<string, string | number>;
/** {name} -> value; {ch} is always the channel, {need} the number of friends for a pass */
const fill = (s: string, v: Vars = {}) => s.replace(/\{(\w+)\}/g, (_, k) => String(k === "ch" ? CHANNEL : k === "need" ? FRIENDS_NEEDED : (v[k] ?? "")));

const TEXT: Record<string, Record<Lang, string>> = {
  hello: {
    ru: "👋 Привет{name}!\n\n🚀 Lumora — однодневные IT-кейс-чемпионаты для школьников и студентов по всему Узбекистану. Команда получает реальный кейс от компании, за день делает прототип и защищает его перед жюри. Участие бесплатное.\n\nЧто умеет этот бот:\n📝 «Регистрация» — записать команду на чемпионат прямо в Telegram\n👥 «Мои команды» — в какой вы команде и что дальше\n✅ за 2–3 дня до чемпионата попросит подтвердить участие (нужна подписка на {ch})\n🎟 «Мой пропуск» — QR-пропуск на вход\n🌐 «Открыть сайт» — всё о Lumora",
    uz: "👋 Salom{name}!\n\n🚀 Lumora — butun O'zbekiston bo'ylab maktab o'quvchilari va talabalar uchun bir kunlik IT case-musobaqalar. Jamoa kompaniyadan haqiqiy keys oladi, bir kunda prototip yaratadi va uni hakamlar oldida himoya qiladi. Ishtirok bepul.\n\nBu bot nima qila oladi:\n📝 «Ro'yxatdan o'tish» — jamoani musobaqaga to'g'ridan-to'g'ri Telegramda yozish\n👥 «Jamoalarim» — qaysi jamoadasiz va keyin nima bo'ladi\n✅ musobaqadan 2–3 kun oldin qatnashishni tasdiqlashni so'raydi ({ch} ga obuna kerak)\n🎟 «Ruxsatnomam» — kirish uchun QR-ruxsatnoma\n🌐 «Saytni ochish» — Lumora haqida hammasi",
    en: "👋 Hi{name}!\n\n🚀 Lumora runs one-day IT case competitions for school and university students across Uzbekistan. A team gets a real case from a company, builds a prototype in a day and defends it in front of the jury. Taking part is free.\n\nWhat this bot does:\n📝 \"Register\" — sign your team up for a competition right in Telegram\n👥 \"My teams\" — which team you're in and what comes next\n✅ 2–3 days before the competition it asks you to confirm (you need to follow {ch})\n🎟 \"My pass\" — your QR pass for the entrance\n🌐 \"Open the site\" — everything about Lumora",
  },
  // the bot's profile: "What can this bot do?" in an empty chat, and the short line on its profile and in shares
  about: {
    ru: "🚀 Бот Lumora — IT-кейс-чемпионатов для школьников и студентов по всему Узбекистану.\n\n📝 Регистрация команды на чемпионат прямо в Telegram\n👥 Статус вашей команды\n✅ Подтверждение участия\n🎟 QR-пропуск на вход\n\nУчастие бесплатное. Нажмите «Старт».",
    uz: "🚀 Lumora boti — butun O'zbekiston bo'ylab o'quvchilar va talabalar uchun IT case-musobaqalar.\n\n📝 Jamoani musobaqaga Telegramda ro'yxatdan o'tkazish\n👥 Jamoangiz holati\n✅ Qatnashishni tasdiqlash\n🎟 Kirish uchun QR-ruxsatnoma\n\nIshtirok bepul. «Boshlash» tugmasini bosing.",
    en: "🚀 The Lumora bot: IT case competitions for school and university students across Uzbekistan.\n\n📝 Register your team for a competition right in Telegram\n👥 Your team's status\n✅ Confirm your place\n🎟 QR pass for the entrance\n\nTaking part is free. Tap \"Start\".",
  },
  aboutShort: {
    ru: "🚀 Lumora: IT-кейс-чемпионаты по Узбекистану. 📝 Регистрация команды, 👥 статус, 🎟 QR-пропуск.",
    uz: "🚀 Lumora: O'zbekiston bo'ylab IT case-musobaqalar. 📝 Jamoani yozish, 👥 holat, 🎟 QR-ruxsatnoma.",
    en: "🚀 Lumora: IT case competitions across Uzbekistan. 📝 Register a team, 👥 its status, 🎟 QR pass.",
  },
  loginAsk: {
    ru: "Вход на сайт Lumora.\n\nПодтвердите, только если вы сами сейчас нажали «Войти через Telegram» на сайте Lumora. Если нет, просто ничего не нажимайте.",
    uz: "Lumora saytiga kirish.\n\nFaqat hozir o'zingiz Lumora saytida «Telegram orqali kirish» tugmasini bosgan bo'lsangiz, tasdiqlang. Aks holda hech narsani bosmang.",
    en: "Signing in to the Lumora site.\n\nConfirm only if you just tapped \"Continue with Telegram\" on the Lumora site yourself. If not, don't tap anything.",
  },
  loginBtn: { ru: "Подтвердить вход", uz: "Kirishni tasdiqlash", en: "Confirm sign-in" },
  loginDone: {
    ru: "Готово, вы вошли. Вернитесь на сайт: страница откроется сама.",
    uz: "Tayyor, siz kirdingiz. Saytga qayting: sahifa o'zi ochiladi.",
    en: "Done, you're signed in. Go back to the site: the page opens by itself.",
  },
  loginUsed: {
    ru: "Этот вход уже подтверждён. Если нужно войти ещё раз, нажмите кнопку на сайте снова.",
    uz: "Bu kirish allaqachon tasdiqlangan. Yana kirish kerak bo'lsa, saytdagi tugmani qayta bosing.",
    en: "This sign-in is already confirmed. To sign in again, tap the button on the site again.",
  },
  inviteText: {
    ru: "Ваша личная ссылка:\n{link}\n\nОтправьте её друзьям, которым интересны IT-кейсы. Друг открывает ссылку и подписывается на {ch}.\n\nДрузей в канале по вашей ссылке: {n}.",
    uz: "Shaxsiy havolangiz:\n{link}\n\nUni IT keyslarga qiziqadigan do'stlaringizga yuboring. Do'stingiz havolani ochadi va {ch} ga obuna bo'ladi.\n\nHavolangiz orqali kanaldagi do'stlar: {n}.",
    en: "Your personal link:\n{link}\n\nSend it to friends who like IT cases. A friend opens it and subscribes to {ch}.\n\nFriends in the channel with your link: {n}.",
  },
  shareText: {
    ru: "Lumora: IT-кейс-чемпионаты в Узбекистане. Подписывайся на канал, там анонсы чемпионатов",
    uz: "Lumora: O'zbekistondagi IT case-musobaqalar. Kanalga obuna bo'l, musobaqa e'lonlari o'sha yerda",
    en: "Lumora: IT case competitions in Uzbekistan. Subscribe to the channel for competition news",
  },
  shareBtn: { ru: "Отправить друзьям", uz: "Do'stlarga yuborish", en: "Send to friends" },
  inviteBtn: { ru: "Пригласить друзей", uz: "Do'stlarni taklif qilish", en: "Invite friends" },
  passBtn: { ru: "Мой пропуск", uz: "Ruxsatnomam", en: "My pass" },
  appBtn: { ru: "Регистрация", uz: "Ro'yxatdan o'tish", en: "Register" },
  statusBtn: { ru: "Мои команды", uz: "Jamoalarim", en: "My teams" },
  stNone: {
    ru: "Вас пока нет ни в одной команде. Зарегистрируйте команду кнопкой «Регистрация». Если вас записал тимлид, проверьте, что он указал ваш юзернейм{u}.",
    uz: "Siz hozircha hech qaysi jamoada yo'qsiz. Jamoani «Ro'yxatdan o'tish» tugmasi orqali yozing. Agar sizni sardor yozgan bo'lsa, u username'ingizni{u} ko'rsatganini tekshiring.",
    en: "You're not in any team yet. Register a team with the \"Register\" button. If your team lead signed you up, check they entered your username{u}.",
  },
  stTitle: { ru: "Ваши команды:", uz: "Jamoalaringiz:", en: "Your teams:" },
  stLine: {
    ru: "• «{team}», {title} ({city}, {when}). {role}\n  Статус: {status}",
    uz: "• «{team}», {title} ({city}, {when}). {role}\n  Holat: {status}",
    en: "• \"{team}\", {title} ({city}, {when}). {role}\n  Status: {status}",
  },
  stLead: { ru: "Вы тимлид.", uz: "Siz sardorsiz.", en: "You're the team lead." },
  stMember: { ru: "Вас записал(а) {lead}.", uz: "Sizni {lead} yozgan.", en: "Signed up by {lead}." },
  stRegistered: {
    ru: "📝 зарегистрирована. За 2–3 дня до чемпионата бот попросит подтвердить участие.",
    uz: "📝 ro'yxatdan o'tgan. Musobaqadan 2–3 kun oldin bot qatnashishni tasdiqlashni so'raydi.",
    en: "📝 registered. 2–3 days before the competition the bot will ask you to confirm.",
  },
  stAsk: { ru: "⏳ ждём вашего подтверждения, нажмите кнопку ниже.", uz: "⏳ tasdig'ingizni kutyapmiz, quyidagi tugmani bosing.", en: "⏳ waiting for you to confirm, tap the button below." },
  stConfirmed: { ru: "✅ вы подтвердили участие.", uz: "✅ qatnashishni tasdiqladingiz.", en: "✅ you confirmed your place." },
  stPass: { ru: "✅ участие подтверждено, 🎟 QR-пропуск выдан (/pass).", uz: "✅ qatnashish tasdiqlangan, 🎟 QR-ruxsatnoma berilgan (/pass).", en: "✅ place confirmed, 🎟 QR pass issued (/pass)." },
  stArrived: { ru: "📍 вы на месте, удачи!", uz: "📍 siz joydasiz, omad!", en: "📍 you're checked in, good luck!" },
  stConfirmBtn: { ru: "Подтвердить: «{team}»", uz: "Tasdiqlash: «{team}»", en: "Confirm: \"{team}\"" },
  siteBtn: { ru: "Открыть сайт", uz: "Saytni ochish", en: "Open the site" },
  friendHello: {
    ru: "{who} приглашает вас в Lumora: однодневные IT-кейс-чемпионаты по всему Узбекистану.\n\nПодпишитесь на канал {ch}: там анонсы чемпионатов, кейсы и результаты. Потом нажмите «Я подписался».",
    uz: "{who} sizni Lumora'ga taklif qilmoqda: butun O'zbekiston bo'ylab bir kunlik IT case-musobaqalar.\n\n{ch} kanaliga obuna bo'ling: musobaqa e'lonlari, keyslar va natijalar o'sha yerda. Keyin «Obuna bo'ldim» tugmasini bosing.",
    en: "{who} invites you to Lumora: one-day IT case competitions across Uzbekistan.\n\nSubscribe to {ch} for competition news, cases and results. Then tap \"I subscribed\".",
  },
  friendThanks: {
    ru: "Спасибо, вы в канале Lumora: там анонсы чемпионатов и регистрация. Позвать друзей: /invite",
    uz: "Rahmat, siz Lumora kanalidasiz: musobaqa e'lonlari va ro'yxatdan o'tish o'sha yerda. Do'stlarni chaqirish: /invite",
    en: "Thanks, you're in the Lumora channel: competition news and registration are there. Invite friends: /invite",
  },
  ownLink: {
    ru: "Это ваша собственная ссылка. Отправьте её друзьям: /invite",
    uz: "Bu o'zingizning havolangiz. Uni do'stlaringizga yuboring: /invite",
    en: "This is your own link. Send it to your friends: /invite",
  },
  friendPlus: {
    ru: "+1: {friend} теперь в канале Lumora по вашей ссылке. Друзей в канале: {n}.",
    uz: "+1: {friend} havolangiz orqali Lumora kanalida. Kanaldagi do'stlar: {n}.",
    en: "+1: {friend} joined the Lumora channel with your link. Friends in the channel: {n}.",
  },
  passCaption: {
    ru: "Ваш QR-пропуск на {event}.\nКод: {code}\n\nПокажите его на входе в день чемпионата. Не пересылайте его другим: пропуск именной.",
    uz: "{event} uchun QR-ruxsatnomangiz.\nKod: {code}\n\nUni musobaqa kuni kirishda ko'rsating. Boshqalarga yubormang: ruxsatnoma shaxsiy.",
    en: "Your QR pass to {event}.\nCode: {code}\n\nShow it at the entrance on the day of the competition. Don't forward it: the pass is personal.",
  },
  passEarned: {
    ru: "{need} друга в канале, спасибо! Вот ваш пропуск.",
    uz: "Kanalda {need} do'st, rahmat! Mana ruxsatnomangiz.",
    en: "{need} friends in the channel, thank you! Here is your pass.",
  },
  confirmNotOpen: {
    ru: "Подтверждение участия в {title} откроется за 2–3 дня до чемпионата: организаторы пришлют тимлиду ссылку. Сейчас ничего делать не нужно.",
    uz: "{title} da qatnashishni tasdiqlash musobaqadan 2–3 kun oldin ochiladi: tashkilotchilar sardorga havola yuborishadi. Hozir hech narsa qilish shart emas.",
    en: "Confirmation for {title} opens 2–3 days before the competition: the organizers will send your team lead a link. Nothing to do for now.",
  },
  needFriends: {
    ru: "Последний шаг до QR-пропуска: позовите {need} друзей в канал {ch} по своей личной ссылке. Друг открывает ссылку и подписывается (если уже подписан, тоже засчитается). Сейчас: {n} из {need}.\n\n{link}",
    uz: "QR-ruxsatnomagacha oxirgi qadam: shaxsiy havolangiz orqali {need} do'stingizni {ch} kanaliga chaqiring. Do'stingiz havolani ochib obuna bo'ladi (oldin obuna bo'lgan bo'lsa ham hisoblanadi). Hozir: {n} / {need}.\n\n{link}",
    en: "Last step to your QR pass: invite {need} friends to {ch} with your personal link. A friend opens it and subscribes (it counts if they're already subscribed). Now: {n} of {need}.\n\n{link}",
  },
  passReady: {
    ru: "Готово: участие подтверждено, вы в канале. Вот ваш QR-пропуск.",
    uz: "Tayyor: qatnashish tasdiqlandi, siz kanaldasiz. Mana QR-ruxsatnomangiz.",
    en: "Done: your place is confirmed and you're in the channel. Here is your QR pass.",
  },
  passNotYet: {
    ru: "Пропуска пока нет. QR-пропуск выдаётся так: за 2–3 дня до чемпионата бот попросит вашу команду подтвердить участие. Подтвердите, будучи подписанным на канал {ch}, и пропуск придёт сразу. Где вы сейчас: /status",
    uz: "Hozircha ruxsatnoma yo'q. QR-ruxsatnoma shunday beriladi: musobaqadan 2–3 kun oldin bot jamoangizdan qatnashishni tasdiqlashni so'raydi. {ch} kanaliga obuna bo'lib tasdiqlang, ruxsatnoma darhol keladi. Hozir qayerdasiz: /status",
    en: "No pass yet. Here is how it works: 2–3 days before the competition the bot asks your team to confirm. Confirm while subscribed to {ch} and the pass arrives right away. Where you are now: /status",
  },
  nextEvent: { ru: "ближайший чемпионат Lumora", uz: "eng yaqin Lumora musobaqasi", en: "the next Lumora competition" },
  // messages from the database queue (bot_outbox)
  addedToTeam: {
    ru: "Вас добавили в команду «{team}» на {title} (тимлид: {lead}). Команда видна в вашем аккаунте Lumora. Если это ошибка, на странице события есть кнопка «Выйти из команды».",
    uz: "Sizni {title} uchun «{team}» jamoasiga qo'shishdi (sardor: {lead}). Jamoa Lumora akkauntingizda ko'rinadi. Agar bu xato bo'lsa, tadbir sahifasida «Jamoadan chiqish» tugmasi bor.",
    en: "You were added to team \"{team}\" for {title} (lead: {lead}). The team is in your Lumora account. If this is a mistake, the event page has a \"Leave the team\" button.",
  },
  memberLeft: {
    ru: "{who} больше не в команде «{team}». Если нужен кто-то ещё, обновите состав на странице события.",
    uz: "{who} endi «{team}» jamoasida emas. Kimdir kerak bo'lsa, tadbir sahifasida tarkibni yangilang.",
    en: "{who} is no longer in team \"{team}\". If you need someone else, update the members on the event page.",
  },
  placed: {
    ru: "Итоги {title}: команда «{team}» — {award}. Поздравляем!",
    uz: "{title} natijalari: «{team}» jamoasi — {award}. Tabriklaymiz!",
    en: "{title} results: team \"{team}\" — {award}. Congratulations!",
  },
  resultsOut: {
    ru: "Итоги {title} опубликованы. Спасибо, что участвовали!",
    uz: "{title} natijalari e'lon qilindi. Qatnashganingiz uchun rahmat!",
    en: "{title} results are out. Thank you for taking part!",
  },
  notSelected: {
    ru: "Спасибо за заявку на {title}. К сожалению, команда «{team}» не прошла отбор на этот раунд: мест меньше, чем желающих. Следите за каналом {ch}, скоро будут новые чемпионаты, ждём вашу заявку.",
    uz: "{title} uchun arizangiz uchun rahmat. Afsuski, «{team}» jamoasi bu raund saralashidan o'tmadi: joylar xohlovchilardan kam. {ch} kanalini kuzatib boring, tez orada yangi musobaqalar bo'ladi, arizangizni kutamiz.",
    en: "Thank you for applying to {title}. Unfortunately, team \"{team}\" did not pass the selection for this round: there are fewer places than applicants. Follow {ch}: new competitions are coming soon and we'll be glad to see your application.",
  },
  eventBtn: { ru: "Открыть событие", uz: "Tadbirni ochish", en: "Open the event" },
  s1: {
    ru: "{title} позади. Три коротких вопроса, это займёт 10 секунд.\n\n1. Как вам чемпионат в целом?",
    uz: "{title} ortda qoldi. Uchta qisqa savol, 10 soniya oladi.\n\n1. Musobaqa umuman sizga qanday yoqdi?",
    en: "{title} is over. Three short questions, 10 seconds.\n\n1. How was the competition overall?",
  },
  s2: {
    ru: "2. Как организация: место, еда, расписание?",
    uz: "2. Tashkilot qanday: joy, ovqat, jadval?",
    en: "2. How was the organization: venue, food, schedule?",
  },
  s3: {
    ru: "3. Придёте на следующий чемпионат Lumora?",
    uz: "3. Keyingi Lumora musobaqasiga kelasizmi?",
    en: "3. Will you come to the next Lumora competition?",
  },
  sYes: { ru: "Да", uz: "Ha", en: "Yes" },
  sMaybe: { ru: "Возможно", uz: "Balki", en: "Maybe" },
  sNo: { ru: "Нет", uz: "Yo'q", en: "No" },
  sThanks: {
    ru: "Спасибо! Ваши ответы помогут сделать следующий чемпионат лучше.",
    uz: "Rahmat! Javoblaringiz keyingi musobaqani yaxshiroq qilishga yordam beradi.",
    en: "Thank you! Your answers help make the next competition better.",
  },
  expired: {
    ru: "Эта ссылка устарела. Вернитесь на сайт и нажмите кнопку ещё раз.",
    uz: "Bu havola eskirgan. Saytga qayting va tugmani yana bosing.",
    en: "This link has expired. Go back to the site and tap the button again.",
  },
  linked: {
    ru: "Готово, Telegram подключён к аккаунту Lumora. Вернитесь на сайт.",
    uz: "Tayyor, Telegram Lumora akkauntiga ulandi. Saytga qayting.",
    en: "Done, Telegram is connected to your Lumora account. Go back to the site.",
  },
  linkedTeams: {
    ru: "Мы нашли вас в заявке: {teams}. Команда уже видна в вашем аккаунте.",
    uz: "Sizni arizada topdik: {teams}. Jamoa akkauntingizda ko'rinadi.",
    en: "We found you in a registration: {teams}. The team is already in your account.",
  },
  noUsername: {
    ru: "У вашего Telegram нет юзернейма, поэтому по заявкам команд вас не найти. Его можно задать в настройках Telegram.",
    uz: "Telegramingizda username yo'q, shuning uchun jamoa arizalarida sizni topib bo'lmaydi. Uni Telegram sozlamalarida qo'yish mumkin.",
    en: "Your Telegram has no username, so team registrations can't find you. You can set one in Telegram settings.",
  },
  takenTg: {
    ru: "Этот Telegram уже подключён к другому аккаунту Lumora. Войдите в тот аккаунт или напишите организаторам.",
    uz: "Bu Telegram boshqa Lumora akkauntiga ulangan. O'sha akkauntga kiring yoki tashkilotchilarga yozing.",
    en: "This Telegram is already connected to another Lumora account. Sign in to that account or write to the organizers.",
  },
  notInTeam: {
    ru: "Не нашли @{u} в команде «{team}». Попросите тимлида добавить ваш юзернейм в заявку на сайте, потом откройте ссылку снова.",
    uz: "«{team}» jamoasida @{u} topilmadi. Jamoa sardoridan saytdagi arizaga username'ingizni qo'shishni so'rang, keyin havolani qayta oching.",
    en: "We couldn't find @{u} in team \"{team}\". Ask your team lead to add your username to the registration on the site, then open the link again.",
  },
  notInTeamNoUser: {
    ru: "У вашего Telegram нет юзернейма, поэтому мы не можем найти вас в команде «{team}». Задайте юзернейм в настройках Telegram и попросите тимлида добавить его в заявку.",
    uz: "Telegramingizda username yo'q, shuning uchun sizni «{team}» jamoasida topa olmaymiz. Telegram sozlamalarida username qo'ying va jamoa sardoridan uni arizaga qo'shishni so'rang.",
    en: "Your Telegram has no username, so we can't find you in team \"{team}\". Set one in Telegram settings and ask your team lead to add it to the registration.",
  },
  needChannel: {
    ru: "Чтобы подтвердить участие, подпишитесь на канал Lumora: там будут кейс, расписание и все новости в день чемпионата. Потом нажмите «Я подписался».",
    uz: "Qatnashishni tasdiqlash uchun Lumora kanaliga obuna bo'ling: keys, jadval va musobaqa kunidagi barcha yangiliklar o'sha yerda bo'ladi. Keyin «Obuna bo'ldim» tugmasini bosing.",
    en: "To confirm, subscribe to the Lumora channel: the case, the schedule and all news on the day will be there. Then tap \"I subscribed\".",
  },
  confirmedWaiting: {
    ru: "👥 В команде «{team}» подтвердились {n} из минимум {min}. Каждый получает свой QR-пропуск, когда подтвердит участие сам. Перешлите ссылку остальным: {link}",
    uz: "👥 «{team}» jamoasida {n} kishi tasdiqladi, kamida {min} kerak. Har kim o'zi tasdiqlaganda o'z QR-ruxsatnomasini oladi. Havolani qolganlarga yuboring: {link}",
    en: "👥 In team \"{team}\" {n} of at least {min} have confirmed. Everyone gets their own QR pass when they confirm. Send the link to the rest: {link}",
  },
  invite: {
    ru: "Приглашение на {title}\n\nКоманда: {team}\nКогда: {when}\nГде: {where}{agenda}\n\nВсе детали и изменения будут в канале {ch} и на сайте: {url}",
    uz: "{title} ga taklifnoma\n\nJamoa: {team}\nQachon: {when}\nQayerda: {where}{agenda}\n\nBarcha tafsilotlar va o'zgarishlar {ch} kanalida va saytda: {url}",
    en: "Invitation to {title}\n\nTeam: {team}\nWhen: {when}\nWhere: {where}{agenda}\n\nAll details and changes will be in {ch} and on the site: {url}",
  },
  agenda: { ru: "\n\nРасписание:\n", uz: "\n\nJadval:\n", en: "\n\nSchedule:\n" },
  account: {
    ru: "В аккаунте Lumora будут видны место команды и результаты. Создать его можно через Telegram: {url}",
    uz: "Lumora akkauntida jamoa o'rni va natijalar ko'rinadi. Uni Telegram orqali ochish mumkin: {url}",
    en: "Your Lumora account will show your team's place and results. You can create it with Telegram: {url}",
  },
  askLead: {
    ru: "Привет! До {title} осталось несколько дней ({when}). Подтвердите участие команды «{team}».\n\n1. Нажмите «Подтвердить участие».\n2. Перешлите эту ссылку участникам: {link}\nКаждый открывает её в своём Telegram и подписывается на {ch}.\n\nНужно минимум {min} человек. Если вас будет меньше, нажмите «Нас меньше {min}», и организаторы объединят вас с другой небольшой командой.",
    uz: "Salom! {title} ga bir necha kun qoldi ({when}). «{team}» jamoasining qatnashishini tasdiqlang.\n\n1. «Qatnashishni tasdiqlash» tugmasini bosing.\n2. Bu havolani a'zolarga yuboring: {link}\nHar kim uni o'z Telegramida ochadi va {ch} ga obuna bo'ladi.\n\nKamida {min} kishi kerak. Kamroq bo'lsangiz, «Bizdan {min} kishidan kam» tugmasini bosing, tashkilotchilar sizni boshqa kichik jamoa bilan birlashtiradi.",
    en: "Hi! {title} is in a few days ({when}). Please confirm team \"{team}\".\n\n1. Tap \"Confirm our place\".\n2. Send this link to your members: {link}\nEach of them opens it in their own Telegram and subscribes to {ch}.\n\nYou need at least {min} people. If you'll be fewer, tap \"We're fewer than {min}\" and the organizers will merge you with another small team.",
  },
  mergeAsk: {
    ru: "Вас будет меньше {min}? Организаторы могут объединить вас с другой небольшой командой, чтобы вы всё равно участвовали. Вы и ваши участники согласны?",
    uz: "Sizdan {min} kishidan kam bo'ladimi? Tashkilotchilar sizni boshqa kichik jamoa bilan birlashtirishi mumkin, shunda baribir qatnashasiz. Siz va a'zolaringiz rozimisiz?",
    en: "Will you be fewer than {min}? The organizers can merge you with another small team so you still take part. Do you and your members agree?",
  },
  mergeNo: {
    ru: "Хорошо, не объединяем. Чтобы участвовать, до дедлайна должны подтвердиться минимум {min} человек из команды.",
    uz: "Yaxshi, birlashtirmaymiz. Qatnashish uchun muddatgacha jamoadan kamida {min} kishi tasdiqlashi kerak.",
    en: "OK, we won't merge you. To take part, at least {min} people from your team need to confirm before the deadline.",
  },
  yesMerge: { ru: "Да, согласны", uz: "Ha, rozimiz", en: "Yes, we agree" },
  noMerge: { ru: "Нет, соберём команду сами", uz: "Yo'q, jamoani o'zimiz yig'amiz", en: "No, we'll gather the team ourselves" },
  mergeOk: {
    ru: "Записали: вы согласны, чтобы организаторы объединили вас с другой командой. Мы напишем, когда подберём.",
    uz: "Yozib oldik: tashkilotchilar sizni boshqa jamoa bilan birlashtirishiga rozisiz. Topganimizda yozamiz.",
    en: "Noted: you agree to be merged with another team. We'll write once we find one.",
  },
  onlyLead: {
    ru: "Это может сделать только тимлид команды.",
    uz: "Buni faqat jamoa sardori qila oladi.",
    en: "Only the team lead can do this.",
  },
  broken: {
    ru: "Не получилось проверить канал. Мы уже разбираемся, попробуйте чуть позже.",
    uz: "Kanalni tekshirib bo'lmadi. Muammoni hal qilyapmiz, birozdan keyin urinib ko'ring.",
    en: "We couldn't check the channel. We're on it, please try again a bit later.",
  },
  openChannel: { ru: "Открыть канал", uz: "Kanalni ochish", en: "Open the channel" },
  subscribed: { ru: "Я подписался", uz: "Obuna bo'ldim", en: "I subscribed" },
  // asking everyone to subscribe, with nothing attached to it (owner, 12 Dec 2026)
  chanAsk: {
    ru: "📢 Подпишитесь на канал Lumora {ch}: там анонсы чемпионатов, регистрация и все новости. После подписки нажмите «✅ Проверить подписку».",
    uz: "📢 Lumora kanaliga obuna bo'ling {ch}: musobaqa e'lonlari, ro'yxatdan o'tish va barcha yangiliklar o'sha yerda. Obuna bo'lgach «✅ Obunani tekshirish» tugmasini bosing.",
    en: "📢 Subscribe to the Lumora channel {ch}: competition announcements, registration and all the news are there. Then tap \"✅ Check my subscription\".",
  },
  chanCheck: { ru: "✅ Проверить подписку", uz: "✅ Obunani tekshirish", en: "✅ Check my subscription" },
  chanOk: { ru: "✅ Вы подписаны на {ch}. Спасибо!", uz: "✅ Siz {ch} kanaliga obunasiz. Rahmat!", en: "✅ You're subscribed to {ch}. Thank you!" },
  chanNo: {
    ru: "Пока не видим вашей подписки на {ch}. Откройте канал, нажмите «Подписаться» и проверьте ещё раз.",
    uz: "Hozircha {ch} kanaliga obunangizni ko'rmayapmiz. Kanalni oching, «Obuna bo'lish» tugmasini bosing va yana tekshiring.",
    en: "We don't see your subscription to {ch} yet. Open the channel, tap \"Join\" and check again.",
  },
  backToSite: { ru: "Вернуться на сайт", uz: "Saytga qaytish", en: "Back to the site" },
  confirmBtn: { ru: "Подтвердить участие", uz: "Qatnashishni tasdiqlash", en: "Confirm our place" },
  fewerBtn: { ru: "Нас меньше {min}", uz: "Bizdan {min} kishidan kam", en: "We're fewer than {min}" },
};
const tx = (key: string, lang: Lang, v?: Vars) => fill(TEXT[key][lang], v);
/** the greeting with the person's first name when Telegram gives it */
const hello = (lang: Lang, from?: { first_name?: string; username?: string }) =>
  tx("hello", lang, { name: from?.first_name?.trim() ? `, ${from.first_name.trim()}` : from?.username ? `, @${from.username}` : "" });

type Button = { text: string; url?: string; callback_data?: string; web_app?: { url: string } };
async function say(chatId: number, text: string, buttons?: Button[][]) {
  const r = await tg("sendMessage", { chat_id: chatId, text, disable_web_page_preview: true, ...(buttons ? { reply_markup: { inline_keyboard: buttons } } : {}) });
  // the person blocked the bot or deleted their account: remember it for the admin list (migration 0021)
  if (!r.ok && chatId > 0 && /blocked|deactivated/i.test(r.description ?? "")) {
    await db.from("tg_seen").update({ blocked_at: new Date().toISOString() }).eq("tg_id", chatId);
  }
  return r;
}

const MONTHS: Record<Lang, string[]> = {
  ru: ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"],
  uz: ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avgust", "sentabr", "oktabr", "noyabr", "dekabr"],
  en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
};
/** "2026-12-06T10:00" -> "6 декабря, 10:00" (event times are stored as local time) */
function when(local: string, lang: Lang): string {
  const [d, time = ""] = (local ?? "").split("T");
  const [, m, day] = d.split("-").map(Number);
  if (!m || !day) return local ?? "";
  const date = lang === "en" ? `${MONTHS.en[m - 1]} ${day}` : `${day} ${MONTHS[lang][m - 1]}`;
  return time ? `${date}, ${time.slice(0, 5)}` : date;
}

const teamLink = (code: string) => `https://t.me/${BOT}?start=t_${code}`;
const eventUrl = (hid: string) => `${SITE}#/app/competitions/${hid}`;

/* ---------- connect Telegram to a site account ---------- */

type From = { id: number; username?: string; language_code?: string };

async function linkAccount(code: string, from: From, chatId: number) {
  const lang = pickLang(from.language_code);
  const { data: row } = await db.from("channel_codes").select("user_id").eq("code", code).maybeSingle();
  if (!row) return say(chatId, tx("expired", lang));
  const { data: other } = await db.from("tg_links").select("user_id").eq("tg_id", from.id).maybeSingle();
  if (other && other.user_id !== row.user_id) return say(chatId, tx("takenTg", lang));

  const username = from.username ? from.username.toLowerCase() : null;
  await db.from("tg_links").upsert({ user_id: row.user_id, tg_id: from.id, username, at: new Date().toISOString() });
  await db.from("channel_codes").delete().eq("code", code);

  // the subscription is not needed here, but remember it if it is there
  if ((await inChannel(from.id)) === true) await db.from("profiles").update({ channel_ok_at: new Date().toISOString() }).eq("id", row.user_id);

  // people listed in a team by this username now see it in their account
  let found: string[] = [];
  if (username) {
    const { data: rows } = await db
      .from("team_members")
      .update({ user_id: row.user_id, tg_id: from.id })
      .eq("username", username)
      .is("declined_at", null)
      .select("team_id");
    if (rows?.length) {
      const { data: teams } = await db.from("teams").select("data").in("id", rows.map((r) => r.team_id));
      found = (teams ?? []).map((t) => `«${t.data.teamName}»`);
    }
  }
  const lines = [tx("linked", lang)];
  if (found.length) lines.push(tx("linkedTeams", lang, { teams: found.join(", ") }));
  if (!username) lines.push(tx("noUsername", lang));
  return say(chatId, lines.join("\n\n"), [[{ text: tx("backToSite", lang), url: `${SITE}#/app/profile` }]]);
}

/* ---------- team confirmation ---------- */

// deno-lint-ignore no-explicit-any
type Team = { id: string; hackathon_id: string; lead_id: string; confirm_code: string; confirm_requested_at?: string | null; confirmed_at: string | null; merge_ok: boolean; data: any };
// deno-lint-ignore no-explicit-any
type Event = { id: string; data: any };

async function teamByCode(code: string): Promise<{ team: Team; event: Event } | null> {
  const { data: team } = await db.from("teams").select("id, hackathon_id, lead_id, confirm_code, confirm_requested_at, confirmed_at, merge_ok, data").eq("confirm_code", code).maybeSingle();
  if (!team) return null;
  const { data: event } = await db.from("hackathons").select("id, data").eq("id", team.hackathon_id).maybeSingle();
  return event ? { team: team as Team, event: event as Event } : null;
}

function inviteText(team: Team, event: Event, lang: Lang) {
  const h = event.data;
  const where = h.mode === "online" ? "Online" : [h.venue, h.address && h.address !== h.city ? h.address : "", h.city].filter(Boolean).join(", ");
  // deno-lint-ignore no-explicit-any
  const agenda = (h.agenda ?? []).filter((a: any) => a.title).map((a: any) => `${a.time}  ${a.title}`).join("\n");
  return [
    tx("invite", lang, { title: h.title, team: team.data.teamName, when: when(h.start, lang), where, agenda: agenda ? tx("agenda", lang) + agenda : "", url: eventUrl(event.id) }),
    tx("account", lang, { url: `${SITE}#/register?type=talent` }),
  ].join("\n\n");
}

/** a pass for this person at this event: the one they have, or a new one */
async function passForMember(tgId: number, ev: Event, name: string, username: string | null): Promise<string> {
  const { data: old } = await db.from("passes").select("code").eq("tg_id", tgId).eq("hackathon_id", ev.id).eq("reason", "team").maybeSingle();
  if (old) return old.code;
  for (let i = 0; i < 5; i++) {
    const code = passCode();
    const { error } = await db.from("passes").insert({ code, tg_id: tgId, hackathon_id: ev.id, name, username, reason: "team" });
    if (!error) return code;
  }
  throw new Error("pass");
}

/** the invitation; the QR pass follows once the person has FRIENDS_NEEDED friends in the channel */
async function sendInvitation(tgId: number, team: Team, ev: Event, member: { name: string; username: string | null }, lang: Lang) {
  await say(tgId, inviteText(team, ev, lang));
  await passOrAskFriends(tgId, ev, member, lang);
}

/**
 * The QR pass needs three things (owner, 3 Dec 2026): the team confirmed after the organizers asked,
 * the person in the channel, and FRIENDS_NEEDED friends brought to the channel with their link.
 * This gives the pass when the friends are there, or asks for them.
 */
async function passOrAskFriends(tgId: number, ev: Event, member: { name: string; username: string | null }, lang: Lang) {
  const n = await friendsInChannel(tgId);
  if (n >= FRIENDS_NEEDED) {
    const code = await passForMember(tgId, ev, member.name, member.username);
    return sendPass(tgId, { code }, ev.data.title, lang, tx("passReady", lang));
  }
  const code = await refCodeFor({ id: tgId, username: member.username ?? undefined, first_name: member.name, language_code: lang });
  const link = refLink(code);
  const share = `https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(tx("shareText", lang))}`;
  return say(tgId, tx("needFriends", lang, { n, link }), [[{ text: tx("shareBtn", lang), url: share }]]);
}

/** a confirmed member of a confirmed team of an upcoming event, if this Telegram user is one */
async function confirmedSpot(tgId: number): Promise<{ ev: Event; member: { name: string; username: string | null } } | null> {
  const { data: rows } = await db.from("team_members").select("name, username, team_id, hackathon_id").eq("tg_id", tgId).not("confirmed_at", "is", null).is("declined_at", null);
  for (const r of rows ?? []) {
    const { data: ev } = await db.from("hackathons").select("id, status, data").eq("id", r.hackathon_id).maybeSingle();
    if (ev && !["finished", "cancelled", "draft"].includes(ev.status)) return { ev: ev as Event, member: { name: r.name, username: r.username } };
  }
  return null;
}

/** after a new friend: give the pass if this was the missing part and there is none yet */
async function grantIfReady(tgId: number, lang: Lang) {
  const spot = await confirmedSpot(tgId);
  if (!spot) return;
  const { data: had } = await db.from("passes").select("code").eq("tg_id", tgId).eq("hackathon_id", spot.ev.id).eq("reason", "team").maybeSingle();
  if (had) return;
  if ((await friendsInChannel(tgId)) < FRIENDS_NEEDED) return;
  const code = await passForMember(tgId, spot.ev, spot.member.name, spot.member.username);
  await sendPass(tgId, { code }, spot.ev.data.title, lang, tx("passReady", lang));
}

async function langOf(tgId: number): Promise<Lang> {
  const { data } = await db.from("tg_seen").select("lang").eq("tg_id", tgId).maybeSingle();
  return pickLang(data?.lang ?? undefined);
}

async function confirmMember(code: string, from: From, chatId: number) {
  const lang = pickLang(from.language_code);
  const found = await teamByCode(code);
  if (!found) return say(chatId, tx("expired", lang));
  const { team, event } = found;
  const username = from.username?.toLowerCase();
  // confirmation (and with it the QR pass) opens only when the organizers ask, 2-3 days before
  if (!team.confirm_requested_at) return say(chatId, tx("confirmNotOpen", lang, { title: event.data.title }));

  // the lead by Telegram id, everyone else by username
  const { data: members } = await db.from("team_members").select("*").eq("team_id", team.id).is("declined_at", null);
  const me = (members ?? []).find((m) => m.tg_id === from.id) ?? (username ? (members ?? []).find((m) => m.username === username) : undefined);
  if (!me) {
    return say(chatId, username ? tx("notInTeam", lang, { u: username, team: team.data.teamName }) : tx("notInTeamNoUser", lang, { team: team.data.teamName }));
  }

  const sub = await inChannel(from.id);
  if (sub === null) return say(chatId, tx("broken", lang));
  if (!sub) {
    return say(chatId, tx("needChannel", lang), [[{ text: tx("openChannel", lang), url: CHANNEL_URL }], [{ text: tx("subscribed", lang), callback_data: `t:${code}` }]]);
  }

  const now = new Date().toISOString();
  await db.from("team_members").update({ confirmed_at: me.confirmed_at ?? now, tg_id: from.id }).eq("id", me.id);
  if (me.user_id) await db.from("profiles").update({ channel_ok_at: now }).eq("id", me.user_id);

  const min = Math.max(1, Number(event.data.teamMin) || 1);
  const { data: confirmed } = await db.from("team_members").select("id, tg_id, name, username").eq("team_id", team.id).is("declined_at", null).not("confirmed_at", "is", null);
  const n = confirmed?.length ?? 0;

  if (n >= min && !team.confirmed_at) {
    // the team just reached its minimum: it counts as confirmed for the organizers
    await db.from("teams").update({ confirmed_at: now }).eq("id", team.id);
    await db.rpc("notify", {
      target: team.lead_id, kind: "event", t_code: "n.teamConfirmedTitle", t_vars: { team: team.data.teamName },
      b_code: "n.teamConfirmedBody", b_vars: { title: event.data.title }, link: `#/app/competitions/${event.id}`, body_text: null,
    });
  }
  // the pass is personal: everyone who confirmed while subscribed gets theirs at once, without
  // waiting for the rest of the team (owner, 11 Dec 2026)
  await sendInvitation(chatId, team, event, { name: me.name || fullName(from), username: me.username }, lang);
  if (n < min) await say(chatId, tx("confirmedWaiting", lang, { team: team.data.teamName, n, min, link: teamLink(code) }));
}

/** "We're fewer than N": first ask, and record the answer only after "yes" */
async function merge(step: "ask" | "yes" | "no", code: string, from: From, chatId: number) {
  const lang = pickLang(from.language_code);
  const found = await teamByCode(code);
  if (!found) return say(chatId, tx("expired", lang));
  const { data: lead } = await db.from("team_members").select("tg_id").eq("team_id", found.team.id).eq("is_lead", true).maybeSingle();
  if (!lead || lead.tg_id !== from.id) return say(chatId, tx("onlyLead", lang));
  const min = Math.max(1, Number(found.event.data.teamMin) || 1);
  if (step === "ask") {
    return say(chatId, tx("mergeAsk", lang, { min }), [[{ text: tx("yesMerge", lang), callback_data: `my:${code}` }], [{ text: tx("noMerge", lang), callback_data: `mn:${code}` }]]);
  }
  await db.from("teams").update({ merge_ok: step === "yes" }).eq("id", found.team.id);
  return say(chatId, step === "yes" ? tx("mergeOk", lang) : tx("mergeNo", lang, { min }));
}

/** admin: ask every team of an event to confirm; the bot writes to each lead */
async function requestConfirm(hid: string) {
  const { data: event } = await db.from("hackathons").select("id, data").eq("id", hid).maybeSingle();
  if (!event) return { error: "eventNotFound" };
  const { data: teams } = await db.from("teams").select("id, hackathon_id, lead_id, confirm_code, confirmed_at, merge_ok, data").eq("hackathon_id", hid);
  const sent: string[] = [];
  const failed: string[] = [];
  const now = new Date().toISOString();
  for (const team of (teams ?? []) as Team[]) {
    await db.from("teams").update({ confirm_requested_at: now }).eq("id", team.id);
    await db.rpc("notify", {
      target: team.lead_id, kind: "event", t_code: "n.confirmTitle", t_vars: { title: event.data.title },
      b_code: "n.confirmBody", b_vars: { team: team.data.teamName }, link: `#/app/competitions/${hid}`, body_text: null,
    });
    if (team.confirmed_at) continue;
    const { data: link } = await db.from("tg_links").select("tg_id").eq("user_id", team.lead_id).maybeSingle();
    const min = Math.max(1, Number(event.data.teamMin) || 1);
    const lang: Lang = "ru";
    const r = link
      ? await say(
          link.tg_id,
          tx("askLead", lang, { title: event.data.title, when: when(event.data.start, lang), team: team.data.teamName, link: teamLink(team.confirm_code), min }),
          [[{ text: tx("confirmBtn", lang), url: teamLink(team.confirm_code) }], [{ text: tx("fewerBtn", lang, { min }), callback_data: `m:${team.confirm_code}` }]],
        )
      : { ok: false };
    (r.ok ? sent : failed).push(team.data.teamName);
  }
  return { sent: sent.length, failed };
}

/* ---------- sign-in through the bot ---------- */

const LOGIN_TTL_MS = 10 * 60 * 1000;
const hex = (n: number) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, "0")).join("");
async function sha256(v: string) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(v));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
const fullName = (f: { first_name?: string; last_name?: string; username?: string }) =>
  [f.first_name, f.last_name].filter(Boolean).join(" ").trim() || f.username || "Lumora";

async function loginStart() {
  const old = new Date(Date.now() - LOGIN_TTL_MS).toISOString();
  await db.from("login_requests").delete().lt("created_at", old);
  const { count } = await db.from("login_requests").select("id", { count: "exact", head: true });
  if ((count ?? 0) > 2000) return { error: "busy" };
  const id = hex(10);
  const secret = hex(16);
  const { error } = await db.from("login_requests").insert({ id, secret_hash: await sha256(secret) });
  if (error) return { error: "serverError" };
  return { id, secret, link: `https://t.me/${BOT}?start=l_${id}` };
}

async function loginAsk(id: string, from: From & { first_name?: string }, chatId: number) {
  const lang = pickLang(from.language_code);
  const { data: r } = await db.from("login_requests").select("created_at, confirmed_at").eq("id", id).maybeSingle();
  if (!r || Date.now() - new Date(r.created_at).getTime() > LOGIN_TTL_MS) return say(chatId, tx("expired", lang));
  if (r.confirmed_at) return say(chatId, tx("loginUsed", lang));
  return say(chatId, tx("loginAsk", lang), [[{ text: tx("loginBtn", lang), callback_data: `lc:${id}` }]]);
}

async function loginConfirm(id: string, from: From & { first_name?: string; last_name?: string }, chatId: number) {
  const lang = pickLang(from.language_code);
  const { data: r } = await db.from("login_requests").select("created_at, confirmed_at").eq("id", id).maybeSingle();
  if (!r || Date.now() - new Date(r.created_at).getTime() > LOGIN_TTL_MS) return say(chatId, tx("expired", lang));
  if (r.confirmed_at) return say(chatId, tx("loginUsed", lang));
  await db
    .from("login_requests")
    .update({ tg_id: from.id, tg_username: from.username?.toLowerCase() ?? null, tg_name: fullName(from), confirmed_at: new Date().toISOString() })
    .eq("id", id)
    .is("confirmed_at", null);
  return say(chatId, tx("loginDone", lang), [[{ text: tx("backToSite", lang), url: SITE }]]);
}

/** the account for a Telegram user: the connected one, or a new one */
async function accountFor(tgId: number, username: string | null, name: string): Promise<{ email: string } | { error: string }> {
  const { data: link } = await db.from("tg_links").select("user_id").eq("tg_id", tgId).maybeSingle();
  if (link) {
    const { data } = await db.auth.admin.getUserById(link.user_id);
    if (!data.user?.email) return { error: "noEmail" };
    if (username) await db.from("tg_links").update({ username }).eq("tg_id", tgId);
    return { email: data.user.email };
  }
  // a placeholder nobody can guess (the check comes from the bot token); ".invalid" never gets mail
  const email = `tg${tgId}-${(await sha256(`lumora-email:${TOKEN}:${tgId}`)).slice(0, 10)}@telegram.invalid`;

  // one Telegram, one account: an account from the old Telegram sign-in (no tg_links row, see
  // migration 0016) is connected and used instead of making a second one
  if (username) {
    const { data: legacy } = await db.rpc("legacy_tg_account", { uname: username });
    if (typeof legacy === "string" && legacy) {
      const { data: old } = await db.auth.admin.getUserById(legacy);
      if (!old.user?.email) await db.auth.admin.updateUserById(legacy, { email, email_confirm: true });
      const { error: linkErr } = await db.from("tg_links").insert({ user_id: legacy, tg_id: tgId, username, at: new Date().toISOString() });
      if (!linkErr) {
        await db.from("team_members").update({ user_id: legacy, tg_id: tgId }).eq("username", username).is("declined_at", null).is("user_id", null);
        return { email: old.user?.email ?? email };
      }
    }
  }
  const { data: created, error } = await db.auth.admin.createUser({
    email,
    email_confirm: true,
    user_metadata: { name, preferred_username: username ?? undefined },
    app_metadata: { lumora_bot: true, telegram_id: tgId },
  });
  if (error || !created.user) return { error: error?.message ?? "createUser" };
  await db.from("tg_links").insert({ user_id: created.user.id, tg_id: tgId, username, at: new Date().toISOString() });
  if (username) {
    await db.from("team_members").update({ user_id: created.user.id, tg_id: tgId }).eq("username", username).is("declined_at", null).is("user_id", null);
  }
  return { email };
}

async function loginPoll(id: string, secret: string) {
  const { data: r } = await db.from("login_requests").select("*").eq("id", id).maybeSingle();
  if (!r || r.secret_hash !== (await sha256(secret ?? ""))) return { status: "expired" };
  if (Date.now() - new Date(r.created_at).getTime() > LOGIN_TTL_MS) return { status: "expired" };
  if (!r.confirmed_at) return { status: "waiting" };
  if (r.used_at) return { status: "expired" };
  const out = await sessionFor(r.tg_id, r.tg_username, r.tg_name ?? "Lumora");
  if (out.status === "ok") await db.from("login_requests").update({ used_at: new Date().toISOString() }).eq("id", id);
  return out;
}

/** a one-time token the site exchanges for a session of this Telegram user's account */
async function sessionFor(tgId: number, username: string | null, name: string) {
  const acc = await accountFor(tgId, username, name);
  if ("error" in acc) {
    console.error("login", acc.error);
    return { status: "error" };
  }
  const { data, error } = await db.auth.admin.generateLink({ type: "magiclink", email: acc.email });
  if (error || !data.properties?.hashed_token) {
    console.error("generateLink", error?.message);
    return { status: "error" };
  }
  return { status: "ok", token_hash: data.properties.hashed_token };
}

/** inside the Mini App: Telegram signs initData with the bot token; a valid, fresh one signs the person in */
/** a judge link (#/judge/<token>, migration 0035): the judge account of the link, made the first
    time; the same link always opens the same account, so a judge's scores stay in one column */
async function judgeLogin(token: string) {
  const { data: link, error } = await db.rpc("judge_link_find", { tok: token });
  if (error) {
    console.error("judge_link_find", error.message);
    return { status: "error" };
  }
  if (!link?.id) return { status: "bad" };
  let email: string;
  if (link.userId) {
    const { data } = await db.auth.admin.getUserById(link.userId);
    if (!data.user?.email) return { status: "error" };
    email = data.user.email;
  } else {
    // a "tg…@telegram.invalid" address passes handle_new_user without a public profile and never
    // gets mail; judge_link_bind then makes the account the link's judge
    email = `tgjudge-${link.id}-${(await sha256(`lumora-judge:${TOKEN}:${link.id}`)).slice(0, 10)}@telegram.invalid`;
    const { data: created, error: e1 } = await db.auth.admin.createUser({
      email,
      email_confirm: true,
      user_metadata: { name: link.label },
      app_metadata: { lumora_judge: link.id },
    });
    if (e1 || !created.user) {
      console.error("judge createUser", e1?.message);
      return { status: "error" };
    }
    const { error: e2 } = await db.rpc("judge_link_bind", { lid: link.id, uid: created.user.id });
    if (e2) {
      console.error("judge_link_bind", e2.message);
      return { status: "error" };
    }
  }
  const { data, error: e3 } = await db.auth.admin.generateLink({ type: "magiclink", email });
  if (e3 || !data.properties?.hashed_token) {
    console.error("generateLink", e3?.message);
    return { status: "error" };
  }
  return { status: "ok", token_hash: data.properties.hashed_token };
}

async function webappLogin(initData: string) {
  const p = new URLSearchParams(initData);
  const hash = p.get("hash") ?? "";
  p.delete("hash");
  const check = [...p.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([k, v]) => `${k}=${v}`).join("\n");
  const enc = new TextEncoder();
  const hmac = async (key: BufferSource, data: string) =>
    crypto.subtle.sign("HMAC", await crypto.subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]), enc.encode(data));
  const secret = await hmac(enc.encode("WebAppData"), TOKEN);
  const sig = [...new Uint8Array(await hmac(secret, check))].map((b) => b.toString(16).padStart(2, "0")).join("");
  // reasons go to the function log (no data from the person, only which check failed)
  const fail = (reason: string) => {
    console.log("webapp_login failed:", reason, "fields:", [...p.keys(), "hash"].join(","));
    return { status: reason === "old" ? "expired" : "bad", reason };
  };
  if (!hash) return fail("noHash");
  if (sig !== hash) return fail("badSignature");
  if (!(Date.now() / 1000 - Number(p.get("auth_date") ?? 0) < 24 * 3600)) return fail("old");
  let user: (From & { first_name?: string; last_name?: string }) | null = null;
  try {
    user = JSON.parse(p.get("user") ?? "null");
  } catch {
    user = null;
  }
  if (!user?.id) return fail("noUser");
  await seen(user);
  const out = await sessionFor(user.id, user.username?.toLowerCase() ?? null, fullName(user));
  if (out.status !== "ok") return fail("account");
  return out;
}

/* ---------- invites and passes ---------- */

const PASS_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const passCode = () => [...crypto.getRandomValues(new Uint8Array(8))].map((b) => PASS_ALPHABET[b % PASS_ALPHABET.length]).join("");
const refLink = (code: string) => `https://t.me/${BOT}?start=r_${code}`;
const who = (f: { username?: string | null; name?: string }) => (f.username ? `@${f.username}` : f.name || "Lumora");

async function refCodeFor(from: From & { first_name?: string; last_name?: string }): Promise<string> {
  const lang = pickLang(from.language_code);
  const { data: row } = await db.from("ref_codes").select("code").eq("tg_id", from.id).maybeSingle();
  if (row) {
    await db.from("ref_codes").update({ name: fullName(from), username: from.username?.toLowerCase() ?? null, lang }).eq("tg_id", from.id);
    return row.code;
  }
  for (let i = 0; i < 5; i++) {
    const code = hex(5);
    const { error } = await db.from("ref_codes").insert({ tg_id: from.id, code, name: fullName(from), username: from.username?.toLowerCase() ?? null, lang });
    if (!error) return code;
  }
  throw new Error("ref code");
}

/** friends counted for this person who are still in the channel */
async function friendsInChannel(tgId: number): Promise<number> {
  const { data } = await db.from("ref_friends").select("friend_tg_id").eq("referrer_tg_id", tgId).limit(50);
  let n = 0;
  for (const f of data ?? []) if ((await inChannel(f.friend_tg_id)) === true) n++;
  return n;
}

/** the next Lumora event people can come to */
async function nextEvent(): Promise<Event | null> {
  const { data } = await db.from("hackathons").select("id, status, data").in("status", ["published", "registration_open", "registration_closed", "in_progress"]);
  // deno-lint-ignore no-explicit-any
  const list = (data ?? []).sort((a: any, b: any) => String(a.data.start).localeCompare(String(b.data.start)));
  return (list[0] as Event) ?? null;
}

async function sendPass(chatId: number, pass: { code: string }, eventTitle: string, lang: Lang, intro?: string) {
  const png: Uint8Array = await QRCode.toBuffer(`${SITE}#/admin/checkin?c=${pass.code}`, { width: 640, margin: 2, errorCorrectionLevel: "M" });
  const form = new FormData();
  form.append("chat_id", String(chatId));
  let caption = [intro, tx("passCaption", lang, { event: eventTitle, code: pass.code })].filter(Boolean).join("\n\n");
  if (caption.length > 1000 && intro) {
    await say(chatId, intro);
    caption = tx("passCaption", lang, { event: eventTitle, code: pass.code });
  }
  form.append("caption", caption);
  form.append("photo", new Blob([png], { type: "image/png" }), "lumora-pass.png");
  const r = await fetch(`https://api.telegram.org/bot${TOKEN}/sendPhoto`, { method: "POST", body: form });
  if (!r.ok) console.error("sendPhoto", await r.text());
}

/** a pass for the next event, if there is one already */
async function passFor(tgId: number, ev: Event | null) {
  let q = db.from("passes").select("code").eq("tg_id", tgId);
  q = ev ? q.eq("hackathon_id", ev.id) : q.is("hackathon_id", null);
  const { data } = await q.maybeSingle();
  return data;
}

async function maybeIssuePass(tgId: number, lang: Lang, n: number) {
  if (!REFERRAL_PASS || n < FRIENDS_NEEDED) return false;
  const ev = await nextEvent();
  if (await passFor(tgId, ev)) return false;
  const { data: me } = await db.from("ref_codes").select("name, username").eq("tg_id", tgId).maybeSingle();
  const code = passCode();
  const { error } = await db.from("passes").insert({ code, tg_id: tgId, hackathon_id: ev?.id ?? null, name: me?.name ?? "", username: me?.username ?? null });
  if (error) return false;
  await sendPass(tgId, { code }, ev?.data.title ?? tx("nextEvent", lang), lang, tx("passEarned", lang));
  return true;
}

async function showInvite(from: From & { first_name?: string; last_name?: string }, chatId: number) {
  const lang = pickLang(from.language_code);
  const code = await refCodeFor(from);
  const n = await friendsInChannel(from.id);
  const link = refLink(code);
  const share = `https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(tx("shareText", lang))}`;
  await say(chatId, tx("inviteText", lang, { link, n }), [[{ text: tx("shareBtn", lang), url: share }]]);
  await grantIfReady(from.id, lang);
}

async function showPass(from: From & { first_name?: string; last_name?: string }, chatId: number) {
  const lang = pickLang(from.language_code);
  const ev = await nextEvent();
  const pass = ev ? (await db.from("passes").select("code").eq("tg_id", from.id).eq("hackathon_id", ev.id).eq("reason", "team").maybeSingle()).data : null;
  if (pass) return sendPass(chatId, pass, ev?.data.title ?? tx("nextEvent", lang), lang);
  // confirmed but the friends are missing: say how many and give the link
  const spot = await confirmedSpot(from.id);
  if (spot) return passOrAskFriends(from.id, spot.ev, spot.member, lang);
  return say(chatId, tx("passNotYet", lang));
}

/** a friend opened someone's invite link, or pressed "I subscribed" */
async function friendCame(code: string, from: From & { first_name?: string; last_name?: string }, chatId: number) {
  const lang = pickLang(from.language_code);
  const { data: ref } = await db.from("ref_codes").select("tg_id, name, username, lang").eq("code", code).maybeSingle();
  if (!ref) return say(chatId, hello(lang, from), menu(lang));
  if (ref.tg_id === from.id) return say(chatId, tx("ownLink", lang));
  const sub = await inChannel(from.id);
  if (sub === null) return say(chatId, tx("broken", lang));
  if (!sub) {
    return say(chatId, tx("friendHello", lang, { who: who(ref) }), [[{ text: tx("openChannel", lang), url: CHANNEL_URL }], [{ text: tx("subscribed", lang), callback_data: `r:${code}` }]]);
  }
  // one person counts once, for whoever invited them first
  const { error } = await db.from("ref_friends").insert({ friend_tg_id: from.id, referrer_tg_id: ref.tg_id, friend_name: fullName(from), friend_username: from.username?.toLowerCase() ?? null });
  await say(chatId, tx("friendThanks", lang), [[{ text: tx("siteBtn", lang), url: SITE }]]);
  if (error) return;
  const refLang = pickLang(ref.lang);
  const n = await friendsInChannel(ref.tg_id);
  await say(ref.tg_id, tx("friendPlus", refLang, { friend: who({ username: from.username, name: fullName(from) }), n }));
  await grantIfReady(ref.tg_id, refLang);
}

/** ask to subscribe to the channel (quiet when the person already is, unless they asked to check) */
async function channelAsk(from: From, chatId: number, checking: boolean) {
  const lang = pickLang(from.language_code);
  const sub = await inChannel(from.id);
  if (sub === null) return say(chatId, tx("broken", lang));
  const buttons: Button[][] = [[{ text: tx("openChannel", lang), url: CHANNEL_URL }], [{ text: tx("chanCheck", lang), callback_data: "ch" }]];
  if (sub) {
    const { data: link } = await db.from("tg_links").select("user_id").eq("tg_id", from.id).maybeSingle();
    if (link?.user_id) await db.from("profiles").update({ channel_ok_at: new Date().toISOString() }).eq("id", link.user_id);
    if (checking) return say(chatId, tx("chanOk", lang));
    return;
  }
  return say(chatId, tx(checking ? "chanNo" : "chanAsk", lang), buttons);
}

const menu = (lang: Lang): Button[][] => [
  [{ text: tx("appBtn", lang), web_app: { url: appUrl() } }],
  [{ text: tx("statusBtn", lang), callback_data: "st" }, { text: tx("passBtn", lang), callback_data: "pass" }],
  [{ text: tx("siteBtn", lang), url: SITE }],
];

/* ---------- where the person stands ---------- */

/** every team this Telegram is in (by id or username), with its status, and a confirm button where needed */
async function showStatus(from: From & { first_name?: string; last_name?: string }, chatId: number) {
  const lang = pickLang(from.language_code);
  const username = from.username?.toLowerCase();
  const base = db.from("team_members").select("id, team_id, hackathon_id, is_lead, confirmed_at, arrived_at").is("declined_at", null);
  const { data: rows } = await (username ? base.or(`tg_id.eq.${from.id},username.eq.${username}`) : base.eq("tg_id", from.id));
  const teamIds = [...new Set((rows ?? []).map((r) => r.team_id))];
  const eventIds = [...new Set((rows ?? []).map((r) => r.hackathon_id))];
  const [{ data: teams }, { data: events }, { data: leads }, { data: passes }] = await Promise.all([
    db.from("teams").select("id, confirm_code, confirm_requested_at, data").in("id", teamIds.length ? teamIds : ["-"]),
    db.from("hackathons").select("id, status, data").in("id", eventIds.length ? eventIds : ["-"]),
    db.from("team_members").select("team_id, name, username").eq("is_lead", true).in("team_id", teamIds.length ? teamIds : ["-"]),
    db.from("passes").select("hackathon_id").eq("tg_id", from.id).eq("reason", "team"),
  ]);
  const lines: string[] = [];
  const buttons: Button[][] = [];
  for (const r of rows ?? []) {
    const t = teams?.find((x) => x.id === r.team_id);
    const ev = events?.find((x) => x.id === r.hackathon_id);
    if (!t || !ev || ev.status === "finished" || ev.status === "cancelled") continue;
    const lead = leads?.find((x) => x.team_id === r.team_id);
    const hasPass = !!passes?.some((x) => x.hackathon_id === r.hackathon_id);
    const status = r.arrived_at ? tx("stArrived", lang)
      : hasPass ? tx("stPass", lang)
      : r.confirmed_at ? tx("stConfirmed", lang)
      : t.confirm_requested_at ? tx("stAsk", lang)
      : tx("stRegistered", lang);
    if (!r.confirmed_at && t.confirm_requested_at && t.confirm_code) {
      buttons.push([{ text: tx("stConfirmBtn", lang, { team: t.data.teamName }), callback_data: `t:${t.confirm_code}` }]);
    }
    lines.push(tx("stLine", lang, {
      team: t.data.teamName, title: ev.data.title, city: ev.data.city ?? "", when: when(ev.data.start, lang), status,
      role: r.is_lead ? tx("stLead", lang) : tx("stMember", lang, { lead: lead ? (lead.username ? `@${lead.username}` : lead.name) : "—" }),
    }));
  }
  if (!lines.length) {
    return say(chatId, tx("stNone", lang, { u: username ? ` (@${username})` : "" }), [[{ text: tx("appBtn", lang), web_app: { url: appUrl() } }]]);
  }
  buttons.push([{ text: tx("appBtn", lang), web_app: { url: appUrl() } }]);
  return say(chatId, [tx("stTitle", lang), ...lines].join("\n\n"), buttons);
}

/* ---------- keeping the bot set up ---------- */

let ready: Promise<void> | null = null;
/** once per function start: the webhook and the command menu, in all three languages */
function ensureSetup() {
  ready ??= (async () => {
    try {
      await tg("setWebhook", { url: `${PROJECT_URL}/functions/v1/tg-bot`, secret_token: await webhookSecret(), allowed_updates: ["message", "callback_query", "my_chat_member"] });
      const cmds: Record<Lang, [string, string][]> = {
        ru: [["start", "Главное меню"], ["status", "Мои команды и статус"], ["pass", "Мой QR-пропуск"], ["channel", "Проверить подписку на канал"]],
        uz: [["start", "Asosiy menyu"], ["status", "Jamoalarim va holat"], ["pass", "QR-ruxsatnomam"], ["channel", "Kanalga obunani tekshirish"]],
        en: [["start", "Main menu"], ["status", "My teams and status"], ["pass", "My QR pass"], ["channel", "Check the channel subscription"]],
      };
      for (const lang of ["ru", "uz", "en"] as Lang[]) {
        const commands = cmds[lang].map(([command, description]) => ({ command, description }));
        await tg("setMyCommands", lang === "ru" ? { commands } : { commands, language_code: lang });
      }
      // the profile texts: "What can this bot do?" and the short line, in each language (Russian is the default)
      for (const lang of ["ru", "uz", "en"] as Lang[]) {
        const code = lang === "ru" ? {} : { language_code: lang };
        await tg("setMyDescription", { description: TEXT.about[lang], ...code });
        await tg("setMyShortDescription", { short_description: TEXT.aboutShort[lang], ...code });
      }
      // the button next to the message field opens the site inside Telegram
      await tg("setChatMenuButton", { menu_button: { type: "web_app", text: "Lumora", web_app: { url: appUrl() } } });
    } catch (e) {
      console.error("setup", e);
      ready = null;
    }
  })();
  return ready;
}

async function health() {
  const me = await tg("getMe", {});
  const hook = await tg("getWebhookInfo", {});
  const ch = me.ok ? await tg("getChatMember", { chat_id: CHANNEL, user_id: me.result.id }) : { ok: false, description: me.description };
  // the channel the bot works with always shows in the admin list of chats (migration 0020)
  if (ch.ok) {
    const info = await tg("getChat", { chat_id: CHANNEL });
    if (info.ok) {
      await db.from("bot_chats").upsert({
        chat_id: info.result.id, title: info.result.title ?? "", username: info.result.username ?? null,
        type: info.result.type ?? "channel", status: ch.result.status ?? "", at: new Date().toISOString(),
      });
    }
  }
  return {
    bot: me.ok ? `@${me.result.username}` : me.description,
    webhook: hook.ok ? { set: hook.result.url === `${PROJECT_URL}/functions/v1/tg-bot`, pending: hook.result.pending_update_count, lastError: hook.result.last_error_message ?? null } : hook.description,
    channel: ch.ok ? ch.result.status : ch.description,
  };
}

/* ---------- messages from the database (bot_outbox) ---------- */

// deno-lint-ignore no-explicit-any
type OutRow = { id: number; tg_id: number; kind: string; vars: any };

const rate = (hid: string, q: number): Button[][] => [[1, 2, 3, 4, 5].map((v) => ({ text: String(v), callback_data: `s:${hid}:${q}:${v}` }))];

async function sendOut(r: OutRow, lang: Lang) {
  const v = r.vars ?? {};
  const open: Button[][] = v.hid ? [[{ text: tx("eventBtn", lang), url: eventUrl(v.hid) }]] : [];
  switch (r.kind) {
    case "addedToTeam":
    case "memberLeft":
    case "placed":
    case "resultsOut":
      return await say(r.tg_id, tx(r.kind, lang, v), open);
    case "notSelected":
      // the organizers' own text when they wrote one, otherwise the standard one in the person's language
      return await say(r.tg_id, typeof v.text === "string" && v.text.trim() ? v.text : tx("notSelected", lang, v), [[{ text: tx("openChannel", lang), url: CHANNEL_URL }]]);
    case "direct":
      return await say(r.tg_id, String(v.text ?? ""));
    case "broadcast":
      return await say(r.tg_id, `${v.title}\n\n${v.text}`, open);
    case "survey":
      return await say(r.tg_id, tx("s1", lang, v), rate(v.hid, 1));
    default:
      return { ok: false, description: `unknown kind ${r.kind}` };
  }
}

/** send what is waiting in the queue; each row is claimed first, so two runs never send it twice */
async function flush(limit = 100): Promise<number> {
  const { data: rows } = await db.from("bot_outbox").select("id, tg_id, kind, vars").is("sent_at", null).order("id").limit(limit);
  let n = 0;
  for (const r of (rows ?? []) as OutRow[]) {
    const { data: claimed } = await db.from("bot_outbox").update({ sent_at: new Date().toISOString() }).eq("id", r.id).is("sent_at", null).select("id");
    if (!claimed?.length) continue;
    const res = await sendOut(r, await langOf(r.tg_id)).catch((e) => ({ ok: false, description: String(e) }));
    if (res.ok) n++;
    else await db.from("bot_outbox").update({ error: (res.description ?? "send failed").slice(0, 300) }).eq("id", r.id);
  }
  return n;
}

async function outboxSecretOk(req: Request) {
  const got = req.headers.get("x-lumora-outbox");
  if (!got) return false;
  const { data } = await db.from("app_secrets").select("value").eq("name", "outbox").maybeSingle();
  return !!data?.value && data.value === got;
}

/** an answer to the survey: save it and ask the next question */
async function surveyAnswer(hid: string, q: number, value: string, from: From, chatId: number) {
  const lang = pickLang(from.language_code);
  if (!hid || ![1, 2, 3].includes(q)) return;
  await db.from("survey_answers").upsert({ hackathon_id: hid, tg_id: from.id, q, value, at: new Date().toISOString() });
  if (q === 1) return say(chatId, tx("s2", lang), rate(hid, 2));
  if (q === 2) {
    return say(chatId, tx("s3", lang), [[
      { text: tx("sYes", lang), callback_data: `s:${hid}:3:yes` },
      { text: tx("sMaybe", lang), callback_data: `s:${hid}:3:maybe` },
      { text: tx("sNo", lang), callback_data: `s:${hid}:3:no` },
    ]]);
  }
  return say(chatId, tx("sThanks", lang));
}

/** remember the person's Telegram language for later messages, and follow a changed @username */
async function seen(from?: From & { first_name?: string; last_name?: string }) {
  if (!from?.id) return;
  const uname = from.username?.toLowerCase() ?? null;
  const { data: before } = await db.from("tg_seen").select("username").eq("tg_id", from.id).maybeSingle();
  await db.from("tg_seen").upsert({
    tg_id: from.id, lang: from.language_code ?? null, username: uname, at: new Date().toISOString(),
    name: [from.first_name, from.last_name].filter(Boolean).join(" ").trim() || null, blocked_at: null,
  });
  // the person changed their @username: their account link and team rows follow (migration 0017)
  const prev = before?.username ?? null;
  if (uname && prev !== uname) {
    const { error } = await db.rpc("tg_rename", { tgid: from.id, old_name: prev, new_name: uname });
    if (error) console.error("tg_rename", error.message);
  }
}

/* ---------- entry ---------- */

/** the signed-in site user behind a request, or null */
async function siteUser(req: Request) {
  const jwt = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!jwt) return null;
  const { data } = await db.auth.getUser(jwt);
  return data.user ?? null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (!TOKEN) return json({ error: "TELEGRAM_BOT_TOKEN is not set" }, 500);
  await ensureSetup();
  if (req.method === "GET") {
    const sent = await flush(50);
    return json({ ...(await health()), queueSent: sent });
  }

  const telegramSecret = req.headers.get("x-telegram-bot-api-secret-token");

  // ---------- from Telegram ----------
  if (telegramSecret !== null) {
    if (telegramSecret !== (await webhookSecret())) return new Response("forbidden", { status: 403 });
    const u = await req.json().catch(() => ({}));
    try {
      await seen(u.message?.from ?? u.callback_query?.from);
      const msg = u.message;
      if (msg?.chat?.type === "private" && typeof msg.text === "string") {
        const text = msg.text.trim();
        const arg = text.startsWith("/start") ? (text.split(/\s+/)[1] ?? "") : "";
        if (arg.startsWith("l_")) await loginAsk(arg.slice(2), msg.from, msg.chat.id);
        else if (arg.startsWith("r_")) await friendCame(arg.slice(2), msg.from, msg.chat.id);
        else if (arg.startsWith("t_")) await confirmMember(arg.slice(2), msg.from, msg.chat.id);
        else if (arg) await linkAccount(arg, msg.from, msg.chat.id);
        else if (text.startsWith("/invite")) await showInvite(msg.from, msg.chat.id);
        else if (text.startsWith("/status")) await showStatus(msg.from, msg.chat.id);
        else if (text.startsWith("/pass")) await showPass(msg.from, msg.chat.id);
        else if (text.startsWith("/channel")) await channelAsk(msg.from, msg.chat.id, true);
        else {
          const lang = pickLang(msg.from?.language_code);
          await say(msg.chat.id, hello(lang, msg.from), menu(lang));
          // and right away where the person stands, if they are in a team
          await showStatus(msg.from, msg.chat.id);
          // then the channel: everyone is asked to subscribe, and can check it with a button
          await channelAsk(msg.from, msg.chat.id, false);
        }
      }
      // the bot was added to, removed from or changed in a channel or group: keep the list (migration 0020)
      const mc = u.my_chat_member;
      if (mc?.chat?.type === "private" && mc.from?.id) {
        const st = mc.new_chat_member?.status;
        await db.from("tg_seen").update({ blocked_at: st === "kicked" ? new Date().toISOString() : null }).eq("tg_id", mc.from.id);
      }
      if (mc?.chat?.id && mc.chat.type !== "private") {
        await db.from("bot_chats").upsert({
          chat_id: mc.chat.id, title: mc.chat.title ?? "", username: mc.chat.username ?? null,
          type: mc.chat.type ?? "", status: mc.new_chat_member?.status ?? "", at: new Date().toISOString(),
        });
      }
      const cb = u.callback_query;
      if (cb?.data) {
        await tg("answerCallbackQuery", { callback_query_id: cb.id });
        const [kind, code, q, val] = String(cb.data).split(":");
        if (kind === "s") await surveyAnswer(code, Number(q), val, cb.from, cb.message.chat.id);
        if (kind === "lc") await loginConfirm(code, cb.from, cb.message.chat.id);
        if (kind === "r") await friendCame(code, cb.from, cb.message.chat.id);
        if (kind === "inv") await showInvite(cb.from, cb.message.chat.id);
        if (kind === "pass") await showPass(cb.from, cb.message.chat.id);
        if (kind === "st") await showStatus(cb.from, cb.message.chat.id);
        if (kind === "ch") await channelAsk(cb.from, cb.message.chat.id, true);
        if (kind === "t") await confirmMember(code, cb.from, cb.message.chat.id);
        if (kind === "m") await merge("ask", code, cb.from, cb.message.chat.id);
        if (kind === "my") await merge("yes", code, cb.from, cb.message.chat.id);
        if (kind === "mn") await merge("no", code, cb.from, cb.message.chat.id);
      }
    } catch (e) {
      console.error(e);
    }
    // always 200, or Telegram keeps resending the same update
    return new Response("ok");
  }

  // ---------- from the database: send the queue ----------
  if (req.headers.get("x-lumora-outbox") !== null) {
    if (!(await outboxSecretOk(req))) return new Response("forbidden", { status: 403 });
    return json({ sent: await flush() });
  }

  // ---------- from the site ----------
  const body0 = await req.clone().json().catch(() => ({}));
  if (body0.action === "login_start") return json(await loginStart());
  if (body0.action === "login_poll") return json(await loginPoll(String(body0.id ?? ""), String(body0.secret ?? "")));
  if (body0.action === "webapp_login") return json(await webappLogin(String(body0.initData ?? "")));
  if (body0.action === "judge_login") return json(await judgeLogin(String(body0.token ?? "")));

  const user = await siteUser(req);
  if (!user) return json({ error: "signInFirst" }, 401);
  const body = await req.json().catch(() => ({}));

  if (body.action === "recheck") {
    const { data: link } = await db.from("tg_links").select("tg_id").eq("user_id", user.id).maybeSingle();
    if (!link) return json({ status: "no_link" });
    const ok = await inChannel(link.tg_id);
    if (ok === null) return json({ status: "broken" });
    await db.from("profiles").update({ channel_ok_at: ok ? new Date().toISOString() : null }).eq("id", user.id);
    return json({ status: ok ? "member" : "not_member" });
  }

  const { data: p } = await db.from("profiles").select("kind, level").eq("id", user.id).maybeSingle();
  if (p?.kind !== "admin" || p.level === "volunteer" || p.level === "judge") return json({ error: "notAdmin" }, 403);

  if (body.action === "request_confirm" && typeof body.hid === "string") {
    return json(await requestConfirm(body.hid));
  }

  if (body.action === "setup") {
    const hook = await tg("setWebhook", {
      url: `${PROJECT_URL}/functions/v1/tg-bot`,
      secret_token: await webhookSecret(),
      allowed_updates: ["message", "callback_query", "my_chat_member"],
      drop_pending_updates: true,
    });
    const me = await tg("getMe", {});
    const admin = me.ok ? await tg("getChatMember", { chat_id: CHANNEL, user_id: me.result.id }) : { ok: false, description: me.description };
    return json({
      webhook: hook.ok ? "set" : hook.description,
      bot: me.ok ? `@${me.result.username}` : me.description,
      botInChannel: admin.ok ? admin.result.status : admin.description,
    });
  }

  return json({ error: "unknown action" }, 400);
});
