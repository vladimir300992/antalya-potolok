"use strict";
// A starting-rate calculation, not a quote or a fabricated budget range.
(() => {
  const form = document.getElementById("estimate-form");
  if (!form) return;

  const rates = Object.freeze({ standard: 30, shadow: 45, floating: 60, bathroom: 50 });
  const lang = document.documentElement.lang || "ru";
  const locale = lang === "tr" ? "tr-TR" : lang === "en" ? "en-US" : "ru-RU";
  const result = document.getElementById("estimate-result");
  const field = (name) => form.elements.namedItem(name);
  const number = (value) => Number(value.replace(",", "."));

  function parseArea(value) {
    const text = String(value).trim().toLowerCase();
    const total = text.match(
      /^(\d+(?:[.,]\d+)?)\s*(?:м²|м2|m²|m2|кв\.?\s*м\.?)?$/u,
    );
    if (total) return number(total[1]);
    const room = text.match(
      /^(\d+(?:[.,]\d+)?)\s*(?:м|m)?\s*[xх×]\s*(\d+(?:[.,]\d+)?)\s*(?:м|m)?$/u,
    );
    return room ? number(room[1]) * number(room[2]) : null;
  }

  const detailed = lang === "ru" && !!field("bathArea");
  const fmt = value => value.toLocaleString("ru-RU", {maximumFractionDigits: 4});
  function sumRooms(raw) {
    const areas = raw.replaceAll("*", "×").split("+").map(parseArea);
    if (areas.some(x => !Number.isFinite(x) || x <= 0)) return null;
    const area = Number(areas.reduce((sum, x) => sum + x, 0).toFixed(6));
    return area > 0 && area <= 10000 ? area : null;
  }
  function project() {
    const kind = field("spaceType").value;
    const mixed = kind === "mixed";
    const area = sumRooms(field("dimensions").value);
    const bath = mixed ? sumRooms(field("bathArea").value) : 0;
    const rate = rates[field("ceiling").value];
    if (!area || (mixed && !bath) || !rate) return null;
    const rows = [];
    let total = 0;
    function add(label, amount, unit, price) {
      const cost = Math.ceil(Number((amount * price).toFixed(6)));
      total += cost;
      rows.push(label + " · " + fmt(amount) + " " + unit + " × " + price + " $ = " + fmt(cost) + " $");
    }
    add(kind === "bathroom" ? "Санузлы" : "Комнаты", area, "м²", kind === "bathroom" ? Math.max(rates.bathroom, rate) : rate);
    if (mixed) add("Санузлы", bath, "м²", rates.bathroom);
    const labels = [
      ["niche","Ниша","м","nicheKind"],
      ["spots","Монтаж спотов","шт.",15],
      ["track","Трек","м","trackKind"],
      ["lines","Линия с лентой","м",44]
    ];
    const included = field("extras").checked;
    let pending = false;
    for (const [key,label,unit,price] of labels) {
      const el = field(key);
      if (!el.validity.valid) return null;
      const qty = Number(el.value);
      if (!qty) continue;
      if (!included) { pending = true; continue; }
      const choice = typeof price === "string" ? field(price) : null;
      add(choice ? label + " (" + choice.selectedOptions[0].textContent.split(" · ")[0] + ")" : label,
        qty, unit, choice ? Number(choice.value) : price);
    }
    const title = "Предварительно от " + fmt(total) + " $";
    const note = (pending ? "Дополнительные работы пока не включены. " : "") +
      "Выезд, геометрию и комплектацию освещения уточним по плану. Итог согласуем после замера.";
    return {title, rows, note, total};
  }
  function projectText(value) {
    return [value.title,...value.rows,value.note].join("\n");
  }
  function refreshFields() {
    const mixed = field("spaceType").value === "mixed";
    document.getElementById("area-label").textContent = mixed ? "Комнаты без санузлов, м² или размеры" : "Площадь или размеры";
    document.getElementById("bath-label").hidden = !mixed;
    field("bathArea").disabled = !mixed;
    field("bathArea").required = mixed;
    const show = field("extras").checked;
    document.getElementById("extra-options").hidden = !show;
    field("nicheKind").parentElement.hidden = !Number(field("niche").value);
    field("trackKind").parentElement.hidden = !Number(field("track").value);
  }
  function showProject(value) {
    if (!value) {
      const invalid = ["niche","spots","track","lines"].some(n=>!field(n).validity.valid);
      result.textContent = invalid ? "Проверьте количество спотов и длины дополнительных элементов." :
        !sumRooms(field("dimensions").value) ? "Введите площадь или размеры, например 20 + 3×4." :
        field("spaceType").value === "mixed" && !sumRooms(field("bathArea").value) ? "Укажите площадь санузлов отдельно." :
        "Выберите тип потолка для расчёта или отправьте план мастеру.";
      return;
    }
    const make = (cls, text) => {
      const el = document.createElement("span");
      el.className = cls;
      el.textContent = text;
      return el;
    };
    result.replaceChildren(make("estimate-total",value.title),make("estimate-breakdown",value.rows.join("\n")),make("estimate-help",value.note));
  }

  function calculate() {
    if (detailed) return project();
    const area = parseArea(field("dimensions").value);
    let rate = rates[field("ceiling").value];
    if (!field("spaceType").value || !rate || !Number.isFinite(area) || area <= 0 || area > 10000) return null;
    if (field("spaceType").value === "mixed") return null;
    if (field("spaceType").value === "bathroom") rate = Math.max(rate, rates.bathroom);
    return { area, rate, total: Math.ceil(area * rate) };
  }

  function message(estimate) {
    if (detailed && estimate) return projectText(estimate);
    if (field("spaceType").value === "mixed") {
      if (lang === "tr")
        return "Banyo ve diğer odalar farklı başlangıç fiyatlarına sahiptir. Alanları ayrı yazın; bu toplam için tek rakam göstermiyoruz. Ayrıntılı ön fiyatı WhatsApp'ta hazırlayalım.";
      if (lang === "en")
        return "Bathrooms and other rooms use different starting rates. List their areas separately in the comments; we do not show one combined number for a mixed total. We can prepare the detailed preliminary estimate in WhatsApp.";
      return "Для ванных и других комнат действуют разные стартовые ставки. Укажите их площади отдельно в комментарии — подготовим предварительную смету в переписке. Единую сумму по общей площади не показываем.";
    }

    if (!estimate) {
      if (lang === "tr")
        return "Tavan tipini seçin ve tek bir toplam alan (35 m²) veya bir odanın ölçüsünü (5×6 m) yazın. Birden fazla oda varsa alanları toplayın veya açıklamaya ayrı ayrı yazın.";
      if (lang === "en")
        return "Select a room category and ceiling type, then enter one total area (35 m²) or the dimensions of one room (5×6 m). For several rooms, enter the total area or list each room's dimensions in the comments.";
      return "Выберите тип потолка и укажите одну общую площадь (35 м²) или размеры одной комнаты (5×6 м). Для нескольких комнат укажите сумму площадей либо перечислите размеры в комментарии.";
    }

    const amount = estimate.total.toLocaleString(locale);
    const area = estimate.area.toLocaleString(locale, { maximumFractionDigits: 2 });
    if (lang === "tr")
      return `Başlangıç fiyatına göre: ${amount} $ seviyesinden (${area} m² × ${estimate.rate} $/m²). Bu, nihai teklif veya bütçe aralığı değildir. Çevre, köşeler, nişler ve aydınlatma bu hesapta ayrıca fiyatlandırılmadı; toplamı artırabilir. Ayrıntılar ve keşif sonrası yazılı teklif hazırlanır.`;
    if (lang === "en")
      return `At the starting rate: from $${amount} (${area} m² × $${estimate.rate}/m²). All dollar prices are in USD. This is not a final quote or budget range. Perimeter, corners, curtain recesses and lighting have not been priced separately here and may increase the total. We confirm the full scope and price in a written quote after discussing the details and measuring the space.`;
    return `По стартовой ставке: от ${amount} $ (${area} м² × ${estimate.rate} $/м²). Это не смета и не диапазон бюджета. Периметр, углы, ниши и освещение здесь отдельно не рассчитываются и могут увеличить итог. Состав и полную стоимость фиксируем в смете после уточнения деталей и замера.`;
  }

  function track(goal) {
    if (typeof window.ym === "function") window.ym(104430694, "reachGoal", goal, { language: lang });
  }
  let started = false;
  let resultTracked = false;
  function render(event) {
    const estimate = calculate();
    if (detailed) { refreshFields(); showProject(estimate); }
    else result.textContent = message(estimate);
    if (!event) return;
    if (!started) { track("estimate_start"); started = true; }
    if (estimate && !resultTracked) { track("estimate_result"); resultTracked = true; }
  }

  const params = new URLSearchParams(window.location.search);
  if (lang === "ru" && params.get("city") === "alanya" && !field("district").value) {
    field("district").value = "Алания";
    const note = document.createElement("p");
    note.className = "muted";
    note.textContent = "Для Алании и Махмутлара расчёт индивидуальный по плану и адресу. Укажите свой район. Выезд в сумму по площади не входит.";
    form.prepend(note);
  }
  if (lang === "ru" && params.get("room") === "bathroom") {
    field("spaceType").value = "bathroom";
    field("ceiling").value = "standard";
    if (!field("rooms").value) field("rooms").value = "Ванная";
  }
  if (detailed) {
    const example = params.get("example");
    if (example === "2plus1" || example === "3plus1") {
      const small = example === "2plus1";
      field("spaceType").value = "mixed";
      field("dimensions").value = small ? "26 + 14 + 10 + 6" : "26 + 12 + 14 + 12 + 10 + 6";
      field("bathArea").value = small ? "4" : "4 + 4";
      field("ceiling").value = small ? "standard" : "shadow";
      field("rooms").value = small ? "Квартира 2+1" : "Квартира 3+1";
    }
  }
  const packageType = params.get("ceiling");
  const service = params.get("service");
  if (["standard", "shadow", "floating"].includes(packageType)) field("ceiling").value = packageType;
  if (["shadow", "floating"].includes(service)) field("ceiling").value = service;
  const serviceLabels = {
    ru: { lines: "Интересуют световые линии.", track: "Интересует трековое освещение." },
    en: { lines: "I am interested in linear lighting.", track: "I am interested in track lighting." },
    tr: { lines: "Işık çizgileri ile ilgileniyorum.", track: "Ray aydınlatma ile ilgileniyorum." },
  };
  if (serviceLabels[lang]?.[service] && !field("details").value) field("details").value = serviceLabels[lang][service];
  render();

  if (detailed) {
    form.addEventListener("invalid", event => {
      const section = event.target.closest("details");
      if (section) section.open = true;
    }, true);
    window.addEventListener("pageshow", () => render());
  }
  form.addEventListener("input", render);
  form.addEventListener("change", render);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!form.reportValidity()) return;

    const labelsByLanguage = {
      ru: {
        district: "Район", rooms: "Помещения", spaceType: "Категория помещений",
        dimensions: "Площадь / размеры", ceiling: "Тип потолка", perimeter: "Периметр, м",
        corners: "Количество углов", niche: "Длина ниши, м", spots: "Количество спотов",
        track: "Длина трека, м", lines: "Световые линии, м", details: "Детали и освещение",
      },
      tr: {
        district: "Bölge", rooms: "Mekanlar", spaceType: "Alan türü",
        dimensions: "Alan / ölçüler", ceiling: "Tavan tipi", perimeter: "Çevre, m",
        corners: "Köşe sayısı", niche: "Perde nişi, m", spots: "Spot sayısı",
        track: "Ray uzunluğu, m", lines: "Işık çizgileri, m", details: "Detaylar ve aydınlatma",
      },
      en: {
        district: "District / area", rooms: "Rooms", spaceType: "Room category",
        dimensions: "Area / dimensions", ceiling: "Ceiling type", perimeter: "Perimeter, m",
        corners: "Number of corners", niche: "Curtain niche, m", spots: "Spotlights",
        track: "Track length, m", lines: "Linear lighting, m", details: "Details and lighting",
      },
    };
    const labels = labelsByLanguage[lang] || labelsByLanguage.ru;
    const greetings = {
      ru: "Здравствуйте! Хочу предварительный расчёт потолка.",
      tr: "Merhaba! Gergi tavan için ön fiyat almak istiyorum.",
      en: "Hello! I would like a preliminary stretch ceiling estimate.",
    };
    const lines = [greetings[lang] || greetings.ru];

    Object.entries(labels).forEach(([name, label]) => {
      const element = field(name);
      if (detailed && name === "dimensions" && field("spaceType").value === "mixed") {
        lines.push("Комнаты без санузлов: " + element.value.trim(), "Санузлы: " + field("bathArea").value.trim());
        return;
      }
      const value = (element.selectedOptions ? element.selectedOptions[0].textContent : element.value).trim();
      if (value) lines.push(`${label}: ${value}`);
    });
    const estimate = calculate();
    if (estimate || lang !== "ru") lines.push(message(estimate));
    else lines.push("Прошу уточнить стоимость по указанным данным.");
    track("whatsapp_estimate");
    window.location.assign(
      `https://wa.me/905348287110?text=${encodeURIComponent(lines.join("\n"))}`,
    );
  });
})();
