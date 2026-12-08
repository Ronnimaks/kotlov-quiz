/* ==========================================================================
   КОТЛОВ - Квиз-сайт v3 (Москва и МО, Виктор Шадринцев)
   Логика:
   1) 5 вопросов квиза + 6-й экран персонального результата и контактов
   2) Подбор похожего реального объекта Виктора в МО и аргумента под топливо
   3) Маска телефона, валидация, копирование и отправка в WhatsApp / Telegram
      (+ хук window.KOTLOV_QUIZ_ENDPOINT для будущего сервера / Telegram-бота)
   4) Модалка политики, Nav spy и умное появление мобильной панели .callbar
   ========================================================================== */

(function () {
  var TOTAL_QUESTIONS = 5;
  var FINAL_STEP = 6;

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

  /* Подсказки Виктора под каждый шаг квиза */
  var TIPS = {
    1: 'От типа помещения зависит высота потолков, наличие ворот и схема раздачи тепла - тепловентиляторами Volcano или радиаторами.',
    2: 'Работаем с объектами от 300 до 5000 м². Рабочий диапазон подбора мощности по сети - от 77 до 115 Вт/м².',
    3: 'Зная текущее топливо, я сразу посчитаю вашу экономию за отопительный сезон и срок окупаемости котельной.',
    4: 'Основная зона - Москва и МО. Выезд специалиста на замеры и энергоаудит возможен в течение суток бесплатно.',
    5: 'Подарок фиксируется за вашим номером при расчёте и включается в коммерческое предложение по объекту.',
    6: 'Ниже - ориентир мощности и похожий объект в МО. Точную смету в рублях пришлю в удобный вам мессенджер.'
  };

  /* Реальные ориентиры и похожие объекты Виктора в МО (с kotlov-mo.ru) */
  var ESTIMATES = {
    'от 300 до 500 м²': {
      kw: '50 кВт',
      caseText: 'Цех 500 м² в Подольске - котельная 50 кВт, держит +18 °C'
    },
    'от 500 до 1000 м²': {
      kw: '75 - 100 кВт',
      caseText: 'Склад 1300 м² в Павловском Посаде - модульная 100 кВт, +16 °C'
    },
    'от 1000 до 1500 м²': {
      kw: '100 - 150 кВт',
      caseText: 'Склад 1300 м² в д. Фатеево - котельная 150 кВт, +16 °C'
    },
    'от 1500 до 3000 м²': {
      kw: '150 - 300 кВт',
      caseText: 'Цех и склад 2000 м² в Островцах - автономная 200 кВт, +18 °C'
    },
    'более 3000 м²': {
      kw: 'от 300 кВт',
      caseText: 'Каскадное или модульное решение - индивидуальный инженерный расчёт'
    }
  };

  var FUEL_NOTES = {
    'Электричество': 'По реальному кейсу сети переход с электрокотла снизил счёт с 300 000 до 40 000 ₽/мес (окупаемость 5 месяцев).',
    'Дизельное топливо': 'Пеллеты дешевле солярки в отопительном сезоне и исключают слив топлива с объекта.',
    'Сжиженный газ (газгольдер)': 'Не нужно оформлять опасный объект на земле и нет зимних скачков цены заправки.',
    'Отопления нет (холодный / строится)': 'Модульная котельная приходит готовым изделием - монтаж под ключ за 3 недели без капстроя.',
    'Уголь, дрова или другое': 'Шнековая подача и загрузка бункера 1 раз в месяц - отдельный истопник не нужен.'
  };

  /* Короткие названия подарков для бейджа в шапке квиза (чтобы не обрезались) */
  var GIFT_SHORT = {
    'Скидка до 10% на монтаж системы отопления': 'Скидка до 10% на монтаж',
    'Сервисное обслуживание на 1 год - 0 ₽': 'Сервис 1 год - 0 ₽',
    'Расширенная гарантия на основные узлы +1 год': 'Гарантия +1 год',
    'Бесплатная доставка оборудования до объекта': 'Доставка 0 ₽',
    'Дополнительное оборудование в подарок': 'Доп. оборудование'
  };

  /* Маска российского номера +7 (9XX) XXX-XX-XX */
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

  /* ---------- 1. ЛОГИКА КВИЗА ---------- */
  var quizCard = document.getElementById('quiz-card');
  if (quizCard) {
    var stepEls = [].slice.call(quizCard.querySelectorAll('.q-step'));
    var stepLabel = document.getElementById('q-step-label');
    var barFill = document.getElementById('q-bar-fill');
    var giftPill = document.getElementById('q-gift-pill-txt');
    var tipBox = document.getElementById('expert-tip');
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
        if (digits.length >= 2) phoneInput.value = formatRuPhone(phoneInput.value);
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
      var elTerm = document.getElementById('est-term');
      var elGift = document.getElementById('est-gift');
      var elMatch = document.getElementById('est-match');
      if (elKw) elKw.textContent = est.kw;
      if (elTerm) elTerm.textContent = '3 недели';
      if (elGift) elGift.textContent = state.gift || 'На выбор при расчёте';
      if (elMatch) {
        var fNote = FUEL_NOTES[state.fuel] || '';
        elMatch.innerHTML = '<strong>Похожий объект Виктора:</strong> ' + est.caseText + '.' +
          (fNote ? '<br><strong>По вашему отоплению:</strong> ' + fNote : '');
      }
    }

    function renderStep(n, shouldScroll) {
      state.step = n;
      showError('');
      stepEls.forEach(function (el) {
        el.classList.toggle('active', Number(el.getAttribute('data-step')) === n);
      });
      var pct = n <= TOTAL_QUESTIONS ? Math.round((n / (TOTAL_QUESTIONS + 1)) * 100) : 95;
      if (stepLabel) {
        stepLabel.textContent = n <= TOTAL_QUESTIONS
          ? ('Вопрос ' + n + ' из ' + TOTAL_QUESTIONS)
          : 'Финал · Расчёт готов';
      }
      if (barFill) barFill.style.width = pct + '%';
      if (tipBox && TIPS[n]) tipBox.textContent = '«' + TIPS[n] + '»';
      if (giftPill) giftPill.textContent = (state.gift && GIFT_SHORT[state.gift]) || 'Подарок на 5-м шаге';

      if (btnPrev) btnPrev.style.visibility = n > 1 ? 'visible' : 'hidden';
      if (btnNext) {
        btnNext.textContent = n === FINAL_STEP ? 'Получить смету и подарок' : 'Далее';
      }
      if (n === FINAL_STEP) updateEstimate();

      /* На мобильных мягко возвращаем к началу карточки квиза, если её верх уехал под шапку */
      if (shouldScroll && quizCard) {
        var top = quizCard.getBoundingClientRect().top;
        if (top < 66 || top > window.innerHeight * 0.65) {
          window.scrollTo({ top: Math.max(0, window.pageYOffset + top - 72), behavior: 'smooth' });
        }
      }
    }

    function validateStep(n) {
      if (n === 1 && !state.objectType) { showError('Выберите тип помещения.'); return false; }
      if (n === 2 && !state.area) { showError('Укажите ориентировочную площадь.'); return false; }
      if (n === 3 && !state.fuel) { showError('Выберите текущий способ отопления.'); return false; }
      if (n === 4) {
        state.city = (cityInput ? cityInput.value : '').trim();
        if (!state.city) {
          showError('Укажите город или населённый пункт.');
          if (cityInput) cityInput.focus();
          return false;
        }
        if (!state.timeline) { showError('Выберите желаемый срок установки.'); return false; }
      }
      if (n === 5 && !state.gift) { showError('Выберите гарантированный подарок.'); return false; }
      if (n === FINAL_STEP) {
        state.name = (nameInput ? nameInput.value : '').trim();
        state.phone = (phoneInput ? phoneInput.value : '').trim();
        if (state.phone.replace(/\D/g, '').length < 10) {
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
        'Подарок: ' + state.gift,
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
      if (stepLabel) stepLabel.textContent = 'Готово · Заявка сформирована';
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
          if (field === 'gift' && giftPill) giftPill.textContent = GIFT_SHORT[state.gift] || state.gift;
          if (autoNext && state.step < FINAL_STEP) {
            setTimeout(function () { renderStep(state.step + 1, true); }, 170);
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

    if (btnPrev) btnPrev.addEventListener('click', function () { if (state.step > 1) renderStep(state.step - 1, true); });
    if (btnNext) {
      btnNext.addEventListener('click', function () {
        if (!validateStep(state.step)) return;
        if (state.step < FINAL_STEP) renderStep(state.step + 1, true);
        else finishQuiz();
      });
    }

    /* Поддержка клавиши Enter в полях ввода */
    [cityInput, nameInput, phoneInput].forEach(function (inp) {
      if (!inp) return;
      inp.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') {
          e.preventDefault();
          if (btnNext) btnNext.click();
        }
      });
    });

    if (copyBtn && summaryArea) {
      copyBtn.addEventListener('click', function () {
        var doneCopy = function () {
          if (copyMsg) copyMsg.textContent = 'Текст заявки скопирован - можно вставить в сообщение Виктору.';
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

  /* ---------- 3. МОБИЛЬНАЯ ПАНЕЛЬ (ТОЛЬКО КОГДА КВИЗ УШЁЛ ВВЕРХ) ---------- */
  var quizSec = document.getElementById('quiz');
  var callbar = document.querySelector('.callbar');
  if (quizSec && callbar && 'IntersectionObserver' in window) {
    var cbObs = new IntersectionObserver(function (entries) {
      entries.forEach(function (ent) {
        callbar.classList.toggle('visible', !ent.isIntersecting);
      });
    }, { threshold: 0.08 });
    cbObs.observe(quizSec);
  }

  /* ---------- 4. ПОДСВЕТКА АКТИВНОГО ПУНКТА МЕНЮ ---------- */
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
    }, { rootMargin: '-30% 0px -60% 0px' });
    Object.keys(spyMap).forEach(function (k) { spyObs.observe(spyMap[k].sec); });
  }
})();
