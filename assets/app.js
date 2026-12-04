/* ==========================================================================
   КОТЛОВ - Квиз-лендинг v2 (Москва и МО, Виктор Шадринцев)
   Логика:
   1) Интерактивный квиз из 6 шагов (вопросы Marquiz Виктора + топливо/канал)
   2) Персональный инженерный ориентир + подбор похожего объекта Виктора в МО
   3) Маска телефона, валидация, копирование и отправка в WhatsApp / Telegram
      с готовым текстом (+ хук window.KOTLOV_QUIZ_ENDPOINT для бота/CRM)
   4) Анимации при скролле: Счёт, Пословный тезис, Состав системы, Nav spy
   ========================================================================== */

(function () {
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- 1. КОНФИГ И СОСТОЯНИЕ КВИЗА ---------- */
  var TOTAL_STEPS = 6;
  var state = {
    step: 1,
    objectType: '',
    area: '',
    fuel: '',
    city: '',
    timeline: '',
    gift: '',
    channel: 'Telegram',
    name: '',
    phone: ''
  };

  /* Подсказки Виктора в боковой карточке под каждый шаг */
  var TIPS = {
    1: 'От типа помещения зависит высота потолков, наличие ворот и способ подачи тепла - тепловентиляторами Volcano или радиаторами.',
    2: 'Работаем с промышленными и коммерческими объектами от 300 до 5000 м². Рабочий диапазон подбора по сети - от 77 до 115 Вт/м².',
    3: 'Зная ваш текущий источник тепла, я сразу покажу реальную экономию за отопительный сезон и срок окупаемости котельной.',
    4: 'Основная зона работы - Москва и Московская область. Бесплатный выезд специалиста на объект возможен в течение суток.',
    5: 'Подарок фиксируется за вашим номером телефона при расчёте и включается в коммерческое предложение по объекту.',
    6: 'Ниже - ориентир мощности и похожий реализованный объект в МО. Точный расчёт теплопотерь и смету подготовлю после короткого уточнения.'
  };

  /* Инженерные ориентиры и реальные похожие объекты Виктора в МО (с kotlov-mo.ru) */
  var ESTIMATES = {
    'от 300 до 500 м²': {
      kw: '50 кВт',
      caseText: 'Цех 500 м² в г.о. Подольск - котельная 50 кВт, держит +18 °C зимой'
    },
    'от 500 до 1000 м²': {
      kw: '75 - 100 кВт',
      caseText: 'Склад 1300 м² в Павловском Посаде - модульная котельная 100 кВт, +16 °C'
    },
    'от 1000 до 1500 м²': {
      kw: '100 - 150 кВт',
      caseText: 'Склад 1300 м² в д. Фатеево - котельная 150 кВт, +16 °C внутри склада'
    },
    'от 1500 до 3000 м²': {
      kw: '150 - 300 кВт',
      caseText: 'Цех и склад 2000 м² в д. Островцы - автономная котельная 200 кВт, +18 °C'
    },
    'более 3000 м²': {
      kw: 'от 300 кВт',
      caseText: 'Каскадные и модульные решения - индивидуальный инженерный расчёт по теплопотерям'
    }
  };

  var FUEL_NOTES = {
    'Электричество': 'По реальному кейсу сети переход с электрокотла на пеллеты снизил счёт с 300 000 до 40 000 ₽/мес (окупаемость 5 месяцев).',
    'Дизельное топливо': 'Пеллеты обходятся значительно дешевле солярки в отопительном сезоне и исключают риск слива топлива.',
    'Сжиженный газ (газгольдер)': 'В отличие от газгольдера не требуется опасный объект на земле и нет зимних скачков цены заправки.',
    'Отопления нет (объект холодный / строится)': 'Модульная котельная поставляется готовым изделием - монтаж под ключ занимает 3 недели без проекта капстроя.',
    'Уголь, дрова или другое': 'Автоматическая шнековая подача и загрузка бункера 1 раз в месяц - отдельный истопник в штате не требуется.'
  };

  /* Форматирование телефона +7 (9XX) XXX-XX-XX */
  function formatRuPhone(val) {
    var d = (val || '').replace(/\D/g, '');
    if (!d) return '';
    if (d[0] === '8' || d[0] === '7') d = '7' + d.slice(1);
    else if (d[0] === '9') d = '7' + d;
    d = d.slice(0, 11);
    var out = '+' + d[0];
    if (d.length > 1) out += ' (' + d.slice(1, 4);
    if (d.length >= 4) out += ') ' + d.slice(4, 7);
    if (d.length >= 7) out += '-' + d.slice(7, 9);
    if (d.length >= 9) out += '-' + d.slice(9, 11);
    return out;
  }

  var quizCard = document.getElementById('quiz-card');
  if (quizCard) {
    var stepEls = [].slice.call(quizCard.querySelectorAll('.q-step'));
    var stepLabel = document.getElementById('q-step-label');
    var stepPct = document.getElementById('q-pct');
    var barFill = document.getElementById('q-bar-fill');
    var tipBox = document.getElementById('aside-tip');
    var giftBox = document.getElementById('aside-gift-val');
    var btnPrev = document.getElementById('q-prev');
    var btnNext = document.getElementById('q-next');
    var errBox = document.getElementById('q-err');
    var navRow = document.getElementById('q-nav');
    var doneBox = document.getElementById('q-done');

    var cityInput = document.getElementById('q-city');
    var nameInput = document.getElementById('q-name');
    var phoneInput = document.getElementById('q-phone');
    var consentInput = document.getElementById('q-consent');
    var summaryArea = document.getElementById('q-summary');
    var copyBtn = document.getElementById('q-copy');
    var copyMsg = document.getElementById('q-copy-msg');
    var waBtn = document.getElementById('q-wa');
    var tgBtn = document.getElementById('q-tg');
    var restartBtn = document.getElementById('q-restart');

    if (phoneInput) {
      phoneInput.addEventListener('input', function () {
        var digits = phoneInput.value.replace(/\D/g, '');
        if (digits.length >= 2) {
          phoneInput.value = formatRuPhone(phoneInput.value);
        }
        showError('');
      });
    }

    function showError(msg) {
      if (!errBox) return;
      errBox.textContent = msg || '';
      errBox.classList.toggle('on', Boolean(msg));
    }

    function updateEstimate() {
      var est = ESTIMATES[state.area] || ESTIMATES['от 1000 до 1500 м²'];
      var elKw = document.getElementById('est-kw');
      var elGift = document.getElementById('est-gift');
      var elTerm = document.getElementById('est-term');
      var elMatch = document.getElementById('est-match');
      if (elKw) elKw.textContent = est.kw;
      if (elTerm) elTerm.textContent = '3 недели';
      if (elGift) elGift.textContent = state.gift || 'На выбор при расчёте';
      if (elMatch) {
        var fuelNote = FUEL_NOTES[state.fuel] || '';
        elMatch.innerHTML = '<strong>Похожий объект в МО:</strong> ' + est.caseText + '.' +
          (fuelNote ? '<br><strong>По вашему отоплению:</strong> ' + fuelNote : '');
      }
    }

    function renderStep(n) {
      state.step = n;
      showError('');
      stepEls.forEach(function (el) {
        var active = Number(el.getAttribute('data-step')) === n;
        el.classList.toggle('active', active);
      });
      var pct = Math.round((n / TOTAL_STEPS) * 100);
      if (stepLabel) stepLabel.textContent = 'Шаг ' + n + ' из ' + TOTAL_STEPS;
      if (stepPct) stepPct.textContent = pct + '%';
      if (barFill) barFill.style.width = pct + '%';
      if (tipBox && TIPS[n]) tipBox.textContent = '«' + TIPS[n] + '»';
      if (giftBox) giftBox.textContent = state.gift || 'Выберите на 5-м шаге';

      if (btnPrev) btnPrev.style.visibility = n > 1 ? 'visible' : 'hidden';
      if (btnNext) {
        btnNext.textContent = n === TOTAL_STEPS ? 'Получить расчёт и подарок' : 'Далее';
      }
      if (n === TOTAL_STEPS) updateEstimate();
    }

    function validateStep(n) {
      if (n === 1 && !state.objectType) {
        showError('Выберите тип помещения, чтобы продолжить расчёт.');
        return false;
      }
      if (n === 2 && !state.area) {
        showError('Укажите ориентировочную площадь помещения.');
        return false;
      }
      if (n === 3 && !state.fuel) {
        showError('Выберите текущий способ отопления объекта.');
        return false;
      }
      if (n === 4) {
        state.city = (cityInput ? cityInput.value : '').trim();
        if (!state.city) {
          showError('Укажите город или населённый пункт, где находится объект.');
          if (cityInput) cityInput.focus();
          return false;
        }
        if (!state.timeline) {
          showError('Выберите, как скоро нужно запустить отопление.');
          return false;
        }
      }
      if (n === 5 && !state.gift) {
        showError('Выберите гарантированный подарок к расчёту.');
        return false;
      }
      if (n === 6) {
        state.name = (nameInput ? nameInput.value : '').trim();
        state.phone = (phoneInput ? phoneInput.value : '').trim();
        var digits = state.phone.replace(/\D/g, '');
        if (digits.length < 10) {
          showError('Укажите корректный номер телефона (минимум 10 цифр).');
          if (phoneInput) phoneInput.focus();
          return false;
        }
        if (consentInput && !consentInput.checked) {
          showError('Подтвердите согласие на обработку персональных данных.');
          consentInput.focus();
          return false;
        }
      }
      return true;
    }

    function buildSummaryText() {
      var est = ESTIMATES[state.area] || { kw: 'по расчёту' };
      return [
        'Заявка с квиза КОТЛОВ (Москва и МО)',
        'Помещение: ' + state.objectType,
        'Площадь: ' + state.area + ' (ориентир: ' + est.kw + ')',
        'Текущее отопление: ' + state.fuel,
        'Населённый пункт: ' + state.city,
        'Срок запуска: ' + state.timeline,
        'Выбранный подарок: ' + state.gift,
        'Куда прислать расчёт: ' + state.channel,
        (state.name ? 'Имя: ' + state.name : null),
        'Телефон: ' + state.phone
      ].filter(Boolean).join('\n');
    }

    function finishQuiz() {
      var text = buildSummaryText();
      if (summaryArea) summaryArea.value = text;
      if (waBtn) waBtn.href = 'https://wa.me/79268260666?text=' + encodeURIComponent(text);
      if (tgBtn) tgBtn.href = 'https://t.me/+79268260666?text=' + encodeURIComponent(text);

      /* Хук для будущей серверной отправки (например, PHP -> Telegram-бот). */
      if (window.KOTLOV_QUIZ_ENDPOINT) {
        try {
          fetch(window.KOTLOV_QUIZ_ENDPOINT, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              source: 'kotlov-quiz',
              objectType: state.objectType,
              area: state.area,
              fuel: state.fuel,
              city: state.city,
              timeline: state.timeline,
              gift: state.gift,
              channel: state.channel,
              name: state.name,
              phone: state.phone,
              summary: text
            })
          }).catch(function () {});
        } catch (_) {}
      }

      stepEls.forEach(function (el) { el.classList.remove('active'); });
      if (navRow) navRow.style.display = 'none';
      showError('');
      if (doneBox) doneBox.classList.add('on');
      if (stepLabel) stepLabel.textContent = 'Расчёт сформирован';
      if (stepPct) stepPct.textContent = '100%';
      if (barFill) barFill.style.width = '100%';
    }

    quizCard.querySelectorAll('[data-qfield]').forEach(function (group) {
      var field = group.getAttribute('data-qfield');
      var autoNext = group.getAttribute('data-autonext') === 'true';
      group.querySelectorAll('.q-opt').forEach(function (btn) {
        btn.addEventListener('click', function () {
          group.querySelectorAll('.q-opt').forEach(function (b) {
            b.classList.remove('selected');
            b.setAttribute('aria-pressed', 'false');
          });
          btn.classList.add('selected');
          btn.setAttribute('aria-pressed', 'true');
          state[field] = btn.getAttribute('data-val') || btn.textContent.trim();
          showError('');
          if (field === 'gift' && giftBox) giftBox.textContent = state.gift;
          if (autoNext && state.step < TOTAL_STEPS) {
            setTimeout(function () { renderStep(state.step + 1); }, 180);
          }
        });
      });
    });

    quizCard.querySelectorAll('.q-chip').forEach(function (chip) {
      chip.addEventListener('click', function () {
        if (cityInput) {
          cityInput.value = chip.textContent.trim();
          state.city = cityInput.value;
          showError('');
        }
      });
    });

    quizCard.querySelectorAll('.q-ch').forEach(function (ch) {
      ch.addEventListener('click', function () {
        quizCard.querySelectorAll('.q-ch').forEach(function (b) {
          b.classList.remove('selected');
          b.setAttribute('aria-pressed', 'false');
        });
        ch.classList.add('selected');
        ch.setAttribute('aria-pressed', 'true');
        state.channel = ch.getAttribute('data-channel') || ch.textContent.trim();
      });
    });

    if (btnPrev) {
      btnPrev.addEventListener('click', function () {
        if (state.step > 1) renderStep(state.step - 1);
      });
    }
    if (btnNext) {
      btnNext.addEventListener('click', function () {
        if (!validateStep(state.step)) return;
        if (state.step < TOTAL_STEPS) renderStep(state.step + 1);
        else finishQuiz();
      });
    }

    if (copyBtn && summaryArea) {
      copyBtn.addEventListener('click', function () {
        var doneCopy = function () {
          if (copyMsg) copyMsg.textContent = 'Параметры скопированы - можно вставить в сообщение Виктору.';
        };
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(summaryArea.value).then(doneCopy).catch(function () {
            summaryArea.focus();
            summaryArea.select();
            if (copyMsg) copyMsg.textContent = 'Текст выделен - скопируйте его через меню устройства.';
          });
        } else {
          summaryArea.focus();
          summaryArea.select();
          try { document.execCommand('copy'); doneCopy(); } catch (_) {}
        }
      });
    }

    if (restartBtn) {
      restartBtn.addEventListener('click', function () {
        if (doneBox) doneBox.classList.remove('on');
        if (navRow) navRow.style.display = 'flex';
        if (copyMsg) copyMsg.textContent = '';
        renderStep(1);
      });
    }

    renderStep(1);
  }

  /* ---------- 2. МОДАЛКА ПОЛИТИКИ КОНФИДЕНЦИАЛЬНОСТИ ---------- */
  var privacyModal = document.getElementById('privacy-modal');
  if (privacyModal && privacyModal.showModal) {
    document.querySelectorAll('[data-open-privacy]').forEach(function (link) {
      link.addEventListener('click', function (e) {
        e.preventDefault();
        privacyModal.showModal();
      });
    });
    var closePriv = document.getElementById('close-privacy');
    if (closePriv) closePriv.addEventListener('click', function () { privacyModal.close(); });
    privacyModal.addEventListener('click', function (e) {
      if (e.target === privacyModal) privacyModal.close();
    });
  }

  /* ---------- 3. INTERSECTION OBSERVER: REVEAL + NAV SPY + CALLBAR ---------- */
  var reveals = [].slice.call(document.querySelectorAll('.reveal'));
  if ('IntersectionObserver' in window && !reduce) {
    var revObs = new IntersectionObserver(function (entries) {
      entries.forEach(function (ent) {
        if (ent.isIntersecting) {
          ent.target.classList.add('in');
          revObs.unobserve(ent.target);
        }
      });
    }, { threshold: 0.12 });
    reveals.forEach(function (el) { revObs.observe(el); });
  } else {
    reveals.forEach(function (el) { el.classList.add('in'); });
  }

  /* Мобильная нижняя панель появляется только после прокрутки Hero */
  var heroEl = document.getElementById('top');
  var callbar = document.querySelector('.callbar');
  if (heroEl && callbar && 'IntersectionObserver' in window) {
    var cbObs = new IntersectionObserver(function (entries) {
      entries.forEach(function (ent) {
        callbar.classList.toggle('visible', !ent.isIntersecting);
      });
    }, { threshold: 0.25 });
    cbObs.observe(heroEl);
  } else if (callbar) {
    callbar.classList.add('visible');
  }

  /* Подсветка активного раздела в шапке */
  var navLinks = [].slice.call(document.querySelectorAll('.hdr-nav a[href^="#"]'));
  if (navLinks.length && 'IntersectionObserver' in window) {
    var spyMap = {};
    navLinks.forEach(function (a) {
      var id = a.getAttribute('href').slice(1);
      var sec = document.getElementById(id);
      if (sec) spyMap[id] = { sec: sec, link: a };
    });
    var spyObs = new IntersectionObserver(function (entries) {
      entries.forEach(function (ent) {
        if (ent.isIntersecting) {
          navLinks.forEach(function (a) { a.classList.remove('is-active'); });
          var item = spyMap[ent.target.id];
          if (item) item.link.classList.add('is-active');
        }
      });
    }, { rootMargin: '-35% 0px -55% 0px' });
    Object.keys(spyMap).forEach(function (k) { spyObs.observe(spyMap[k].sec); });
  }

  /* ---------- 4. СМЫСЛОВЫЕ АНИМАЦИИ ПРИ СКРОЛЛЕ (rAF) ---------- */
  var s1 = document.querySelector('[data-scene="bill"]');
  var a1 = s1 && s1.querySelector('[data-anchor]');
  var counter = s1 && s1.querySelector('[data-count]');
  var months = s1 ? [].slice.call(s1.querySelectorAll('.mo')) : [];
  var WAS = 300000, NOW = 40000;

  var tagEl = document.getElementById('tagline-reveal');
  var tagWords = tagEl ? [].slice.call(tagEl.querySelectorAll('.tw')) : [];

  var s2 = document.querySelector('[data-scene="heat"]');
  var a2 = s2 && s2.querySelector('[data-anchor]');
  var flows = [];
  ['hp-flow', 'hp-flow-m'].forEach(function (id) {
    var el = document.getElementById(id);
    if (el && el.getTotalLength) {
      var len = el.getTotalLength();
      el.style.strokeDasharray = len;
      el.style.strokeDashoffset = len;
      flows.push({ el: el, len: len });
    }
  });
  var legend = s2 ? [].slice.call(s2.querySelectorAll('[data-legend] li')) : [];
  var nodes = s2 ? [].slice.call(s2.querySelectorAll('[data-node]')) : [];
  var waves = s2 && s2.querySelector('.waves');
  if (waves) waves.style.opacity = 0;

  function fmt(n) { return Math.round(n).toLocaleString('ru-RU'); }

  function progress(anchor, from, to) {
    var r = anchor.getBoundingClientRect();
    var vh = window.innerHeight || 800;
    var start = vh * from, end = vh * to;
    var p = (start - r.top) / (start - end);
    return p < 0 ? 0 : (p > 1 ? 1 : p);
  }

  function paintBill(p) {
    s1.style.setProperty('--p', p);
    if (counter) counter.textContent = fmt(WAS - (WAS - NOW) * p);
    for (var i = 0; i < months.length; i++) {
      months[i].classList.toggle('on', p > (i + 1) / (months.length + 1.4));
    }
  }

  function paintTagline(p) {
    var count = Math.round(p * tagWords.length);
    for (var i = 0; i < tagWords.length; i++) {
      tagWords[i].classList.toggle('on', i < count);
    }
  }

  function paintHeat(p) {
    for (var f = 0; f < flows.length; f++) {
      flows[f].el.style.strokeDashoffset = flows[f].len * (1 - p);
    }
    var steps = [0.10, 0.28, 0.48, 0.68, 0.88];
    for (var i = 0; i < legend.length; i++) legend[i].classList.toggle('on', p >= steps[i]);
    for (var j = 0; j < nodes.length; j++) {
      var k = +nodes[j].getAttribute('data-node');
      var lit = p >= (steps[k] || 0);
      var shapes = nodes[j].querySelectorAll('path, rect, circle, text');
      for (var m = 0; m < shapes.length; m++) {
        var sh = shapes[m];
        if (sh.getAttribute('stroke')) sh.setAttribute('stroke', lit ? '#8CC66E' : '#3E4A40');
        if (sh.getAttribute('fill') && sh.getAttribute('fill') !== 'none') sh.setAttribute('fill', lit ? '#8CC66E' : '#3E4A40');
      }
    }
    if (waves) waves.style.opacity = p > 0.80 ? Math.min(1, (p - 0.80) / 0.16) : 0;
  }

  var raf = 0;
  function tick() {
    if (a1) paintBill(progress(a1, 0.82, 0.24));
    if (tagEl && tagWords.length) paintTagline(progress(tagEl, 0.84, 0.28));
    if (a2) paintHeat(progress(a2, 0.88, -0.22));
    raf = 0;
  }
  function onScroll() { if (!raf) raf = requestAnimationFrame(tick); }

  if (reduce) {
    if (a1) paintBill(1);
    if (tagEl && tagWords.length) paintTagline(1);
    if (a2) paintHeat(1);
  } else {
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    tick();
  }
})();
