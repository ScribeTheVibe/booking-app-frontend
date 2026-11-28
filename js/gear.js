(function () {
  "use strict";

  var today = new Date();
  today.setHours(0, 0, 0, 0);
  var minView = new Date(today.getFullYear(), today.getMonth(), 1);
  var BOOKING_SELECTION_KEY = "dideles-akys-booking-selection";

  function readSavedSelection() {
    var value = sessionStorage.getItem(BOOKING_SELECTION_KEY);
    if (!value) return {};
    try {
      var selection = JSON.parse(value);
      return selection && typeof selection === "object" && !Array.isArray(selection)
        ? selection
        : {};
    } catch (error) {
      console.error("Could not read the saved booking selection.", error);
      sessionStorage.removeItem(BOOKING_SELECTION_KEY);
      return {};
    }
  }

  var savedSelection = readSavedSelection();
  var savedDate = isWeekendDate(savedSelection.date) ? savedSelection.date : null;
  var state = {
    date: savedDate,
    view: savedDate
      ? new Date(Number(savedDate.slice(0, 4)), Number(savedDate.slice(5, 7)) - 1, 1)
      : new Date(minView),
    slotId: savedSelection.slotId || "",
    availability: [],
    loading: false,
    requestId: 0
  };
  var ticketResources = [];
  var gearResources = [];

  var fmtMonth = new Intl.DateTimeFormat("lt-LT", { year: "numeric", month: "long" });
  var fmtWeekday = new Intl.DateTimeFormat("lt-LT", { weekday: "long" });
  var fmtDate = new Intl.DateTimeFormat("lt-LT", { month: "long", day: "numeric" });
  var grid = document.getElementById("cal-grid");
  var title = document.getElementById("cal-title");
  var prev = document.getElementById("cal-prev");
  var next = document.getElementById("cal-next");
  var availabilityStatus = document.getElementById("availability-status");
  var timeSub = document.getElementById("time-sub");
  var sumTitle = document.getElementById("sum-title");
  var sumDetail = document.getElementById("sum-detail");
  var submit = document.getElementById("sum-submit");
  var form = document.getElementById("booking-form");
  var gearList = document.getElementById("gear-list");
  var resourceStatus = document.getElementById("resource-status");
  var gearItems = [];
  var submitStatus = document.getElementById("submit-status");
  var sessionList = document.getElementById("sessions");
  var SESSION_DEFINITIONS = {
    FULL_DAY: { id: "full-day", label: "Visa diena", start: "09:00", end: "17:00" },
    MORNING: { id: "morning", label: "Rytas", start: "09:00", end: "13:00" },
    EVENING: { id: "evening", label: "Vakaras", start: "13:00", end: "17:00" }
  };
  var SESSION_ORDER = ["FULL_DAY", "MORNING", "EVENING"];
  var availabilityTimer = null;

  function pad(number) { return number < 10 ? "0" + number : String(number); }
  function iso(date) { return date.getFullYear() + "-" + pad(date.getMonth() + 1) + "-" + pad(date.getDate()); }
  function eur(amount) { return new Intl.NumberFormat("lt-LT", { style: "currency", currency: "EUR" }).format(amount); }
  function cap(text) { return text.charAt(0).toUpperCase() + text.slice(1); }
  function formatDate(date) { return cap(fmtWeekday.format(date)) + ", " + fmtDate.format(date); }
  function sameMonth(left, right) {
    return left.getFullYear() === right.getFullYear() && left.getMonth() === right.getMonth();
  }
  function isWeekendDate(value) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    var date = new Date(value + "T00:00:00");
    return iso(date) === value && (date.getDay() === 6 || date.getDay() === 0);
  }

  function rangeForView() {
    var monthStart = new Date(state.view.getFullYear(), state.view.getMonth(), 1);
    var monthEnd = new Date(state.view.getFullYear(), state.view.getMonth() + 1, 0);
    var fromDate = sameMonth(state.view, today) ? today : monthStart;
    return { fromDate: iso(fromDate), toDate: iso(monthEnd) };
  }

  function availabilityForDate(value) {
    return state.availability.filter(function (entry) {
      return entry.date === value;
    });
  }

  function buildAvailabilityItems() {
    var items = [];
    var missing = [];
    var ticketCount = 0;
    var ticketQuantities = window.resourceSelections.getQuantities("TICKET");
    var gearQuantities = window.resourceSelections.getQuantities("GEAR");

    Object.keys(ticketQuantities).forEach(function (resourceId) {
      var quantity = ticketQuantities[resourceId];
      var resource = ticketResources.find(function (entry) {
        return String(entry.id) === resourceId;
      });
      if (!resource) {
        missing.push("bilieto ID " + resourceId);
        return;
      }
      ticketCount += quantity;
      items.push({ resourceId: resource.id, quantity: quantity });
    });

    Object.keys(gearQuantities).forEach(function (resourceId) {
      var quantity = gearQuantities[resourceId];
      var resource = gearResources.find(function (entry) {
        return String(entry.id) === resourceId;
      });
      if (!resource) {
        missing.push("įrangos ID " + resourceId);
        return;
      }
      items.push({ resourceId: resource.id, quantity: quantity });
    });

    return {
      items: items,
      missing: missing,
      hasTickets: ticketCount > 0,
      ticketCount: ticketCount
    };
  }

  function renderSlots() {
    sessionList.querySelectorAll("label.session, p.session-empty").forEach(function (element) {
      element.remove();
    });
    if (!state.date) {
      var noDate = document.createElement("p");
      noDate.className = "panel-note session-empty";
      noDate.textContent = "Pirmiausia pasirinkite datą.";
      sessionList.appendChild(noDate);
      return;
    }

    var entries = availabilityForDate(state.date);
    var availableEntries = entries.filter(function (entry) { return entry.available; });
    var preferred = availableEntries.find(function (entry) {
      return SESSION_DEFINITIONS[entry.session].id === state.slotId;
    });
    var defaultEntry = preferred || availableEntries[0] || null;

    SESSION_ORDER.forEach(function (sessionName) {
      var entry = entries.find(function (item) { return item.session === sessionName; });
      if (!entry) return;
      var session = SESSION_DEFINITIONS[sessionName];
      var label = document.createElement("label");
      label.className = "session";
      var input = document.createElement("input");
      input.type = "radio";
      input.name = "session";
      input.value = session.id;
      input.dataset.apiSession = sessionName;
      input.dataset.label = session.label;
      input.dataset.start = session.start;
      input.dataset.end = session.end;
      input.dataset.price = String(entry.totalPrice);
      input.disabled = !entry.available;
      input.checked = entry === defaultEntry;

      var details = document.createElement("span");
      var strong = document.createElement("strong");
      strong.textContent = session.label;
      var hours = document.createElement("small");
      hours.textContent = session.start + "–" + session.end + (entry.available ? " · Laisva" : " · Vietų nėra");
      details.append(strong, hours);

      var price = document.createElement("span");
      price.className = "session-price";
      price.textContent = eur(Number(entry.totalPrice));
      label.append(input, details, price);
      sessionList.appendChild(label);
    });

    if (!entries.length) {
      var noSessions = document.createElement("p");
      noSessions.className = "panel-note session-empty";
      noSessions.textContent = "Šiai datai seansų nėra.";
      sessionList.appendChild(noSessions);
    }

    var selected = sessionList.querySelector('input[name="session"]:checked');
    state.slotId = selected ? selected.value : "";
  }

  function setResourceStatus(message, retry) {
    resourceStatus.replaceChildren(document.createTextNode(message));
    if (retry) {
      var button = document.createElement("button");
      button.className = "btn btn-soft resource-retry";
      button.type = "button";
      button.textContent = "Bandyti dar kartą";
      button.addEventListener("click", loadResources);
      resourceStatus.append(" ", button);
    }
  }

  function persistGearQuantity(resource, input) {
    var quantity = input.value === "" ? 0 : Number(input.value);
    if (!Number.isSafeInteger(quantity) || quantity < 0) {
      input.setAttribute("aria-invalid", "true");
      input.setCustomValidity("Kiekis turi būti neneigiamas sveikasis skaičius.");
      update();
      return false;
    }
    input.removeAttribute("aria-invalid");
    input.setCustomValidity("");
    window.resourceSelections.setQuantity("GEAR", resource.id, quantity);
    var item = input.closest(".gear");
    item.classList.toggle("is-active", quantity > 0);
    item.querySelector('[data-step="-1"]').disabled = quantity === 0;
    item.querySelector('[data-step="1"]').disabled = quantity === Number.MAX_SAFE_INTEGER;
    update();
    scheduleAvailabilityRefresh();
    return true;
  }

  function renderGearResource(resource, quantity) {
    var item = document.createElement("li");
    item.className = "gear" + (quantity > 0 ? " is-active" : "");
    item.dataset.id = String(resource.id);
    item.dataset.name = resource.name;
    item.dataset.price = String(resource.unitPrice);

    var heading = document.createElement("div");
    heading.className = "gear-head";
    var name = document.createElement("h3");
    name.textContent = resource.name;
    var price = document.createElement("p");
    price.className = "gear-price";
    price.textContent = eur(resource.unitPrice) + " / vnt.";
    heading.append(name, price);
    item.appendChild(heading);

    if (resource.description) {
      var description = document.createElement("p");
      description.className = "gear-desc";
      description.textContent = resource.description;
      item.appendChild(description);
    }

    var controls = document.createElement("div");
    controls.className = "gear-controls";
    var label = document.createElement("label");
    label.htmlFor = "gear-quantity-" + resource.id;
    label.textContent = "Kiekis";
    var stepper = document.createElement("div");
    stepper.className = "stepper";
    var decrement = document.createElement("button");
    decrement.type = "button";
    decrement.dataset.step = "-1";
    decrement.textContent = "−";
    decrement.setAttribute("aria-label", resource.name + ": sumažinti kiekį");
    decrement.disabled = quantity === 0;
    var input = document.createElement("input");
    input.className = "gear-quantity";
    input.id = "gear-quantity-" + resource.id;
    input.type = "number";
    input.inputMode = "numeric";
    input.min = "0";
    input.step = "1";
    input.value = String(quantity);
    input.setAttribute("aria-label", resource.name + " kiekis");
    var increment = document.createElement("button");
    increment.type = "button";
    increment.dataset.step = "1";
    increment.textContent = "+";
    increment.setAttribute("aria-label", resource.name + ": padidinti kiekį");
    increment.disabled = quantity === Number.MAX_SAFE_INTEGER;
    stepper.append(decrement, input, increment);
    controls.append(label, stepper);
    item.appendChild(controls);

    input.addEventListener("input", function () {
      persistGearQuantity(resource, input);
    });
    input.addEventListener("change", function () {
      if (!persistGearQuantity(resource, input)) {
        input.value = String(window.resourceSelections.getQuantities("GEAR")[String(resource.id)] || 0);
        input.removeAttribute("aria-invalid");
        input.setCustomValidity("");
        update();
      }
    });
    stepper.addEventListener("click", function (event) {
      var button = event.target.closest("[data-step]");
      if (!button) return;
      var current = Number.isSafeInteger(Number(input.value)) && Number(input.value) >= 0
        ? Number(input.value)
        : window.resourceSelections.getQuantities("GEAR")[String(resource.id)] || 0;
      input.value = String(Math.max(0, current + Number(button.dataset.step)));
      persistGearQuantity(resource, input);
    });
    return item;
  }

  function renderGearResources() {
    var quantities = window.resourceSelections.getQuantities("GEAR");
    gearList.replaceChildren();
    gearItems = [];
    gearResources.forEach(function (resource) {
      var item = renderGearResource(resource, quantities[String(resource.id)] || 0);
      gearList.appendChild(item);
      gearItems.push(item);
    });
    gearList.removeAttribute("aria-busy");
    if (!gearResources.length) {
      setResourceStatus("Šiuo metu įrangos nėra.");
    } else {
      setResourceStatus("");
    }
  }

  function validateResources(response) {
    if (!Array.isArray(response)) {
      throw new Error("Serveris grąžino netinkamą išteklių katalogo formatą.");
    }
    response.forEach(function (resource) {
      if (!resource || typeof resource.id !== "number" ||
          !Number.isSafeInteger(resource.id) || resource.id <= 0 ||
          typeof resource.name !== "string" || !resource.name.trim() ||
          (resource.description !== null && typeof resource.description !== "string") ||
          (resource.type !== "TICKET" && resource.type !== "GEAR") ||
          typeof resource.unitPrice !== "number" || !Number.isFinite(resource.unitPrice) ||
          resource.unitPrice < 0 ||
          typeof resource.totalCapacity !== "number" ||
          !Number.isSafeInteger(resource.totalCapacity) || resource.totalCapacity < 0) {
        throw new Error("Serveris grąžino netinkamą ištekliaus įrašą.");
      }
    });
    return response;
  }

  async function loadResources() {
    gearList.setAttribute("aria-busy", "true");
    setResourceStatus("Įkeliama įranga…");
    try {
      var catalog = validateResources(await window.bookingApi.getResources());
      ticketResources = catalog.filter(function (resource) { return resource.type === "TICKET"; });
      gearResources = catalog.filter(function (resource) { return resource.type === "GEAR"; });
      var removedSelections = window.resourceSelections.retain("TICKET",
        ticketResources.map(function (resource) { return resource.id; }));
      removedSelections += window.resourceSelections.retain("GEAR",
        gearResources.map(function (resource) { return resource.id; }));
      renderGearResources();
      if (removedSelections) {
        setResourceStatus(gearResources.length
          ? "Kai kurie anksčiau pasirinkti ištekliai nebeaktyvūs ir buvo pašalinti."
          : "Šiuo metu įrangos nėra. Anksčiau pasirinkti ištekliai nebeaktyvūs ir buvo pašalinti.");
      }
      refreshAvailability();
    } catch (error) {
      ticketResources = [];
      gearResources = [];
      gearItems = [];
      gearList.replaceChildren();
      gearList.removeAttribute("aria-busy");
      setResourceStatus("Nepavyko įkelti įrangos: " + error.message, true);
      state.availability = [];
      state.loading = false;
      showAvailabilityMessage("Pirmiausia įkelkite išteklių katalogą, kad galėtumėte patikrinti prieinamumą.");
      renderCalendar();
      renderSlots();
      update();
    }
  }

  function dayCell(date) {
    if (!date) {
      var empty = document.createElement("span");
      empty.className = "day is-empty";
      empty.setAttribute("aria-hidden", "true");
      return empty;
    }
    var dateValue = iso(date);
    var dateAvailability = availabilityForDate(dateValue);
    var availableSessions = dateAvailability.filter(function (entry) { return entry.available; });
    if (dateValue < iso(today) || availableSessions.length === 0) {
      var closed = document.createElement("span");
      closed.className = "day is-closed";
      var closedNumber = document.createElement("span");
      closedNumber.className = "day-num";
      closedNumber.textContent = String(date.getDate());
      var closedStatus = document.createElement("span");
      closedStatus.className = "day-sub";
      closedStatus.textContent = dateValue < iso(today)
        ? "Praėjo"
        : state.loading
          ? "Tikrinama"
          : dateAvailability.length
            ? "Vietų nėra"
            : "Nėra seansų";
      closed.append(closedNumber, closedStatus);
      return closed;
    }
    var label = document.createElement("label");
    label.className = "day";
    var input = document.createElement("input");
    input.type = "radio";
    input.name = "date";
    input.value = dateValue;
    input.checked = state.date === input.value;
    input.setAttribute("aria-label", formatDate(date));
    var number = document.createElement("span");
    number.className = "day-num";
    number.textContent = String(date.getDate());
    var status = document.createElement("span");
    status.className = "day-sub";
    status.textContent = availableSessions.length + " seans.";
    label.append(input, number, status);
    return label;
  }

  function renderCalendar() {
    var year = state.view.getFullYear();
    var month = state.view.getMonth();
    var count = new Date(year, month + 1, 0).getDate();
    var rows = [];
    var byWeek = {};

    for (var day = 1; day <= count; day++) {
      var date = new Date(year, month, day);
      var weekday = date.getDay();
      if (weekday !== 6 && weekday !== 0) continue;
      var key = day - (weekday === 0 ? 1 : 0);
      if (!byWeek[key]) {
        byWeek[key] = { sat: null, sun: null };
        rows.push(byWeek[key]);
      }
      byWeek[key][weekday === 6 ? "sat" : "sun"] = date;
    }

    grid.innerHTML = "";
    var legend = document.createElement("legend");
    legend.className = "sr-only";
    legend.textContent = "Šeštadienio ir sekmadienio datos";
    grid.appendChild(legend);
    rows.forEach(function (row) {
      grid.append(dayCell(row.sat), dayCell(row.sun));
    });

    title.textContent = cap(fmtMonth.format(state.view));
    prev.disabled = state.view <= minView;
    next.disabled = false;
  }

  function showAvailabilityMessage(message, needsLogin) {
    availabilityStatus.replaceChildren(document.createTextNode(message));
    if (needsLogin) {
      var loginLink = document.createElement("a");
      loginLink.href = "login.html";
      loginLink.textContent = " Prisijunkite.";
      availabilityStatus.appendChild(loginLink);
    }
  }

  function validateAvailabilityResponse(response) {
    if (!Array.isArray(response)) {
      throw new Error("Serveris grąžino netinkamą prieinamumo formatą.");
    }
    response.forEach(function (entry) {
      if (!entry || typeof entry.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(entry.date) ||
          iso(new Date(entry.date + "T00:00:00")) !== entry.date ||
          !Object.prototype.hasOwnProperty.call(SESSION_DEFINITIONS, entry.session) ||
          typeof entry.available !== "boolean" ||
          typeof entry.totalPrice !== "number" || !Number.isFinite(entry.totalPrice)) {
        throw new Error("Serveris grąžino netinkamą prieinamumo įrašą.");
      }
    });
    return response;
  }

  async function refreshAvailability() {
    window.clearTimeout(availabilityTimer);
    availabilityTimer = null;
    var requestId = ++state.requestId;

    var selection = buildAvailabilityItems();
    state.availability = [];
    if (selection.missing.length) {
      state.loading = false;
      state.date = null;
      state.slotId = "";
      showAvailabilityMessage("Kataloge nerasti šie pasirinkimai: " + selection.missing.join(", ") + ".");
      renderCalendar();
      renderSlots();
      update();
      return;
    }
    if (!selection.items.length || !selection.hasTickets) {
      state.loading = false;
      state.date = null;
      state.slotId = "";
      showAvailabilityMessage("Pasirinkite bent vieną pramogą ir nurodykite žmonių skaičių, kad patikrintumėte laisvas datas.");
      renderCalendar();
      renderSlots();
      update();
      return;
    }
    state.loading = true;
    showAvailabilityMessage("Tikrinamas prieinamumas…");
    renderCalendar();
    renderSlots();
    update();

    var range = rangeForView();
    try {
      var response = await window.bookingApi.getAvailability({
        items: selection.items,
        fromDate: range.fromDate,
        toDate: range.toDate
      });
      if (requestId !== state.requestId) return;
      state.availability = validateAvailabilityResponse(response);
      state.loading = false;

      var selectedDateEntries = state.date ? availabilityForDate(state.date) : [];
      if (state.date && !selectedDateEntries.some(function (entry) { return entry.available; })) {
        state.date = null;
        state.slotId = "";
      } else if (state.date) {
        var selectedEntry = selectedDateEntries.find(function (entry) {
          return entry.available && SESSION_DEFINITIONS[entry.session].id === state.slotId;
        });
        if (!selectedEntry) {
          var firstAvailable = selectedDateEntries.find(function (entry) { return entry.available; });
          state.slotId = firstAvailable ? SESSION_DEFINITIONS[firstAvailable.session].id : "";
        }
      }

      showAvailabilityMessage("Laisvų datų informacija atnaujinta iki " + range.toDate + ".");
      renderCalendar();
      renderSlots();
      update();
    } catch (error) {
      if (requestId !== state.requestId) return;
      state.availability = [];
      state.loading = false;
      state.date = null;
      state.slotId = "";
      showAvailabilityMessage(
        error.status === 401 || error.status === 403
          ? "Sesija baigėsi. Prisijunkite iš naujo, kad patikrintumėte datas."
          : "Nepavyko patikrinti laisvų datų: " + error.message,
        error.status === 401 || error.status === 403
      );
      renderCalendar();
      renderSlots();
      update();
    }
  }

  function scheduleAvailabilityRefresh() {
    window.clearTimeout(availabilityTimer);
    state.requestId += 1;
    state.availability = [];
    state.date = null;
    state.slotId = "";
    state.loading = true;
    showAvailabilityMessage("Tikrinamas prieinamumas…");
    renderCalendar();
    renderSlots();
    update();
    availabilityTimer = window.setTimeout(refreshAvailability, 300);
  }

  function readEquipment() {
    var lines = [];
    var total = 0;
    var equipment = [];
    gearItems.forEach(function (item) {
      var quantity = window.resourceSelections.getQuantities("GEAR")[item.dataset.id] || 0;
      var price = Number(item.dataset.price);
      item.classList.toggle("is-active", quantity > 0);
      if (quantity > 0) {
        total += quantity * price;
        lines.push(item.dataset.name + " × " + quantity);
        equipment.push({
          id: Number(item.dataset.id),
          name: item.dataset.name,
          quantity: quantity,
          priceEach: price
        });
      }
    });
    return { lines: lines, total: total, equipment: equipment };
  }

  function createSelection() {
    var checkedSlot = document.querySelector('#sessions input[name="session"]:checked');
    var availabilityItems = buildAvailabilityItems();
    var ticketQuantities = window.resourceSelections.getQuantities("TICKET");
    var selectedTickets = ticketResources.filter(function (resource) {
      return ticketQuantities[String(resource.id)] > 0;
    }).map(function (resource) {
      var quantity = ticketQuantities[String(resource.id)];
      return {
        id: resource.id,
        resourceId: resource.id,
        name: resource.name,
        quantity: quantity
      };
    });
    var selectedAvailability = checkedSlot && isWeekendDate(state.date)
      ? availabilityForDate(state.date).find(function (entry) {
        return entry.session === checkedSlot.dataset.apiSession && entry.available;
      })
      : null;
    var equipment = readEquipment();
    return {
      date: state.date,
      slotId: checkedSlot ? checkedSlot.value : "",
      session: checkedSlot ? checkedSlot.dataset.apiSession : "",
      sessionLabel: checkedSlot ? checkedSlot.dataset.label : "",
      startTime: checkedSlot ? checkedSlot.dataset.start : "",
      endTime: checkedSlot ? checkedSlot.dataset.end : "",
      numberOfPeople: availabilityItems.ticketCount,
      items: availabilityItems.items,
      ticketItems: selectedTickets,
      gearItems: equipment.equipment,
      estimatedTotal: selectedAvailability ? Number(selectedAvailability.totalPrice) : null
    };
  }

  function update() {
    var equipment = readEquipment();
    var availabilityItems = buildAvailabilityItems();
    var selectedSlot = document.querySelector('#sessions input[name="session"]:checked');
    var openDate = isWeekendDate(state.date);
    var selectedAvailability = selectedSlot && openDate
      ? availabilityForDate(state.date).find(function (entry) {
        return entry.session === selectedSlot.dataset.apiSession && entry.available;
      })
      : null;
    state.slotId = selectedSlot ? selectedSlot.value : "";
    var date = openDate
      ? new Date(Number(state.date.slice(0, 4)), Number(state.date.slice(5, 7)) - 1, Number(state.date.slice(8, 10)))
      : null;
    var partySize = availabilityItems.ticketCount;

    timeSub.textContent = date
      ? formatDate(date) + " · pasirinkto seanso prieinamumas"
      : "Pirmiausia pasirinkite datą ir patikrinkite laisvus seansus.";
    sumTitle.textContent = date && selectedSlot
      ? formatDate(date) + " · " + selectedSlot.dataset.label + " " + selectedSlot.dataset.start + "–" + selectedSlot.dataset.end
      : "Pasirinkite datą ir laiką";
    var summaryParts = [partySize + " asm."];
    if (equipment.lines.length) summaryParts.push("Įranga: " + equipment.lines.join(", "));
    if (selectedAvailability) {
      summaryParts.push("Iš viso: " + eur(Number(selectedAvailability.totalPrice)));
    }
    sumDetail.textContent = summaryParts.join(" · ");

    gearItems.forEach(function (item) {
      var quantity = window.resourceSelections.getQuantities("GEAR")[item.dataset.id] || 0;
      item.querySelector('[data-step="-1"]').disabled = quantity <= 0;
      item.querySelector('[data-step="1"]').disabled = quantity >= Number.MAX_SAFE_INTEGER;
    });

    var invalidQuantity = gearList.querySelector('[aria-invalid="true"]');
    submit.disabled = !(openDate && date && selectedSlot && selectedAvailability && partySize > 0 &&
      !state.loading && !invalidQuantity);
  }

  prev.addEventListener("click", function () {
    state.view = new Date(state.view.getFullYear(), state.view.getMonth() - 1, 1);
    state.date = null;
    state.slotId = "";
    renderCalendar();
    renderSlots();
    update();
    refreshAvailability();
  });
  next.addEventListener("click", function () {
    state.view = new Date(state.view.getFullYear(), state.view.getMonth() + 1, 1);
    state.date = null;
    state.slotId = "";
    renderCalendar();
    renderSlots();
    update();
    refreshAvailability();
  });
  grid.addEventListener("change", function (event) {
    if (event.target.name === "date") {
      state.date = event.target.value;
      state.slotId = "";
      renderSlots();
      update();
    }
  });

  sessionList.addEventListener("change", update);
  form.addEventListener("submit", function (event) {
    event.preventDefault();
    if (submit.disabled) return;
    try {
      sessionStorage.setItem(BOOKING_SELECTION_KEY, JSON.stringify(createSelection()));
    } catch (error) {
      console.error("Could not save the booking selection.", error);
      submitStatus.textContent = "Nepavyko išsaugoti pasirinkimo. Patikrinkite naršyklės saugyklą ir bandykite dar kartą.";
      return;
    }
    window.location.href = "confirmation.html";
  });

  renderSlots();
  renderCalendar();
  update();
  loadResources();
})();
