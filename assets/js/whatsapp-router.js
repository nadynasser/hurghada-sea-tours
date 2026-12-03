/**
 * Hurghada Sea Tours - Dynamic Multi-Language WhatsApp Routing Engine
 * Implements strict hierarchical routing rules:
 * 1. Single-number mode fallback
 * 2. Multi-number language-based routing
 * 3. Default fallback for unassigned languages
 * 4. Product-specific overrides (e.g. VIP Charters)
 * 5. Safe fallback for disabled or invalid numbers
 * 6. Dynamic updating on language switch
 * 7. Context-aware pre-filled localized messages with tour & booking details
 */

(function (window, document) {
  'use strict';

  // Tour catalog mapping with localized names, pricing, and details
  const TOUR_CATALOG = {
    'orange-bay': {
      productId: 'orange-bay',
      price: '€30',
      names: {
        en: 'Orange Bay Island & Snorkeling Boat Cruise',
        de: 'Orange Bay Insel & Schnorchelausflug',
        ru: 'Остров Оранж Бей и снорклинг',
        pl: 'Wyspa Orange Bay & Snorkeling',
        ar: 'جزيرة أورانج باي وسنوركلينج اليخت'
      }
    },
    'hula-hula': {
      productId: 'hula-hula',
      price: '€32',
      names: {
        en: 'Hula Hula Island & Snorkeling Cruise',
        de: 'Hula Hula Insel & Schnorchelausflug',
        ru: 'Остров Хула Хула и снорклинг',
        pl: 'Wyspa Hula Hula & Snorkeling',
        ar: 'رحلة جزيرة هولا هولا وسنوركلينج'
      }
    },
    'dolphin-house': {
      productId: 'dolphin-house',
      price: '€25',
      names: {
        en: 'Dolphin House Swimming & Snorkeling Adventure',
        de: 'Dolphin House Schwimmen & Schnorcheln',
        ru: 'Дом Дельфинов: плавание и снорклинг',
        pl: 'Dolphin House: Pływanie z delfinami',
        ar: 'مغامرة بيت الدلافين والسباحة المفتوحة'
      }
    },
    'snorkeling-coral-reef': {
      productId: 'snorkeling-coral-reef',
      price: '€35',
      names: {
        en: 'Living Coral Reef Snorkeling & Marine Sanctuary',
        de: 'Korallenriff & Meeres-Schutzgebiet Schnorcheln',
        ru: 'Коралловые рифы и заповедник: снорклинг',
        pl: 'Rafy koralowe & Park Narodowy: Snorkeling',
        ar: 'سنوركلينج المحميات والشعاب المرجانية'
      }
    },
    'semi-submarine': {
      productId: 'semi-submarine',
      price: '€20',
      names: {
        en: 'Semi-Submarine Underwater Observatory Tour',
        de: 'Semi-U-Boot Unterwasser-Observatorium',
        ru: 'Полуподводная лодка (Батискаф)',
        pl: 'Łódź podwodna (Semi-Submarine)',
        ar: 'المرصد البحري والغواصة (سيمي سبمارين)'
      }
    },
    'private-yacht': {
      productId: 'private-yacht',
      price: '€150',
      names: {
        en: 'VIP Private Yacht & Speedboat Charter',
        de: 'VIP Private Yacht & Schnellboot Charter',
        ru: 'Индивидуальная аренда яхт и катеров VIP',
        pl: 'Prywatny jacht i rejsy na wyłączność VIP',
        ar: 'تأجير اليخوت واللانشات السريعة الخاصة VIP'
      }
    },
    'scuba-diving': {
      productId: 'scuba-diving',
      price: '€45',
      names: {
        en: 'Scuba Diving & Intro Dive Day Trip',
        de: 'Tauchausflug & Schnuppertauchen Rotes Meer',
        ru: 'Дайвинг в Хургаде: погружения с инструктором',
        pl: 'Nurkowanie w Hurghadzie: Rejs i nurkowanie z instruktorem',
        ar: 'رحلة الغوص بالأسطوانات للمبتدئين والمحترفين'
      }
    },
    'paradise-island': {
      productId: 'paradise-island',
      price: '€35',
      names: {
        en: 'Paradise Island VIP Cruise & Snorkeling',
        de: 'Paradise Island VIP Schiffsausflug & Schnorcheln',
        ru: 'Остров Парадайз VIP и снорклинг на яхте',
        pl: 'Rejs na Wyspę Paradise VIP & Snorkeling',
        ar: 'رحلة جزيرة بارادايس VIP وسنوركلينج اليخت'
      }
    },
    'private-speedboat': {
      productId: 'private-speedboat',
      price: '€130',
      names: {
        en: 'Private Speedboat Adventure (Dolphins & Islands)',
        de: 'Privates Schnellboot Abenteuer (Delfine & Inseln)',
        ru: 'Индивидуальный скоростной катер (Дельфины и острова)',
        pl: 'Prywatna motorówka (Delfiny i rajskie wyspy)',
        ar: 'رحلة اللنش السريع الخاص (الدلافين والجزر)'
      }
    },
    'mahmya-island': {
      productId: 'mahmya-island',
      price: '€95',
      names: {
        en: 'Mahmya Island Eco-Luxury Day Trip',
        de: 'Mahmya Island Luxus-Ökoausflug',
        ru: 'Остров Махмея VIP эко-отдых и снорклинг',
        pl: 'Wyspa Mahmya: Luksusowy rejs ekologiczny',
        ar: 'رحلة جزيرة المحمية الفاخرة والاسترخاء VIP'
      }
    },
    'parasailing-water-sports': {
      productId: 'parasailing-water-sports',
      price: '€28',
      names: {
        en: 'Parasailing & Red Sea Water Sports Combo',
        de: 'Parasailing & Wassersport-Kombi Rotes Meer',
        ru: 'Парасейлинг (парашют) и водные развлечения',
        pl: 'Parasailing (spadochron za motorówką) i sporty wodne',
        ar: 'باقة الألعاب المائية والبراشوت الطائر (باراسيلينج)'
      }
    },
    'sindbad-submarine': {
      productId: 'sindbad-submarine',
      price: '€40',
      names: {
        en: 'Sindbad Submarine Underwater Adventure (25m Depth)',
        de: 'Sindbad U-Boot 25m Tiefe Unterwasser-Abenteuer',
        ru: 'Настоящая подводная лодка Синдбад (глубина 25м)',
        pl: 'Prawdziwa łódź podwodna Sindbad (25m głębokości)',
        ar: 'غواصة السندباد الحقيقية (عمق 25 متراً تحت البحر)'
      }
    },
    'fishing-trip': {
      productId: 'fishing-trip',
      price: '€45',
      names: {
        en: 'Red Sea Deep Sea Fishing Boat Trip',
        de: 'Hochseeangeln im Roten Meer Bootsausflug',
        ru: 'Морская рыбалка в Красном море на катере',
        pl: 'Wyprawa na ryby: Wędkarstwo morskie w Hurghadzie',
        ar: 'رحلة صيد الأسماك في البحر الأحمر باليخت'
      }
    },
    'sunset-dinner-cruise': {
      productId: 'sunset-dinner-cruise',
      price: '€50',
      names: {
        en: 'Romantic Sunset Cruise & Seafood Dinner',
        de: 'Romantischer Sonnenuntergang-Rejs & Meeresfrüchte-Dinner',
        ru: 'Романтический круиз на закате с ужином из морепродуктов',
        pl: 'Romantyczny rejs o zachodzie słońca z kolacją rybną',
        ar: 'رحلة يخت الغروب الرومانسية مع عشاء مأكولات بحرية'
      }
    },
    'eden-island': {
      productId: 'eden-island',
      price: '€42',
      names: {
        en: 'Eden Island Boutique Beach & Snorkeling Cruise',
        de: 'Eden Island Boutique-Strand & Schnorcheln',
        ru: 'Остров Эден: бутик-пляж и снорклинг',
        pl: 'Wyspa Eden: Ekskluzywna plaża i snorkeling',
        ar: 'رحلة جزيرة إيدن أيلاند وسنوركلينج اليخت'
      }
    },
    'utopia-island': {
      productId: 'utopia-island',
      price: '€38',
      names: {
        en: 'Utopia Island & Glass Boat Safaga Cruise',
        de: 'Utopia Insel & Glasbodenboot Safaga Ausflug',
        ru: 'Остров Утопия и коралловые рифы Сафаги',
        pl: 'Wyspa Utopia & Rejs łodzią ze szklanym dnem Safaga',
        ar: 'رحلة جزيرة يوتوبيا والشعاب المرجانية بسفاجا'
      }
    },
    'horse-riding-beach': {
      productId: 'horse-riding-beach',
      price: '€35',
      names: {
        en: 'Beach Horseback Riding & Swimming with Horses',
        de: 'Strandreiten & Schwimmen mit Pferden im Meer',
        ru: 'Верховая езда по пляжу и купание с лошадьми в море',
        pl: 'Jazda konna na plaży i pływanie z końmi w morzu',
        ar: 'ركوب الخيل على الشاطئ والسباحة بالخيول في البحر'
      }
    }
  };
  TOUR_CATALOG['coral-reef'] = TOUR_CATALOG['snorkeling-coral-reef'];
  TOUR_CATALOG['private-charter'] = TOUR_CATALOG['private-yacht'];

  // Hardcoded fallback settings with current WhatsApp number
  const DEFAULT_FALLBACK_SETTINGS = {
    version: 2,
    defaultNumber: "201091705805",
    numbers: [
      { id: "main", number: "201091705805", label: "Hurghada Central Dispatch & Bookings", enabled: true },
      { id: "de_rep", number: "201091705805", label: "German Guest Relations", enabled: true },
      { id: "ru_rep", number: "201091705805", label: "Russian Support Desk", enabled: true },
      { id: "pl_rep", number: "201091705805", label: "Polish Customer Desk", enabled: true },
      { id: "ar_rep", number: "201091705805", label: "Arabic & Local Operations", enabled: true },
      { id: "vip_charter", number: "201091705805", label: "VIP Yacht & Private Charter Specialist", enabled: true }
    ],
    languageRouting: {
      en: "main",
      de: "de_rep",
      ru: "ru_rep",
      pl: "pl_rep",
      ar: "ar_rep"
    },
    productRouting: {
      "private-yacht": "vip_charter",
      "orange-bay": null,
      "hula-hula": null,
      "dolphin-house": null,
      "snorkeling-coral-reef": null,
      "semi-submarine": null,
      "scuba-diving": null,
      "paradise-island": null,
      "private-speedboat": "vip_charter",
      "mahmya-island": "vip_charter",
      "parasailing-water-sports": null,
      "sindbad-submarine": null,
      "fishing-trip": null,
      "sunset-dinner-cruise": "vip_charter",
      "eden-island": null,
      "utopia-island": null,
      "horse-riding-beach": null
    },
    messageTemplates: {
      en: {
        general: "Hi Hurghada Sea Tours! I would like to inquire about booking a sea excursion.",
        product: "Hi Hurghada Sea Tours! I would like to inquire about booking the \"{productName}\" ({productPrice}). Please check availability for my dates. We need hotel pickup in Hurghada."
      },
      de: {
        general: "Hallo Hurghada Sea Tours! Ich möchte mich über Bootsausflüge im Roten Meer informieren.",
        product: "Hallo Hurghada Sea Tours! Ich interessiere mich für den Ausflug \"{productName}\" ({productPrice}). Bitte prüfen Sie die Verfügbarkeit für unsere Reisedaten. Hotelabholung in Hurghada erwünscht."
      },
      ru: {
        general: "Здравствуйте, Hurghada Sea Tours! Я хочу узнать о морских экскурсиях в Хургаде.",
        product: "Здравствуйте, Hurghada Sea Tours! Я хочу забронировать экскурсию \"{productName}\" ({productPrice}). Пожалуйста, проверьте наличие мест на наши даты. Нужен трансфер из отеля."
      },
      pl: {
        general: "Cześć Hurghada Sea Tours! Chciałbym zapytać o rejsy morskie i wycieczki w Hurghadzie.",
        product: "Cześć Hurghada Sea Tours! Chciałbym zarezerwować wycieczkę \"{productName}\" ({productPrice}). Proszę o sprawdzenie dostępności na wybrane terminy. Potrzebny transfer z hotelu w Hurghadzie."
      },
      ar: {
        general: "مرحباً Hurghada Sea Tours! أود الاستفسار عن حجز رحلة بحرية في الغردقة.",
        product: "مرحباً Hurghada Sea Tours! أود حجز رحلة \"{productName}\" ({productPrice}). يرجى تأكيد الإتاحة لموعدنا مع خدمة التوصيل من الفندق."
      }
    }
  };

  const STORAGE_KEY = 'hst_whatsapp_settings';

  class WhatsAppRouter {
    constructor() {
      this.settings = this.loadLocalSettings() || DEFAULT_FALLBACK_SETTINGS;
      this.activeLanguage = this.detectLanguage();
      this.pageTour = this.detectPageTour();
      this.beginBookingSent = false;
      this.lastClickTs = 0;
      this.initAsyncFetch();
    }

    generateAttemptId(prefix = 'wa') {
      return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    }

    triggerBeginBooking(source = 'booking_form') {
      if (this.beginBookingSent) return;
      this.beginBookingSent = true;
      const productId = this.pageTour || 'general';
      const catalogItem = this.pageTour && TOUR_CATALOG[this.pageTour] ? TOUR_CATALOG[this.pageTour] : null;
      const productPrice = catalogItem ? catalogItem.price : null;
      const unitPrice = this.parseNumericPrice(productPrice);

      if (typeof window.gtag !== 'function') return;
      try {
        const payload = {
          event_id: this.generateAttemptId('beg'),
          product_id: productId,
          locale: this.activeLanguage || 'en',
          landing_page: window.location.pathname || '/',
          channel: 'booking_form',
          interaction_source: source,
          transport_type: 'beacon'
        };
        if (unitPrice !== null) {
          payload.value = Number(unitPrice.toFixed(2));
          payload.currency = 'EUR';
        }
        window.gtag('event', 'begin_booking', payload);
      } catch (_) {}
    }

    // Detect language from HTML lang attribute, URL path, or default to 'en'
    detectLanguage() {
      const htmlLang = (document.documentElement.lang || 'en').toLowerCase().substring(0, 2);
      if (['en', 'de', 'ru', 'pl', 'ar'].includes(htmlLang)) {
        return htmlLang;
      }
      const path = window.location.pathname.toLowerCase();
      if (path.includes('/de/') || path.endsWith('/de')) return 'de';
      if (path.includes('/ru/') || path.endsWith('/ru')) return 'ru';
      if (path.includes('/pl/') || path.endsWith('/pl')) return 'pl';
      if (path.includes('/ar/') || path.endsWith('/ar')) return 'ar';
      return 'en';
    }

    // Detect if the current page is a dedicated tour landing page
    detectPageTour() {
      const path = window.location.pathname.toLowerCase();
      if (path.includes('orange-bay')) return 'orange-bay';
      if (path.includes('hula-hula')) return 'hula-hula';
      if (path.includes('dolphin-house')) return 'dolphin-house';
      if (path.includes('snorkeling-coral-reef')) return 'snorkeling-coral-reef';
      if (path.includes('semi-submarine')) return 'semi-submarine';
      if (path.includes('private-yacht')) return 'private-yacht';
      return null;
    }

    setLanguage(lang) {
      if (['en', 'de', 'ru', 'pl', 'ar'].includes(lang)) {
        this.activeLanguage = lang;
        this.bindAllElements();
      }
    }

    loadLocalSettings() {
      try {
        const stored = localStorage.getItem(STORAGE_KEY);
        if (stored) {
          const parsed = JSON.parse(stored);
          // Auto-migrate if older cache has old phone number or outdated version
          if (parsed && (parsed.defaultNumber === '201008684777' || !parsed.version || parsed.version < 2)) {
            localStorage.removeItem(STORAGE_KEY);
            return null;
          }
          return parsed;
        }
      } catch (e) {
        console.warn('[WhatsAppRouter] LocalStorage read failed:', e);
      }
      return null;
    }

    saveSettings(newSettings) {
      this.settings = Object.assign({}, this.settings, newSettings, {
        version: Math.max(Number(newSettings && newSettings.version || 2), 2),
        updatedAt: (newSettings && newSettings.updatedAt) || new Date().toISOString()
      });
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.settings));
      } catch (e) {
        console.warn('[WhatsAppRouter] LocalStorage save failed:', e);
      }
      this.bindAllElements();
    }

    applyRemoteSettings(remoteSettings, forcePreferRemote = false) {
      if (!remoteSettings || !Array.isArray(remoteSettings.numbers) || remoteSettings.numbers.length === 0) {
        return false;
      }
      const hasLocal = Boolean(localStorage.getItem(STORAGE_KEY));
      const localVer = (this.settings && this.settings.version) || 0;
      const remoteVer = remoteSettings.version || 0;
      const localTs = (this.settings && this.settings.updatedAt) ? Date.parse(this.settings.updatedAt) : 0;
      const remoteTs = remoteSettings.updatedAt ? Date.parse(remoteSettings.updatedAt) : 0;

      if (!hasLocal || remoteVer > localVer || (forcePreferRemote && remoteTs >= localTs)) {
        this.settings = remoteSettings;
        this.bindAllElements();
        return true;
      }
      return false;
    }

    async initAsyncFetch() {
      const p = window.location.pathname.toLowerCase();
      let prefix = '';
      if (/\/(de|ru|pl|ar)\/tours\//.test(p)) {
        prefix = '../../';
      } else if (/\/(tours|articles|de|ru|pl|ar)(\/|$)/.test(p)) {
        prefix = '../';
      }
      const basePath = `${prefix}assets/data/whatsapp-settings.json`;

      // 1. Try live Cloudflare KV endpoint first when running over HTTP/HTTPS
      if (window.location.protocol.startsWith('http')) {
        try {
          const kvRes = await fetch('/api/whatsapp-settings', { cache: 'no-store' });
          if (kvRes.ok) {
            const payload = await kvRes.json();
            if (payload && payload.source === 'kv' && payload.settings) {
              this.applyRemoteSettings(payload.settings, true);
              return;
            }
          }
        } catch (e) {
          // Fall through to static JSON fallback
        }
      }

      // 2. Fallback to static repository JSON file
      try {
        const res = await fetch(basePath);
        if (res.ok) {
          const remoteSettings = await res.json();
          this.applyRemoteSettings(remoteSettings, false);
        }
      } catch (e) {
        // Fallback already loaded
      }
    }

    // Sanitize phone number to international WhatsApp format (digits only)
    cleanNumber(raw) {
      if (!raw) return '';
      return String(raw).replace(/[^0-9]/g, '');
    }

    isValidNumber(num) {
      const cleaned = this.cleanNumber(num);
      return cleaned.length >= 8 && cleaned.length <= 15;
    }

    /**
     * Resolves WhatsApp number according to the 7 strict rules:
     * @param {string|null} productId
     * @param {string|null} lang
     * @returns {string} Sanitized WhatsApp phone number
     */
    resolveNumber(productId = null, lang = null) {
      const currentLang = lang || this.activeLanguage || 'en';
      const activeNumbers = (this.settings.numbers || []).filter(n => n.enabled && this.isValidNumber(n.number));

      // Rule 1: If only one valid enabled number is configured, use it for all languages and products
      if (activeNumbers.length === 1) {
        return this.cleanNumber(activeNumbers[0].number);
      }

      // Rule 4: If product has a specific number configured, check it first
      if (productId && this.settings.productRouting && this.settings.productRouting[productId]) {
        const productNumId = this.settings.productRouting[productId];
        const productObj = this.settings.numbers.find(n => n.id === productNumId);
        // Rule 5: If assigned number is valid and enabled, use it
        if (productObj && productObj.enabled && this.isValidNumber(productObj.number)) {
          return this.cleanNumber(productObj.number);
        }
      }

      // Rule 2: If language has an assigned number, use it
      if (currentLang && this.settings.languageRouting && this.settings.languageRouting[currentLang]) {
        const langNumId = this.settings.languageRouting[currentLang];
        const langObj = this.settings.numbers.find(n => n.id === langNumId);
        // Rule 5: Validate number is enabled & valid
        if (langObj && langObj.enabled && this.isValidNumber(langObj.number)) {
          return this.cleanNumber(langObj.number);
        }
      }

      // Rule 3 & Rule 5 fallback: Primary default number
      const defaultObj = this.settings.numbers.find(n => n.id === 'main' || n.number === this.settings.defaultNumber);
      if (defaultObj && defaultObj.enabled && this.isValidNumber(defaultObj.number)) {
        return this.cleanNumber(defaultObj.number);
      }

      // Extreme fallback
      return this.cleanNumber(this.settings.defaultNumber || "201091705805");
    }

    /**
     * Reads booking form fields if available on page
     */
    getBookingFormDetails(triggerEl = null) {
      const scopeForm = (triggerEl && typeof triggerEl.closest === 'function' && triggerEl.closest('form'))
        || document.querySelector('.booking-sidebar form, form#booking-form, form[action*="wa.me"]');
      const root = scopeForm || document;

      const nameEl = root.querySelector('#bookName, #bookNameAr, #bookNameDe, #bookNameRu, #bookNamePl, input[name*="guest_name"], input[name*="full_name"]')
        || document.querySelector('#bookName, #bookNameAr, #bookNameDe, #bookNameRu, #bookNamePl');

      const dateEl = root.querySelector('input[type="date"]')
        || document.querySelector('input[type="date"], #bookDate, #bookDateDe, #bookDateRu, #bookDatePl, #bookDateAr');

      const allSelects = scopeForm ? Array.from(scopeForm.querySelectorAll('select')) : [];
      const adultsEl = root.querySelector('#bookAdults, #bookAdultsDe, #bookAdultsRu, #bookAdultsPl, #bookAdultsAr, #dAdultsAr, #subAdultsAr, #snAdultsAr, #dAdultsPl, #subAdultsPl, #snAdultsPl, #dAdultsRu, #subAdultsRu, #snAdultsRu, #bAdults, #snorkAdults, #subAdults')
        || allSelects[0] || null;
      const kidsEl = root.querySelector('#bookChildren, #bookChildrenDe, #bookKidsRu, #bookKidsPl, #bookKidsAr, #dKidsAr, #subKidsAr, #snKidsAr, #dKidsPl, #subKidsPl, #snKidsPl, #dKidsRu, #subKidsRu, #snKidsRu, #bKids, #snorkKids, #subKids')
        || allSelects[1] || null;
      const hotelEl = root.querySelector('#bookHotel, #bookHotelDe, #bookHotelRu, #bookHotelPl, #bookHotelAr, #dHotelRu, #subHotelRu, #snHotelRu, #dHotelPl, #subHotelPl, #snHotelPl, #bHotel, #snorkHotel, #subHotel, #bookLocation, input[name*="hotel"], input[name*="location"], .location-picker-group input[type="text"]')
        || document.querySelector('#bookHotel, #bookHotelDe, #bookHotelRu, #bookHotelPl, #bookHotelAr, #dHotelRu, #subHotelRu, #snHotelRu, #dHotelPl, #subHotelPl, #snHotelPl, #bookLocation, input[name*="hotel"], input[name*="location"]');

      const roomEl = root.querySelector('#bookRoom, #bookRoomAr, #bookRoomDe, #bookRoomRu, #bookRoomPl, input[name*="room"], input[id*="Room"]')
        || document.querySelector('#bookRoom, #bookRoomAr, #bookRoomDe, #bookRoomRu, #bookRoomPl');

      const phoneEl = root.querySelector('#bookPhone, #bookPhoneAr, #bookPhoneDe, #bookPhoneRu, #bookPhonePl, input[name*="contact_phone"]')
        || document.querySelector('#bookPhone, #bookPhoneAr, #bookPhoneDe, #bookPhoneRu, #bookPhonePl');

      const whatsappEl = root.querySelector('#bookWhatsapp, #bookWhatsappAr, #bookWhatsappDe, #bookWhatsappRu, #bookWhatsappPl, input[name*="whatsapp"]')
        || document.querySelector('#bookWhatsapp, #bookWhatsappAr, #bookWhatsappDe, #bookWhatsappRu, #bookWhatsappPl');

      const backupPhoneEl = root.querySelector('#bookBackupPhone, #bookBackupPhoneAr, #bookBackupPhoneDe, #bookBackupPhoneRu, #bookBackupPhonePl, input[name*="backup"], input[id*="Backup"]')
        || document.querySelector('#bookBackupPhone, #bookBackupPhoneAr, #bookBackupPhoneDe, #bookBackupPhoneRu, #bookBackupPhonePl');

      const locVal = hotelEl && hotelEl.value ? hotelEl.value.trim() : null;

      return {
        name: nameEl && nameEl.value ? nameEl.value.trim() : null,
        date: dateEl && dateEl.value ? dateEl.value.trim() : null,
        adults: adultsEl ? (adultsEl.options[adultsEl.selectedIndex]?.text || adultsEl.value) : null,
        kids: kidsEl && kidsEl.value !== '0' ? (kidsEl.options[kidsEl.selectedIndex]?.text || kidsEl.value) : null,
        hotel: locVal,
        location: locVal,
        room: roomEl && roomEl.value ? roomEl.value.trim() : null,
        phone: phoneEl && phoneEl.value ? phoneEl.value.trim() : null,
        whatsapp: whatsappEl && whatsappEl.value ? whatsappEl.value.trim() : null,
        backupPhone: backupPhoneEl && backupPhoneEl.value ? backupPhoneEl.value.trim() : null
      };
    }

    /**
     * Constructs pre-filled WhatsApp message preserving product, price, and visitor's language (Rule 7)
     */
    buildMessage(productName = null, productPrice = null, lang = null, formData = null) {
      const currentLang = lang || this.activeLanguage || 'en';
      const form = formData || {};

      // If no product is given, check if we're on a tour landing page
      let targetProduct = productName;
      let targetPrice = productPrice;
      const detectedTourKey = this.pageTour;

      if (!targetProduct && detectedTourKey && TOUR_CATALOG[detectedTourKey]) {
        const item = TOUR_CATALOG[detectedTourKey];
        targetProduct = item.names[currentLang] || item.names.en;
        targetPrice = targetPrice || item.price;
      }

      // 1. Detailed booking message if form fields or specific tour are present
      if (targetProduct) {
        const hasFormInputs = Boolean(form.name || form.date || form.hotel || form.location || form.phone || form.whatsapp);
        const loc = form.location || form.hotel || '';

        // Smart Booking Date - check urgent tomorrow flag (after 4:00 PM Egypt time)
        let travelDateStr = form.date || null;
        if (travelDateStr) {
          let sched = null;
          if (typeof window.HSTGetBookingSchedule === 'function') {
            sched = window.HSTGetBookingSchedule();
          } else {
            try {
              const cairoDate = new Date(new Date().toLocaleString('en-US', { timeZone: 'Africa/Cairo' }));
              const pad = (n) => String(n).padStart(2, '0');
              const tom = new Date(cairoDate.getFullYear(), cairoDate.getMonth(), cairoDate.getDate() + 1);
              sched = {
                tomorrowStr: `${tom.getFullYear()}-${pad(tom.getMonth() + 1)}-${pad(tom.getDate())}`,
                isAfter4PM: cairoDate.getHours() >= 16
              };
            } catch (_) {}
          }
          if (sched && travelDateStr === sched.tomorrowStr && sched.isAfter4PM) {
            if (currentLang === 'ar') travelDateStr += ' (⚠️ حجز عاجل للغد - يتطلب تأكيد الإمكانية)';
            else if (currentLang === 'de') travelDateStr += ' (⚠️ Dringende Buchung für morgen - Vorbehaltlich Bestätigung)';
            else if (currentLang === 'ru') travelDateStr += ' (⚠️ Срочно на завтра - требуется подтверждение)';
            else if (currentLang === 'pl') travelDateStr += ' (⚠️ Pilna rezerwacja na jutro - wymaga potwierdzenia)';
            else travelDateStr += ' (⚠️ Urgent Tomorrow Booking - Subject to confirmation)';
          }
        }

        if (currentLang === 'ar') {
          if (hasFormInputs) {
            let msg = `مرحباً Hurghada Sea Tours! أود حجز رحلة:\n`;
            if (form.name) msg += `👤 اسم صاحب الحجز: ${form.name}\n`;
            msg += `🏖️ الرحلة: ${targetProduct} (${targetPrice || ''})\n`;
            if (travelDateStr) msg += `📅 تاريخ الرحلة: ${travelDateStr}\n`;
            if (form.adults) msg += `👥 البالغين: ${form.adults}\n`;
            if (form.kids && form.kids !== '0') msg += `🧒 الأطفال (أقل من 6 سنوات): ${form.kids} (الرضع تحت سنتين مجاناً)\n`;
            if (loc) {
              msg += `📍 موقع الاستقبال / الفندق: ${loc}\n`;
            } else {
              msg += `📍 موقع الاستقبال: (سأرسل لكم اللوكيشن أو اسم الفندق هنا 📎)\n`;
            }
            if (form.room) msg += `🚪 رقم الغرفة: ${form.room}\n`;
            if (form.phone) msg += `📞 رقم للتواصل (يفضل مصري): ${form.phone}\n`;
            if (form.whatsapp) msg += `💬 رقم الواتساب: ${form.whatsapp}\n`;
            if (form.backupPhone) msg += `📱 رقم احتياطي: ${form.backupPhone}\n`;
            msg += `يرجى تأكيد الحجز وميعاد التوصيل.`;
            return msg;
          }
          return `مرحباً Hurghada Sea Tours! أود حجز رحلة "${targetProduct}" (${targetPrice || ''}).\n📍 موقع الاستقبال: (سأرسل لكم اسم الفندق أو اللوكيشن هنا 📎)\nيرجى تأكيد الإتاحة وموعد التوصيل.`;
        }

        if (currentLang === 'de') {
          if (hasFormInputs) {
            let msg = `Hallo Hurghada Sea Tours! Ich möchte folgenden Ausflug buchen:\n`;
            if (form.name) msg += `👤 Name (Buchungsinhaber): ${form.name}\n`;
            msg += `🏖️ Ausflug: ${targetProduct} (${targetPrice || ''})\n`;
            if (travelDateStr) msg += `📅 Reisedatum: ${travelDateStr}\n`;
            if (form.adults) msg += `👥 Erwachsene: ${form.adults}\n`;
            if (form.kids && form.kids !== '0') msg += `🧒 Kinder (unter 6 Jahre): ${form.kids} (unter 2 Jahre kostenlos)\n`;
            if (loc) {
              msg += `📍 Abholort / Hotel: ${loc}\n`;
            } else {
              msg += `📍 Abholort: (Ich sende meinen Standort / Hotelnamen hier 📎)\n`;
            }
            if (form.room) msg += `🚪 Zimmernummer: ${form.room}\n`;
            if (form.phone) msg += `📞 Telefonnummer (Ägyptische Nr. bevorzugt): ${form.phone}\n`;
            if (form.whatsapp) msg += `💬 WhatsApp-Nummer: ${form.whatsapp}\n`;
            if (form.backupPhone) msg += `📱 Backup-Telefon: ${form.backupPhone}\n`;
            msg += `Bitte prüfen Sie die Verfügbarkeit für unsere Reisedaten und bestätigen Sie die Abholung.`;
            return msg;
          }
          return `Hallo Hurghada Sea Tours! Ich interessiere mich für den Ausflug "${targetProduct}" (${targetPrice || ''}).\n📍 Abholort: (Ich sende meinen Hotelnamen oder Standort hier 📎)\nBitte bestätigen Sie die Verfügbarkeit.`;
        }

        if (currentLang === 'ru') {
          if (hasFormInputs) {
            let msg = `Здравствуйте, Hurghada Sea Tours! Я хочу забронировать:\n`;
            if (form.name) msg += `👤 Имя (на кого бронь): ${form.name}\n`;
            msg += `🏖️ Экскурсия: ${targetProduct} (${targetPrice || ''})\n`;
            if (travelDateStr) msg += `📅 Дата поездки: ${travelDateStr}\n`;
            if (form.adults) msg += `👥 Взрослые: ${form.adults}\n`;
            if (form.kids && form.kids !== '0') msg += `🧒 Дети (до 6 лет): ${form.kids} (до 2 лет бесплатно)\n`;
            if (loc) {
              msg += `📍 Отель / Локация: ${loc}\n`;
            } else {
              msg += `📍 Локация для трансфера: (Я отправлю отель или геопозицию здесь 📎)\n`;
            }
            if (form.room) msg += `🚪 Номер комнаты: ${form.room}\n`;
            if (form.phone) msg += `📞 Контактный телефон (желательно египетский): ${form.phone}\n`;
            if (form.whatsapp) msg += `💬 Номер WhatsApp: ${form.whatsapp}\n`;
            if (form.backupPhone) msg += `📱 Запасной телефон: ${form.backupPhone}\n`;
            msg += `Пожалуйста, проверьте наличие мест на наши даты и подтвердите трансфер из отеля.`;
            return msg;
          }
          return `Здравствуйте, Hurghada Sea Tours! Я хочу забронировать "${targetProduct}" (${targetPrice || ''}).\n📍 Локация: (Я отправлю отель или геопозицию здесь 📎)\nПожалуйста, подтвердите наличие мест.`;
        }

        if (currentLang === 'pl') {
          if (hasFormInputs) {
            let msg = `Cześć Hurghada Sea Tours! Chciałbym zarezerwować wycieczkę:\n`;
            if (form.name) msg += `👤 Imię i nazwisko (Rezerwujący): ${form.name}\n`;
            msg += `🏖️ Wycieczka: ${targetProduct} (${targetPrice || ''})\n`;
            if (travelDateStr) msg += `📅 Data rejsu: ${travelDateStr}\n`;
            if (form.adults) msg += `👥 Dorośli: ${form.adults}\n`;
            if (form.kids && form.kids !== '0') msg += `🧒 Dzieci (poniżej 6 lat): ${form.kids} (do 2 lat gratis)\n`;
            if (loc) {
              msg += `📍 Hotel / Lokalizacja: ${loc}\n`;
            } else {
              msg += `📍 Lokalizacja: (Wyślę nazwę hotelu lub pinezkę tutaj 📎)\n`;
            }
            if (form.room) msg += `🚪 Numer pokoju: ${form.room}\n`;
            if (form.phone) msg += `📞 Numer kontaktowy (preferowany egipski): ${form.phone}\n`;
            if (form.whatsapp) msg += `💬 Numer WhatsApp: ${form.whatsapp}\n`;
            if (form.backupPhone) msg += `📱 Zapasowy telefon: ${form.backupPhone}\n`;
            msg += `Proszę o sprawdzenie dostępności na wybrane terminy i potwierdzenie transferu.`;
            return msg;
          }
          return `Cześć Hurghada Sea Tours! Chciałbym zarezerwować "${targetProduct}" (${targetPrice || ''}).\n📍 Lokalizacja: (Wyślę nazwę hotelu lub pinezkę tutaj 📎)\nProszę o potwierdzenie dostępności.`;
        }

        // English default
        if (hasFormInputs) {
          let msg = `Hi Hurghada Sea Tours! I would like to book:\n`;
          if (form.name) msg += `👤 Booking Name: ${form.name}\n`;
          msg += `🏖️ Tour: ${targetProduct} (${targetPrice || ''})\n`;
          if (travelDateStr) msg += `📅 Travel Date: ${travelDateStr}\n`;
          if (form.adults) msg += `👥 Adults: ${form.adults}\n`;
          if (form.kids && form.kids !== '0') msg += `🧒 Children (Under 6): ${form.kids} (Infants under 2 Free)\n`;
          if (loc) {
            msg += `📍 Pickup Location / Hotel: ${loc}\n`;
          } else {
            msg += `📍 Pickup Location: (I will send my hotel / live location here 📎)\n`;
          }
          if (form.room) msg += `🚪 Room Number: ${form.room}\n`;
          if (form.phone) msg += `📞 Contact Phone (Egyptian No. Preferred): ${form.phone}\n`;
          if (form.whatsapp) msg += `💬 WhatsApp Number: ${form.whatsapp}\n`;
          if (form.backupPhone) msg += `📱 Backup Phone: ${form.backupPhone}\n`;
          msg += `Please check availability and confirm booking details with hotel pickup.`;
          return msg;
        }
        return `Hi Hurghada Sea Tours! I would like to book the "${targetProduct}" (${targetPrice || ''}).\n📍 Pickup Location: (I will send my hotel / live location here 📎)\nPlease confirm availability and hotel pickup time.`;
      }

      // 2. General inquiry message
      const langTemplates = (this.settings.messageTemplates && this.settings.messageTemplates[currentLang]) 
                            || DEFAULT_FALLBACK_SETTINGS.messageTemplates[currentLang]
                            || DEFAULT_FALLBACK_SETTINGS.messageTemplates.en;

      return langTemplates.general || DEFAULT_FALLBACK_SETTINGS.messageTemplates.en.general;
    }

    /**
     * Generates the complete wa.me link
     */
    generateLink(productName = null, productPrice = null, productId = null, lang = null, formData = null) {
      const pid = productId || this.pageTour || (productName ? productName.toLowerCase().replace(/[^a-z0-9]/g, '-') : null);
      const number = this.resolveNumber(pid, lang);
      const text = this.buildMessage(productName, productPrice, lang, formData);
      return `https://wa.me/${number}?text=${encodeURIComponent(text)}`;
    }

    /**
     * Parses a display price string (e.g. "€30") into a finite numeric amount.
     */
    parseNumericPrice(priceStr) {
      if (priceStr === null || priceStr === undefined) return null;
      const match = String(priceStr).match(/(\d+(?:[.,]\d+)?)/);
      if (!match) return null;
      const num = parseFloat(match[1].replace(',', '.'));
      return Number.isFinite(num) && num > 0 ? num : null;
    }

    /**
     * Pushes privacy-safe GA4 conversion telemetry without ever blocking WhatsApp navigation.
     */
    trackAnalyticsEvent(eventName, details = {}) {
      if (typeof window.gtag !== 'function') return;
      try {
        const form = details.formInputs || {};
        const unitPrice = this.parseNumericPrice(details.productPrice);
        const rawAdults = form.adults ? parseInt(String(form.adults), 10) : NaN;
        const guestFactor = Number.isFinite(rawAdults) && rawAdults >= 1 && rawAdults <= 50 ? rawAdults : 1;
        const locale = details.language || this.activeLanguage || 'en';

        // Strict zero-PII payload: no phone numbers, prefilled text, hotel names, or GPS URLs.
        const payload = {
          event_category: 'whatsapp',
          event_id: details.attemptId || this.generateAttemptId('att'),
          channel: 'whatsapp',
          product_id: details.productId || this.pageTour || 'general',
          tour_id: details.productId || 'general',
          tour_name: details.productName || 'General Inquiry',
          locale: locale,
          language: locale,
          landing_page: window.location.pathname || '/',
          interaction_type: details.interactionType || 'button_click',
          has_date: Boolean(form.date),
          has_hotel: Boolean(form.hotel),
          has_gps: Boolean(form.hotel && String(form.hotel).includes('maps.google.com')),
          transport_type: 'beacon'
        };

        if (unitPrice !== null) {
          payload.value = Number((unitPrice * guestFactor).toFixed(2));
          payload.currency = 'EUR';
        }

        window.gtag('event', eventName, payload);
      } catch (_) {}
    }

    /**
     * Evaluates live form inputs, fires GA4 tracking, and opens the WhatsApp URL.
     */
    openTrackedLink({ eventName, productName, productPrice, productId, triggerEl, interactionType }) {
      const now = Date.now();
      if (now - this.lastClickTs < 450) return;
      this.lastClickTs = now;

      const formInputs = this.getBookingFormDetails(triggerEl);
      const attemptId = this.generateAttemptId(interactionType === 'booking_form' ? 'lead' : 'wa');
      this.trackAnalyticsEvent(eventName, {
        attemptId,
        productName,
        productPrice,
        productId,
        language: this.activeLanguage,
        formInputs,
        interactionType
      });
      const liveUrl = this.generateLink(productName, productPrice, productId, this.activeLanguage, formInputs);
      window.open(liveUrl, '_blank', 'noopener,noreferrer');
    }

    /**
     * Dynamically binds and updates all WhatsApp buttons and links on the page (Rule 6)
     */
    bindAllElements() {
      const waButtons = document.querySelectorAll('[data-wa-tour], [data-wa-product], [data-wa-general], .btn-whatsapp, a[href*="wa.me"]');

      waButtons.forEach(btn => {
        // Resolve tour and product identity
        let productName = btn.getAttribute('data-wa-tour') || btn.getAttribute('data-product-name') || null;
        let productPrice = btn.getAttribute('data-wa-price') || btn.getAttribute('data-product-price') || null;
        let productId = btn.getAttribute('data-product-id');

        // On tour landing pages, if the button does not have an explicit product, attach the page tour!
        if (!productName && this.pageTour && TOUR_CATALOG[this.pageTour] && !btn.hasAttribute('data-wa-general')) {
          const pInfo = TOUR_CATALOG[this.pageTour];
          productName = pInfo.names[this.activeLanguage] || pInfo.names.en;
          productPrice = productPrice || pInfo.price;
          productId = productId || this.pageTour;
        }

        // Prevent GA4 Enhanced Measurement outbound_click from capturing wa.me phone/message/GPS query strings
        if (btn.tagName.toLowerCase() === 'a') {
          btn.setAttribute('href', '#whatsapp-inquiry');
          btn.setAttribute('role', 'button');
          btn.removeAttribute('target');
        }

        // Do not hijack submit buttons inside booking forms; form.onsubmit handles validation & generate_lead
        const btnType = (btn.getAttribute('type') || '').toLowerCase();
        if (btn.tagName.toLowerCase() === 'button' && btnType === 'submit' && btn.closest('form')) {
          return;
        }

        // Click handler: evaluates latest form state live at the exact moment of click
        btn.onclick = (e) => {
          e.preventDefault();
          this.openTrackedLink({
            eventName: 'click_whatsapp',
            productName,
            productPrice,
            productId,
            triggerEl: btn,
            interactionType: 'button_click'
          });
        };
      });

      // Intercept booking forms to track begin_booking and submit generate_lead without PII
      const bookingForms = document.querySelectorAll('form[action*="wa.me"], form#booking-form, .booking-sidebar form');
      bookingForms.forEach(form => {
        if (!form.dataset.hstBeginBound) {
          form.dataset.hstBeginBound = '1';
          const markBegin = () => this.triggerBeginBooking('booking_form');
          form.addEventListener('focusin', markBegin, { once: true });
          form.addEventListener('change', markBegin, { once: true });
        }

        form.onsubmit = (e) => {
          e.preventDefault();
          this.triggerBeginBooking('booking_submit');
          let pName = null;
          let pPrice = null;
          const pId = this.pageTour;

          if (this.pageTour && TOUR_CATALOG[this.pageTour]) {
            const pInfo = TOUR_CATALOG[this.pageTour];
            pName = pInfo.names[this.activeLanguage] || pInfo.names.en;
            pPrice = pInfo.price;
          }

          this.openTrackedLink({
            eventName: 'generate_lead',
            productName: pName,
            productPrice: pPrice,
            productId: pId,
            triggerEl: form,
            interactionType: 'booking_form'
          });
        };
      });

      setupSmartBookingDates();
    }
  }

  function setupSmartBookingDates() {
    const getSched = () => {
      let now = new Date();
      let currentHour = now.getHours();
      try {
        const cairoStr = now.toLocaleString('en-US', { timeZone: 'Africa/Cairo' });
        const cairoDate = new Date(cairoStr);
        if (!isNaN(cairoDate.getTime())) {
          now = cairoDate;
          currentHour = cairoDate.getHours();
        }
      } catch (_) {}

      const pad = (n) => String(n).padStart(2, '0');
      const toYMD = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

      const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      const dayAfterTomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 2);

      const tomorrowStr = toYMD(tomorrow);
      const dayAfterTomorrowStr = toYMD(dayAfterTomorrow);

      const minDateStr = tomorrowStr;
      const isAfter4PM = currentHour >= 16;
      const defaultDateStr = isAfter4PM ? dayAfterTomorrowStr : tomorrowStr;

      return {
        now,
        currentHour,
        tomorrowStr,
        dayAfterTomorrowStr,
        minDateStr,
        defaultDateStr,
        isAfter4PM
      };
    };

    window.HSTGetBookingSchedule = getSched;

    const langKey = (document.documentElement.lang || 'en').toLowerCase().substring(0, 2);

    const TEXTS = {
      ar: {
        urgentTomorrow: '⚠️ تنبيه: الحجز ليوم الغد بعد الساعة 4:00 مساءً يتطلب تأكيداً من الإدارة لإمكانية توفير المقاعد وتصاريح الإبحار.',
        availableOk: '✅ متاح للحجز المباشر والتأكيد السريع.',
        pastOrSameDayAlert: 'عفواً، الحجز في نفس اليوم غير متاح. يرجى اختيار تاريخ يبدأ من الغد.'
      },
      en: {
        urgentTomorrow: '⚠️ Notice: Booking for tomorrow after 4:00 PM requires confirmation from our team for seat & permit availability.',
        availableOk: '✅ Available for direct booking & instant confirmation.',
        pastOrSameDayAlert: 'Same-day booking is not available. Please select tomorrow or a later date.'
      },
      de: {
        urgentTomorrow: '⚠️ Hinweis: Buchungen für morgen nach 16:00 Uhr erfordern eine Bestätigung bezüglich Verfügbarkeit.',
        availableOk: '✅ Verfügbar für direkte Buchung & Bestätigung.',
        pastOrSameDayAlert: 'Buchungen am selben Tag sind nicht möglich. Bitte wählen Sie ein Datum ab morgen.'
      },
      ru: {
        urgentTomorrow: '⚠️ Внимание: бронирование на завтра после 16:00 требует подтверждения наличия свободных мест.',
        availableOk: '✅ Доступно для прямого бронирования.',
        pastOrSameDayAlert: 'Бронирование в день поездки недоступно. Выберите дату начиная с завтра.'
      },
      pl: {
        urgentTomorrow: '⚠️ Uwaga: Rezerwacje na jutro po 16:00 wymagają potwierdzenia dostępności miejsc i pozwoleń.',
        availableOk: '✅ Dostępne do natychmiastowej rezerwacji.',
        pastOrSameDayAlert: 'Rezerwacja na ten sam dzień jest niedostępna. Prosimy wybrać termin od jutra.'
      }
    };

    const T = TEXTS[langKey] || TEXTS.en;
    const sched = getSched();

    const dateInputs = document.querySelectorAll('input[type="date"], input.booking-input[type="date"]');
    dateInputs.forEach(input => {
      input.setAttribute('min', sched.minDateStr);

      if (!input.value || input.value < sched.minDateStr) {
        input.value = sched.defaultDateStr;
        input.setAttribute('value', sched.defaultDateStr);
      }

      let noticeBox = input.parentNode.querySelector('.hst-booking-date-notice');
      if (!noticeBox) {
        noticeBox = document.createElement('div');
        noticeBox.className = 'hst-booking-date-notice';
        noticeBox.style.marginTop = '8px';
        noticeBox.style.fontSize = '12.5px';
        noticeBox.style.lineHeight = '1.45';
        noticeBox.style.padding = '8px 12px';
        noticeBox.style.borderRadius = '8px';
        noticeBox.style.transition = 'all 0.25s ease';
        input.parentNode.appendChild(noticeBox);
      }

      const updateNotice = () => {
        const val = input.value;
        if (!val) {
          noticeBox.style.display = 'none';
          return;
        }

        if (val < sched.minDateStr) {
          input.value = sched.minDateStr;
          input.setAttribute('value', sched.minDateStr);
          alert(T.pastOrSameDayAlert);
          return updateNotice();
        }

        noticeBox.style.display = 'flex';
        noticeBox.style.alignItems = 'flex-start';
        noticeBox.style.gap = '6px';

        if (val === sched.tomorrowStr && sched.isAfter4PM) {
          noticeBox.style.background = '#FFFBEB';
          noticeBox.style.color = '#92400E';
          noticeBox.style.border = '1px solid #FCD34D';
          noticeBox.textContent = T.urgentTomorrow;
        } else {
          noticeBox.style.background = '#F0FDF4';
          noticeBox.style.color = '#166534';
          noticeBox.style.border = '1px solid #86EFAC';
          noticeBox.textContent = T.availableOk;
        }
      };

      if (!input.dataset.hstDateBound) {
        input.dataset.hstDateBound = '1';
        input.addEventListener('change', updateNotice);
        input.addEventListener('input', updateNotice);
      }
      updateNotice();
    });
  }

  window.HSTSetupSmartBookingDates = setupSmartBookingDates;

  // Instantiate and expose globally
  window.HSTWhatsAppRouter = new WhatsAppRouter();

  // Auto-bind on DOM ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => window.HSTWhatsAppRouter.bindAllElements());
  } else {
    window.HSTWhatsAppRouter.bindAllElements();
  }

})(window, document);
