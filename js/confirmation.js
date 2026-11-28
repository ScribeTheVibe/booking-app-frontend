(function () {
  "use strict";

  var BOOKING_SELECTION_KEY = "dideles-akys-booking-selection";
  var SESSION_DETAILS = {
    MORNING: { label: "Rytas", start: "09:00", end: "13:00" },
    EVENING: { label: "Vakaras", start: "13:00", end: "17:00" },
    FULL_DAY: { label: "Visa diena", start: "09:00", end: "17:00" }
  };
  var STATUS_LABELS = {
    PENDING: "Laukiama patvirtinimo",
    CONFIRMED: "Patvirtinta",
    REJECTED: "Atmesta",
    DROPPED: "Nebegalioja",
    COMPLETED: "Įvykdyta"
  };
  var api = window.bookingApi;
  var draft = readDraft();
  var bookingId = new URLSearchParams(window.location.search).get("bookingId");
  var bookingInFlight = false;
  var content = document.getElementById("confirmation-content");
  var missingPanel = document.getElementById("draft-missing");
  var loginRequired = document.getElementById("login-required");
  var loginRequiredLink = document.getElementById("login-required-link");
  var registerRequiredLink = document.getElementById("register-required-link");
  var feedback = document.getElementById("feedback");
  var terms = document.getElementById("terms-accepted");
  var confirmButton = document.getElementById("confirm-button");
  var controls = document.getElementById("confirm-controls");
  var successPanel = document.getElementById("success-panel");
  var successHome = document.getElementById("success-home-link");

  function byId(id) { return document.getElementById(id); }

  function readDraft() {
    var value = sessionStorage.getItem(BOOKING_SELECTION_KEY);
    if (!value) return null;
    try {
      return JSON.parse(value);
    } catch (error) {
      console.error("Could not read the saved booking selection.", error);
      sessionStorage.removeItem(BOOKING_SELECTION_KEY);
      return null;
    }
  }

  function isValidDate(value) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    var parts = value.split("-").map(Number);
    var date = new Date(parts[0], parts[1] - 1, parts[2]);
    return date.getFullYear() === parts[0] &&
      date.getMonth() === parts[1] - 1 &&
      date.getDate() === parts[2];
  }

  function isWeekendDate(value) {
    if (!isValidDate(value)) return false;
    var date = new Date(value + "T00:00:00");
    return date.getDay() === 6 || date.getDay() === 0;
  }

  function isValidDraft(value) {
    return value && isWeekendDate(value.date) &&
      Object.prototype.hasOwnProperty.call(SESSION_DETAILS, value.session) &&
      Number.isSafeInteger(value.numberOfPeople) && value.numberOfPeople > 0 &&
      Array.isArray(value.items) && value.items.length > 0 &&
      value.items.every(function (item) {
        return item && Number.isSafeInteger(item.resourceId) && item.resourceId > 0 &&
          Number.isSafeInteger(item.quantity) && item.quantity > 0;
      }) &&
      Array.isArray(value.ticketItems) && value.ticketItems.length > 0 &&
      value.ticketItems.every(function (item) {
        return item && Number.isSafeInteger(item.resourceId) && item.resourceId > 0 &&
          typeof item.name === "string" && item.name.trim().length > 0 &&
          Number.isSafeInteger(item.quantity) && item.quantity > 0;
      }) &&
      Array.isArray(value.gearItems) &&
      value.gearItems.every(function (item) {
        return item && Number.isSafeInteger(item.id) && item.id > 0 &&
          typeof item.name === "string" && item.name.trim().length > 0 &&
          Number.isSafeInteger(item.quantity) && item.quantity > 0 &&
          typeof item.priceEach === "number" && Number.isFinite(item.priceEach) &&
          item.priceEach >= 0;
      }) &&
      Number.isFinite(value.estimatedTotal) && value.estimatedTotal >= 0;
  }

  function isValidBooking(value) {
    return value && (Number.isSafeInteger(value.id) && value.id > 0) &&
      isValidDate(value.date) &&
      Object.prototype.hasOwnProperty.call(SESSION_DETAILS, value.session) &&
      Number.isSafeInteger(value.numberOfPeople) && value.numberOfPeople > 0 &&
      Object.prototype.hasOwnProperty.call(STATUS_LABELS, value.status) &&
      typeof value.totalPrice === "number" && Number.isFinite(value.totalPrice) &&
      Array.isArray(value.items) && value.items.every(function (item) {
        return item && typeof item.name === "string" &&
          (item.type === "TICKET" || item.type === "GEAR") &&
          Number.isSafeInteger(item.quantity) && item.quantity > 0 &&
          typeof item.unitPrice === "number" && Number.isFinite(item.unitPrice);
      });
  }

  function formatMoney(amount) {
    return new Intl.NumberFormat("lt-LT", {
      style: "currency",
      currency: "EUR",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }).format(amount);
  }

  function formatDate(value) {
    var parts = value.split("-").map(Number);
    var date = new Date(parts[0], parts[1] - 1, parts[2]);
    return new Intl.DateTimeFormat("lt-LT", {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric"
    }).format(date);
  }

  function setFeedback(message) {
    feedback.textContent = message;
    feedback.hidden = !message;
  }

  function renderItems(ticketItems, gearItems, totalPrice) {
    var ticketLines = ticketItems.map(function (item) {
      return item.name + " × " + item.quantity;
    });
    byId("summary-attractions").textContent = ticketLines.join(", ");

    var equipmentList = byId("equipment-list");
    equipmentList.replaceChildren();
    byId("no-equipment").hidden = gearItems.length > 0;
    gearItems.forEach(function (item) {
      var unitPrice = typeof item.unitPrice === "number" ? item.unitPrice : item.priceEach;
      var row = document.createElement("li");
      row.className = "equipment-item";
      var description = document.createElement("span");
      var name = document.createElement("span");
      name.className = "equipment-name";
      name.textContent = item.name;
      var meta = document.createElement("span");
      meta.className = "equipment-meta";
      meta.textContent = item.quantity + " × " + formatMoney(unitPrice);
      description.append(name, meta);
      var price = document.createElement("span");
      price.className = "equipment-price";
      price.textContent = formatMoney(item.quantity * unitPrice);
      row.append(description, price);
      equipmentList.appendChild(row);
    });
    byId("grand-total").textContent = Number.isFinite(totalPrice)
      ? formatMoney(totalPrice)
      : "Bus apskaičiuota pateikus rezervaciją";
  }

  function renderDraft(value) {
    var session = SESSION_DETAILS[value.session];
    byId("summary-date").textContent = formatDate(value.date);
    byId("summary-slot").textContent = session.label + " · " + session.start + "–" + session.end;
    byId("summary-party").textContent = value.numberOfPeople + " asm.";
    renderItems(value.ticketItems, value.gearItems, value.estimatedTotal);
    byId("booking-next-steps").textContent =
      "Pasirinkimas dar nepateiktas. Pateikdami rezervaciją dar kartą patikrinsime vietų prieinamumą.";
  }

  function renderBooking(booking) {
    var session = SESSION_DETAILS[booking.session];
    var tickets = booking.items.filter(function (item) { return item.type === "TICKET"; });
    var equipment = booking.items.filter(function (item) { return item.type === "GEAR"; });
    byId("summary-date").textContent = formatDate(booking.date);
    byId("summary-slot").textContent = session.label + " · " + session.start + "–" + session.end;
    byId("summary-party").textContent = booking.numberOfPeople + " asm.";
    renderItems(tickets, equipment, booking.totalPrice);

    byId("booking-status").textContent = STATUS_LABELS[booking.status];
    byId("booking-reference").textContent = String(booking.id);
    byId("booking-next-steps").textContent = "Rezervacijos būseną ir išsamią informaciją rasite savo profilyje.";
    controls.hidden = true;
    successPanel.hidden = false;
    successHome.hidden = false;
    byId("success-title").focus();
    document.title = "Rezervacija pateikta – Didelės akys kalnų kurortas";
  }

  function loginUrl() {
    if (bookingId) {
      return "login.html?returnTo=" +
        encodeURIComponent("confirmation.html?bookingId=" + bookingId);
    }
    return "login.html?returnTo=" + encodeURIComponent("confirmation.html");
  }

  function requireLogin(allowRegistration) {
    loginRequiredLink.href = loginUrl();
    registerRequiredLink.hidden = !allowRegistration;
    loginRequired.hidden = false;
    if (allowRegistration) {
      registerRequiredLink.href =
        "register.html?returnTo=" + encodeURIComponent("confirmation.html");
    }
  }

  function updateConfirmButton() {
    confirmButton.disabled = !terms.checked || bookingInFlight;
  }

  async function submitBooking() {
    if (bookingInFlight || !terms.checked || !isValidDraft(draft)) return;
    if (!api.getToken()) {
      controls.hidden = true;
      requireLogin(true);
      loginRequired.scrollIntoView({ block: "nearest" });
      return;
    }

    bookingInFlight = true;
    confirmButton.disabled = true;
    confirmButton.textContent = "Pateikiama…";
    setFeedback("");
    try {
      var booking = await api.createBooking({
        date: draft.date,
        session: draft.session,
        items: draft.items
      });
      if (!isValidBooking(booking)) {
        throw new Error("Serveris grąžino netinkamą rezervacijos informaciją.");
      }

      bookingId = String(booking.id);
      window.history.replaceState(null, "", "confirmation.html?bookingId=" + encodeURIComponent(bookingId));
      sessionStorage.removeItem(BOOKING_SELECTION_KEY);
      window.resourceSelections.clear();
      renderBooking(booking);
    } catch (error) {
      if (error.status === 401 || error.status === 403) {
        controls.hidden = true;
        requireLogin(true);
        setFeedback("Prisijunkite iš naujo, kad galėtumėte pateikti rezervaciją.");
      } else if (error.status === 409) {
        setFeedback("Pasirinktos vietos ką tik užimtos. Grįžkite į datų pasirinkimą ir patikrinkite prieinamumą iš naujo.");
      } else {
        setFeedback("Nepavyko pateikti rezervacijos: " + error.message);
      }
    } finally {
      bookingInFlight = false;
      confirmButton.textContent = "Pateikti rezervaciją →";
      updateConfirmButton();
    }
  }

  async function loadBooking(id) {
    if (!/^[1-9]\d*$/.test(id)) {
      missingPanel.hidden = false;
      return;
    }
    if (!api.getToken()) {
      requireLogin(false);
      return;
    }

    content.hidden = false;
    controls.hidden = true;
    byId("validation-panel").hidden = true;
    setFeedback("Įkeliama rezervacija…");
    try {
      var booking = await api.getBooking(id);
      if (!isValidBooking(booking)) {
        throw new Error("Serveris grąžino netinkamą rezervacijos informaciją.");
      }
      setFeedback("");
      renderBooking(booking);
    } catch (error) {
      if (error.status === 401 || error.status === 403) {
        content.hidden = true;
        requireLogin(false);
      } else {
        setFeedback("Nepavyko įkelti rezervacijos: " + error.message);
      }
    }
  }

  if (bookingId) {
    loadBooking(bookingId);
  } else if (isValidDraft(draft)) {
    content.hidden = false;
    renderDraft(draft);
    if (api.getToken()) {
      updateConfirmButton();
    } else {
      controls.hidden = true;
      requireLogin(true);
    }
  } else {
    missingPanel.hidden = false;
  }

  terms.addEventListener("change", updateConfirmButton);
  confirmButton.addEventListener("click", submitBooking);
})();
