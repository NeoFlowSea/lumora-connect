/* Strings for the "profile" area: onboarding, the own profile page, verification, and option labels.
   Option labels (city.*, language.*, avail.*, role.*, size.*, benefit.*) are keyed by the
   stored English value; English falls back to the value itself, so only ru and uz list them. */
export const profile = {
  en: {
    "page.title": "Your profile",

    "sec.about": "About you",
    "sec.history": "Competition history",
    "sec.historyText": "Results are added by Lumora organizers after each event.",
    "sec.account": "Account",

    "field.name": "Full name",
    "field.track": "Main track",
    "field.city": "City",
    "field.age": "Age",
    "field.realNameHint": "Your real first and last name, not a nickname. The jury sees it.",
    "field.institution": "School, college or university",
    "field.github": "GitHub",
    "field.portfolio": "Portfolio",
    "field.telegram": "Telegram or phone",

    "photo.add": "Add a photo",
    "photo.addLogo": "Add a logo",
    "photo.hint": "JPG or PNG. We resize it to 512 px, so any photo works.",
    "file.notImage": "This file is not an image. Choose a JPG or PNG.",
    "file.tooBig": "This image is too detailed to store. Try another one.",

    "tags.placeholder": "Type and press Enter",
    "tags.suggested": "Suggested:",
    "tags.remove": "Remove {v}",

    "city.choose": "Choose a city",
    "city.other": "Other",
    "city.otherPlaceholder": "Your city or district",

    "list.done": "Done",

    "save.region": "Unsaved changes",
    "save.unsaved": "You have unsaved changes",
    "save.discard": "Discard",
    "save.saved": "Profile saved",

    "history.emptyTitle": "No events yet",
    "history.empty": "Register a team for a Lumora case competition. Places and nominations appear here after the event.",
    "history.find": "See events",
    "history.badges": "Results",
    "history.teams": "Teams",
    "history.team": "team {team}",

    "account.email": "Email",
    "account.type": "Account type",
    "account.since": "Member since",
    "account.talent": "Student",
    "account.company": "Company",
    "account.organization": "Organization",
    "account.changePassword": "Change password",
    "account.current": "Current password",
    "account.updatePassword": "Update password",
    "account.passwordChanged": "Password changed",

  } as Record<string, string>,

  ru: {
    "page.title": "Ваш профиль",

    "sec.about": "О вас",
    "sec.history": "История чемпионатов",
    "sec.historyText": "Результаты добавляют организаторы Lumora после каждого события.",
    "sec.account": "Аккаунт",

    "field.name": "Имя и фамилия",
    "field.track": "Основное направление",
    "field.city": "Город",
    "field.age": "Возраст",
    "field.realNameHint": "Настоящие имя и фамилия, не никнейм. Их видит жюри.",
    "field.institution": "Школа, колледж или университет",
    "field.github": "GitHub",
    "field.portfolio": "Портфолио",
    "field.telegram": "Telegram или телефон",

    "photo.add": "Добавить фото",
    "photo.addLogo": "Добавить логотип",
    "photo.hint": "JPG или PNG. Мы уменьшим его до 512 px, подойдёт любое фото.",
    "file.notImage": "Это не изображение. Выберите JPG или PNG.",
    "file.tooBig": "Изображение слишком детальное для хранения. Попробуйте другое.",

    "tags.placeholder": "Введите и нажмите Enter",
    "tags.suggested": "Подсказки:",
    "tags.remove": "Убрать {v}",

    "city.choose": "Выберите город",
    "city.other": "Другой",
    "city.otherPlaceholder": "Ваш город или район",

    "list.done": "Готово",

    "save.region": "Несохранённые изменения",
    "save.unsaved": "Есть несохранённые изменения",
    "save.discard": "Отменить",
    "save.saved": "Профиль сохранён",

    "history.emptyTitle": "Событий пока нет",
    "history.empty": "Зарегистрируйте команду на кейс-чемпионат Lumora. Места и номинации появятся здесь после события.",
    "history.find": "Смотреть события",
    "history.badges": "Результаты",
    "history.teams": "Команды",
    "history.team": "команда {team}",

    "account.email": "Эл. почта",
    "account.type": "Тип аккаунта",
    "account.since": "С нами с",
    "account.talent": "Студент",
    "account.company": "Компания",
    "account.organization": "Организация",
    "account.changePassword": "Сменить пароль",
    "account.current": "Текущий пароль",
    "account.updatePassword": "Обновить пароль",
    "account.passwordChanged": "Пароль изменён",

    "city.Tashkent": "Ташкент",
    "city.Samarkand": "Самарканд",
    "city.Bukhara": "Бухара",
    "city.Fergana": "Фергана",
    "city.Andijan": "Андижан",
    "city.Namangan": "Наманган",
    "city.Nukus": "Нукус",
    "city.Karshi": "Карши",
    "city.Termez": "Термез",
    "city.Jizzakh": "Джизак",
    "city.Guliston": "Гулистан",
    "city.Navoi": "Навои",
    "city.Urgench": "Ургенч",
    "city.Chirchiq": "Чирчик",
    "city.Angren": "Ангрен",

  } as Record<string, string>,

  uz: {
    "page.title": "Profilingiz",

    "sec.about": "Siz haqingizda",
    "sec.history": "Musobaqalar tarixi",
    "sec.historyText": "Natijalarni har bir tadbirdan keyin Lumora tashkilotchilari qo'shadi.",
    "sec.account": "Akkaunt",

    "field.name": "Ism va familiya",
    "field.track": "Asosiy yo'nalish",
    "field.city": "Shahar",
    "field.age": "Yosh",
    "field.realNameHint": "Taxallus emas, haqiqiy ism va familiyangiz. Ularni hakamlar ko'radi.",
    "field.institution": "Maktab, kollej yoki universitet",
    "field.github": "GitHub",
    "field.portfolio": "Portfolio",
    "field.telegram": "Telegram yoki telefon",

    "photo.add": "Rasm qo'shish",
    "photo.addLogo": "Logotip qo'shish",
    "photo.hint": "JPG yoki PNG. Biz uni 512 px gacha kichraytiramiz, istalgan rasm mos keladi.",
    "file.notImage": "Bu fayl rasm emas. JPG yoki PNG tanlang.",
    "file.tooBig": "Rasm saqlash uchun juda batafsil. Boshqasini sinab ko'ring.",

    "tags.placeholder": "Yozing va Enter bosing",
    "tags.suggested": "Takliflar:",
    "tags.remove": "{v} ni olib tashlash",

    "city.choose": "Shaharni tanlang",
    "city.other": "Boshqa",
    "city.otherPlaceholder": "Shahringiz yoki tumaningiz",

    "list.done": "Tayyor",

    "save.region": "Saqlanmagan o'zgarishlar",
    "save.unsaved": "Saqlanmagan o'zgarishlar bor",
    "save.discard": "Bekor qilish",
    "save.saved": "Profil saqlandi",

    "history.emptyTitle": "Hozircha tadbirlar yo'q",
    "history.empty": "Lumora keys musobaqasiga jamoa ro'yxatdan o'tkazing. O'rinlar va nominatsiyalar tadbirdan keyin shu yerda chiqadi.",
    "history.find": "Tadbirlarni ko'rish",
    "history.badges": "Natijalar",
    "history.teams": "Jamoalar",
    "history.team": "{team} jamoasi",

    "account.email": "Elektron pochta",
    "account.type": "Akkaunt turi",
    "account.since": "Ro'yxatdan o'tgan sana",
    "account.talent": "Talaba",
    "account.company": "Kompaniya",
    "account.organization": "Tashkilot",
    "account.changePassword": "Parolni o'zgartirish",
    "account.current": "Joriy parol",
    "account.updatePassword": "Parolni yangilash",
    "account.passwordChanged": "Parol o'zgartirildi",

    "city.Tashkent": "Toshkent",
    "city.Samarkand": "Samarqand",
    "city.Bukhara": "Buxoro",
    "city.Fergana": "Farg'ona",
    "city.Andijan": "Andijon",
    "city.Namangan": "Namangan",
    "city.Nukus": "Nukus",
    "city.Karshi": "Qarshi",
    "city.Termez": "Termiz",
    "city.Jizzakh": "Jizzax",
    "city.Guliston": "Guliston",
    "city.Navoi": "Navoiy",
    "city.Urgench": "Urganch",
    "city.Chirchiq": "Chirchiq",
    "city.Angren": "Angren",

  } as Record<string, string>,
};
