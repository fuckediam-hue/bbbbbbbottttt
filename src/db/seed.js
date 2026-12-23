export const DEFAULT_PRODUCTS = [
  {
    id: 'FERT-NPK-25',
    name: 'NPK 16-16-16 Murakkab O‘g‘it',
    name_ru: 'NPK 16-16-16 Комплексное удобрение',
    category: 'fertilizer',
    mode: 'sale',
    pack: '25 kg',
    price: 420000,
    deposit: 0,
    stock: 48,
    unit: 'qop',
    image: 'https://images.unsplash.com/photo-1625246333195-78d9c38ad449?auto=format&fit=crop&w=900&q=80',
    description: 'Asosiy oziqlantirish uchun muvozanatli azot, fosfor va kaliy granulalari.',
    description_ru: 'Сбалансированные гранулы азота, фосфора и калия для основного питания.'
  },
  {
    id: 'FERT-UREA-50',
    name: 'Karbamid (Mochevina) 46% Azot',
    name_ru: 'Карбамид (Мочевина) 46% Азот',
    category: 'fertilizer',
    mode: 'sale',
    pack: '50 kg',
    price: 385000,
    deposit: 0,
    stock: 60,
    unit: 'qop',
    image: 'https://images.unsplash.com/photo-1500937386664-56d1dfef3854?auto=format&fit=crop&w=900&q=80',
    description: 'Vegetatsiya davrida tez o‘zlashtiriluvchi yuqori konsentratsiyali azotli o‘g‘it.',
    description_ru: 'Высококонцентрированное азотное удобрение для быстрой подкормки.'
  },
  {
    id: 'FERT-AMMO-50',
    name: 'Ammofos 12-52',
    name_ru: 'Аммофос 12-52',
    category: 'fertilizer',
    mode: 'sale',
    pack: '50 kg',
    price: 540000,
    deposit: 0,
    stock: 32,
    unit: 'qop',
    image: 'https://images.unsplash.com/photo-1464226184884-fa280b87c399?auto=format&fit=crop&w=900&q=80',
    description: 'Ildiz tizimini mustahkamlash va gullashni kuchaytirish uchun fosforli o‘g‘it.',
    description_ru: 'Фосфорное удобрение для укрепления корневой системы и цветения.'
  },
  {
    id: 'CHEM-FUNG-1L',
    name: 'Fungitsid Pro-Shield 1L',
    name_ru: 'Фунгицид Pro-Shield 1л',
    category: 'pesticide',
    mode: 'sale',
    pack: '1 L',
    price: 195000,
    deposit: 0,
    stock: 30,
    unit: 'flakon',
    image: 'https://images.unsplash.com/photo-1589923188900-85dae523342b?auto=format&fit=crop&w=900&q=80',
    description: 'Zamburug‘li kasalliklarga (un-shudring, fitoftora) qarshi tizimli himoya.',
    description_ru: 'Системная защита от грибковых заболеваний (мучнистая роса, фитофтора).'
  },
  {
    id: 'CHEM-INSE-500',
    name: 'Insektitsid BioGuard 500ml',
    name_ru: 'Инсектицид BioGuard 500мл',
    category: 'pesticide',
    mode: 'sale',
    pack: '500 ml',
    price: 145000,
    deposit: 0,
    stock: 44,
    unit: 'flakon',
    image: 'https://images.unsplash.com/photo-1592841200221-a6898f307baa?auto=format&fit=crop&w=900&q=80',
    description: 'Shira, o‘rgimchakkana va boshqa zararkunandalarga qarshi samarali vosita.',
    description_ru: 'Эффективное средство против тли, паутинного клеща и вредителей.'
  },
  {
    id: 'CHEM-HERB-1L',
    name: 'Gerbitsid AgroClean 1L',
    name_ru: 'Гербицид AgroClean 1л',
    category: 'pesticide',
    mode: 'sale',
    pack: '1 L',
    price: 165000,
    deposit: 0,
    stock: 25,
    unit: 'flakon',
    image: 'https://images.unsplash.com/photo-1416879595882-3373a0480b5b?auto=format&fit=crop&w=900&q=80',
    description: 'Begona o‘tlarga qarshi keng ta’sir doiradagi himoya preparati.',
    description_ru: 'Препарат широкого спектра действия против сорняков.'
  },
  {
    id: 'RENT-MOTO-01',
    name: 'Motoblok 9 l.s. (Ijara)',
    name_ru: 'Мотоблок 9 л.с. (Аренда)',
    category: 'equipment_rent',
    mode: 'rent',
    pack: 'kunlik',
    price: 180000,
    deposit: 1000000,
    stock: 4,
    unit: 'kun',
    image: 'https://images.unsplash.com/photo-1592982537447-7440770cbfc9?auto=format&fit=crop&w=900&q=80',
    description: 'Yer haydash va kultivatsiya uchun og‘ir sinf motobloki. Freza bilan birga.',
    description_ru: 'Тяжёлый мотоблок для вспашки и культивации. В комплекте с фрезой.'
  },
  {
    id: 'RENT-SPRAY-02',
    name: 'Motorli purkagich 20L (Ijara)',
    name_ru: 'Моторный опрыскиватель 20л (Аренда)',
    category: 'equipment_rent',
    mode: 'rent',
    pack: 'kunlik',
    price: 90000,
    deposit: 400000,
    stock: 6,
    unit: 'kun',
    image: 'https://images.unsplash.com/photo-1574943320219-553eb213f72d?auto=format&fit=crop&w=900&q=80',
    description: 'Bog‘ va issiqxonalarga dori sepish uchun yuqori bosimli benzinli purkagich.',
    description_ru: 'Бензиновый опрыскиватель высокого давления для садов и теплиц.'
  },
  {
    id: 'RENT-PUMP-03',
    name: 'Suv nasosi (Motopompa) 80mm',
    name_ru: 'Мотопомпа (водяной насос) 80мм',
    category: 'equipment_rent',
    mode: 'rent',
    pack: 'kunlik',
    price: 130000,
    deposit: 600000,
    stock: 3,
    unit: 'kun',
    image: 'https://images.unsplash.com/photo-1560493676-04071c5f467b?auto=format&fit=crop&w=900&q=80',
    description: 'Ekin maydonlarini tezkor sug‘orish uchun yuqori unumdor motopompa.',
    description_ru: 'Высокопроизводительная мотопомпа для быстрого полива участков.'
  }
];

export const DEFAULT_LAYOUT = {
  version: 1,
  status: 'published',
  heroTitle: 'NamunAgro — O‘g‘it, Dori va Texnika Ijarasi',
  heroTitleRu: 'NamunAgro — Удобрения, СЗР и аренда техники',
  heroSubtitle: 'Zaxmatkash dehqonlar bilan! Sifatli agro-mahsulotlar va qulay texnika ijarasi.',
  heroSubtitleRu: 'Вместе с трудолюбивыми дехканами! Качественная агропродукция и аренда техники.',
  bannerText: '🎁 Telegram + Instagram obunachilariga 2% chegirma (garovdan tashqari)!',
  bannerTextRu: '🎁 Подписчикам Telegram + Instagram скидка 2% (кроме залога)!',
  sections: [
    { id: 'hero', type: 'hero', enabled: true, title: 'NamunAgro — Zaxmatkash dehqonlar bilan' },
    { id: 'discount', type: 'discount', enabled: true, title: '2% Obuna chegirmasi' },
    { id: 'catalog', type: 'catalog', enabled: true, title: 'Katalog va Texnika Ijarasi' },
    { id: 'agronom', type: 'agronom', enabled: true, title: 'Agronom maslahati' }
  ]
};

export const DEFAULT_RENTAL_TERMS = {
  uz: `🚜 *NamunAgro texnika ijarasi shartlari*

1. Ijara muddati minimal *1 kun* (24 soat).
2. Texnikani olishda shaxsni tasdiqlovchi hujjat (pasport/ID) nusxasi va *garov (depozit)* talab qilinadi.
3. Garov summasi texnika soz holda qaytarilganda *100% qaytariladi*.
4. *2% chegirma* faqat ijara kunlik narxi va mahsulotlar summasiga qo‘llaniladi — garovga chegirma yo‘q.
5. Yoqilg‘i va kundalik parvarish ijarachi zimmasida.
6. Texnik nosozlik yuz berganda darhol +998 95 141 29 20 raqamiga xabar bering.`,
  ru: `🚜 *Условия аренды техники NamunAgro*

1. Минимальный срок аренды — *1 день* (24 часа).
2. При получении техники требуется копия документа (паспорт/ID) и *залог (депозит)*.
3. Залог возвращается на *100%* при возврате исправной техники.
4. *Скидка 2%* действует только на стоимость товаров и аренды — на залог скидка не распространяется.
5. Топливо и ежедневный уход за счёт арендатора.
6. При неисправности немедленно звоните: +998 95 141 29 20.`
};
