(function () {
  "use strict";

  var api = window.bookingApi;
  var calendarGrid = document.getElementById("admin-calendar-grid");
  var monthTitle = document.getElementById("calendar-month");
  var previousMonthButton = document.getElementById("calendar-prev");
  var nextMonthButton = document.getElementById("calendar-next");
  var totalCountElement = document.getElementById("admin-booking-count");
  var dayTitle = document.getElementById("admin-day-title");
  var dayCountElement = document.getElementById("admin-day-count");
  var listElement = document.getElementById("admin-bookings-list");
  var detailPanel = document.getElementById("admin-booking-detail");
  var detailTitle = document.getElementById("admin-booking-detail-title");
  var detailStatus = document.getElementById("admin-booking-detail-status");
  var detailMetadata = document.getElementById("admin-booking-detail-meta");
  var detailItems = document.getElementById("admin-booking-detail-items");
  var detailTotal = document.getElementById("admin-booking-detail-total");
  var closeDetailButton = document.getElementById("close-booking-detail");
  var userButton = document.getElementById("admin-booking-user-button");
  var userPanel = document.getElementById("admin-booking-user");
  var userStatus = document.getElementById("admin-booking-user-status");
  var userMetadata = document.getElementById("admin-booking-user-meta");
  var emptyElement = document.getElementById("admin-bookings-empty");
  var statusElement = document.getElementById("admin-profile-status");
  var logoutButton = document.getElementById("logout-button");
  var bookings = [];
  var bookingsByDate = Object.create(null);
  var today = new Date();
  var calendarView = new Date(today.getFullYear(), today.getMonth(), 1);
  var selectedDate = "";
  var selectedBookingId = null;
  var detailRequestId = 0;
  var userRequestId = 0;
  var monthFormatter = new Intl.DateTimeFormat("lt-LT", { month: "long", year: "numeric" });
  var STATUS_LABELS = {
    PENDING: "Laukiama patvirtinimo",
    CONFIRMED: "Patvirtinta",
    REJECTED: "Atmesta",
    DROPPED: "Nebegalioja",
    COMPLETED: "Įvykdyta"
  };
  var SESSION_DETAILS = {
    MORNING: { label: "Rytas", start: "09:00", end: "13:00" },
    EVENING: { label: "Vakaras", start: "13:00", end: "17:00" },
    FULL_DAY: { label: "Visa diena", start: "09:00", end: "17:00" }
  };

  if (!api.getToken()) {
    window.location.replace("login.html?returnTo=admin-profile.html");
    return;
  }
  if (!window.bookingAuth.isAdmin()) {
    window.location.replace("profile.html");
    return;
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

  function bookingCountLabel(count) {
    var lastTwoDigits = count % 100;
    var lastDigit = count % 10;
    var noun = lastTwoDigits >= 11 && lastTwoDigits <= 19
      ? "rezervacijų"
      : lastDigit === 1
        ? "rezervacija"
        : lastDigit >= 2 && lastDigit <= 9
          ? "rezervacijos"
          : "rezervacijų";
    return count + " " + noun;
  }

  function formatMoney(amount) {
    return new Intl.NumberFormat("lt-LT", {
      style: "currency",
      currency: "EUR",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }).format(amount);
  }

  function isValidDate(value) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    var parts = value.split("-").map(Number);
    var date = new Date(parts[0], parts[1] - 1, parts[2]);
    return date.getFullYear() === parts[0] &&
      date.getMonth() === parts[1] - 1 &&
      date.getDate() === parts[2];
  }

  function isValidBooking(booking) {
    return booking && Number.isSafeInteger(booking.id) && booking.id > 0 &&
      isValidDate(booking.date) &&
      Object.prototype.hasOwnProperty.call(SESSION_DETAILS, booking.session) &&
      Number.isSafeInteger(booking.numberOfPeople) && booking.numberOfPeople > 0 &&
      Object.prototype.hasOwnProperty.call(STATUS_LABELS, booking.status);
  }

  function isValidBookingDetail(booking) {
    return isValidBooking(booking) &&
      Number.isSafeInteger(booking.userId) && booking.userId > 0 &&
      typeof booking.totalPrice === "number" && Number.isFinite(booking.totalPrice) &&
      booking.totalPrice >= 0 &&
      Array.isArray(booking.items) && booking.items.every(function (item) {
        return item && Number.isSafeInteger(item.resourceId) && item.resourceId > 0 &&
          typeof item.name === "string" && item.name.length > 0 &&
          (item.type === "TICKET" || item.type === "GEAR") &&
          Number.isSafeInteger(item.quantity) && item.quantity > 0 &&
          typeof item.unitPrice === "number" && Number.isFinite(item.unitPrice) &&
          item.unitPrice >= 0 &&
          typeof item.lineTotal === "number" && Number.isFinite(item.lineTotal) &&
          item.lineTotal >= 0;
      });
  }

  function isValidAdminUser(user, expectedId) {
    function isOptionalString(value) {
      return value === null || typeof value === "string";
    }

    return user && Number.isSafeInteger(user.id) && user.id === expectedId &&
      isOptionalString(user.firstName) &&
      isOptionalString(user.lastName) &&
      isOptionalString(user.email) &&
      isOptionalString(user.phone) &&
      typeof user.admin === "boolean" &&
      isOptionalString(user.createdAt) &&
      isOptionalString(user.deletedAt);
  }

  function textElement(tagName, className, text) {
    var element = document.createElement(tagName);
    if (className) element.className = className;
    element.textContent = text;
    return element;
  }

  function renderBooking(booking) {
    var session = SESSION_DETAILS[booking.session];
    var card = document.createElement("article");
    card.className = "booking-card admin-booking-card";
    card.dataset.bookingId = String(booking.id);
    card.tabIndex = 0;
    card.setAttribute("role", "button");
    card.setAttribute("aria-controls", "admin-booking-detail");
    card.setAttribute("aria-expanded", String(selectedBookingId === booking.id));
    card.setAttribute(
      "aria-label",
      "Peržiūrėti rezervaciją Nr. " + booking.id + ", " + formatDate(booking.date) +
        ", " + session.label + " " + session.start + "–" + session.end +
        ", " + booking.numberOfPeople + " asm., " + STATUS_LABELS[booking.status]
    );
    card.addEventListener("click", function () {
      loadBookingDetails(booking.id);
    });
    card.addEventListener("keydown", function (event) {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        loadBookingDetails(booking.id);
      }
    });

    var statusRow = document.createElement("div");
    statusRow.className = "booking-card-status";
    statusRow.append(
      textElement(
        "span",
        "booking-status booking-status--" + booking.status.toLowerCase(),
        STATUS_LABELS[booking.status]
      ),
      textElement("span", "booking-reference", "Nr. " + booking.id)
    );

    var body = document.createElement("div");
    body.className = "booking-card-body";
    var main = document.createElement("div");
    main.append(
      textElement("h3", "", "Rezervacija Nr. " + booking.id),
      textElement("p", "muted", formatDate(booking.date))
    );

    var details = document.createElement("dl");
    details.className = "booking-meta";
    [
      ["Laikas", session.label + " · " + session.start + "–" + session.end],
      ["Žmonių skaičius", booking.numberOfPeople + " asm."]
    ].forEach(function (entry) {
      var item = document.createElement("div");
      item.append(
        textElement("dt", "", entry[0]),
        textElement("dd", "", entry[1])
      );
      details.appendChild(item);
    });

    body.append(main, details);
    card.append(statusRow, body);
    listElement.appendChild(card);
  }

  function closeBookingDetail() {
    detailRequestId += 1;
    clearBookingUser();
    selectedBookingId = null;
    detailPanel.hidden = true;
    detailPanel.removeAttribute("aria-busy");
    detailStatus.replaceChildren();
    detailMetadata.replaceChildren();
    detailItems.replaceChildren();
    detailTotal.replaceChildren();
    listElement.querySelectorAll(".admin-booking-card").forEach(function (card) {
      card.classList.remove("is-expanded");
      card.setAttribute("aria-expanded", "false");
      card.removeAttribute("aria-busy");
    });
  }

  function appendMetadataRow(label, value) {
    var row = document.createElement("div");
    row.append(
      textElement("dt", "", label),
      textElement("dd", "", value)
    );
    detailMetadata.appendChild(row);
  }

  function renderBookingDetail(booking) {
    var session = SESSION_DETAILS[booking.session];
    detailTitle.textContent = "Rezervacija Nr. " + booking.id;
    appendMetadataRow("Data", formatDate(booking.date));
    appendMetadataRow("Laikas", session.label + " · " + session.start + "–" + session.end);
    appendMetadataRow("Žmonių skaičius", booking.numberOfPeople + " asm.");
    appendMetadataRow("Būsena", STATUS_LABELS[booking.status]);
    appendMetadataRow("Naudotojo ID", String(booking.userId));
    userButton.dataset.userId = String(booking.userId);
    userButton.textContent = "Peržiūrėti naudotoją #" + booking.userId;
    userButton.setAttribute("aria-expanded", "false");
    userButton.hidden = false;

    booking.items.forEach(function (item) {
      var row = document.createElement("li");
      row.className = "admin-detail-item";
      var description = document.createElement("span");
      description.append(
        textElement("span", "", item.name),
        textElement(
          "span",
          "admin-detail-item-meta",
          (item.type === "TICKET" ? "Bilietas" : "Įranga") + " · " +
            item.quantity + " × " + formatMoney(item.unitPrice)
        )
      );
      row.append(
        description,
        textElement("strong", "", formatMoney(item.lineTotal))
      );
      detailItems.appendChild(row);
    });

    detailTotal.append(
      textElement("span", "", "Iš viso"),
      textElement("strong", "", formatMoney(booking.totalPrice))
    );
  }

  function clearBookingUser() {
    userRequestId += 1;
    userButton.hidden = true;
    userButton.removeAttribute("data-user-id");
    userButton.setAttribute("aria-expanded", "false");
    userButton.textContent = "Peržiūrėti naudotoją";
    userPanel.hidden = true;
    userPanel.removeAttribute("aria-busy");
    userStatus.replaceChildren();
    userMetadata.replaceChildren();
  }

  function appendUserMetadataRow(label, value) {
    var row = document.createElement("div");
    row.append(
      textElement("dt", "", label),
      textElement("dd", "", value)
    );
    userMetadata.appendChild(row);
  }

  function renderAdminUser(user) {
    var name = [user.firstName, user.lastName].filter(Boolean).join(" ").trim();
    appendUserMetadataRow("Naudotojo ID", String(user.id));
    appendUserMetadataRow("Vardas", name || "Nenurodyta");
    appendUserMetadataRow("El. paštas", user.email || "Nenurodytas");
    appendUserMetadataRow("Telefonas", user.phone || "Nenurodytas");
    appendUserMetadataRow("Paskyros tipas", user.admin ? "Administratorius" : "Klientas");
    appendUserMetadataRow("Paskyros būsena", user.deletedAt ? "Pašalinta" : "Aktyvi");
  }

  function showUserError(message, retry, requiresLogin) {
    userStatus.replaceChildren(document.createTextNode(message));
    if (requiresLogin) {
      var loginLink = document.createElement("a");
      loginLink.href = "login.html?returnTo=admin-profile.html";
      loginLink.textContent = " Prisijunkite iš naujo.";
      userStatus.appendChild(loginLink);
    } else if (retry) {
      var retryButton = document.createElement("button");
      retryButton.className = "btn btn-soft resource-retry";
      retryButton.type = "button";
      retryButton.textContent = "Bandyti dar kartą";
      retryButton.addEventListener("click", loadBookingUser);
      userStatus.append(" ", retryButton);
    }
  }

  async function loadBookingUser() {
    var userId = Number(userButton.dataset.userId);
    var requestId = ++userRequestId;
    userPanel.hidden = false;
    userPanel.setAttribute("aria-busy", "true");
    userButton.setAttribute("aria-expanded", "true");
    userButton.textContent = "Slėpti naudotoją #" + userId;
    userStatus.textContent = "Įkeliama naudotojo informacija…";
    userMetadata.replaceChildren();
    try {
      var user = await api.getAdminUser(userId);
      if (requestId !== userRequestId) return;
      if (!isValidAdminUser(user, userId)) {
        throw new Error("Serveris grąžino netinkamą naudotojo informaciją.");
      }
      renderAdminUser(user);
      userStatus.textContent = "";
      userPanel.removeAttribute("aria-busy");
      document.getElementById("admin-booking-user-title").focus();
    } catch (error) {
      if (requestId !== userRequestId) return;
      userPanel.removeAttribute("aria-busy");
      if (error.status === 401) {
        showUserError("Prisijungimo sesija nebegalioja.", false, true);
      } else if (error.status === 403) {
        showUserError("Jūsų paskyrai nesuteikta teisė peržiūrėti naudotojo informaciją.");
      } else {
        showUserError("Nepavyko įkelti naudotojo informacijos: " + error.message, true);
      }
    }
  }

  function toggleBookingUser() {
    if (userPanel.hidden) {
      loadBookingUser();
      return;
    }

    userRequestId += 1;
    userPanel.hidden = true;
    userPanel.removeAttribute("aria-busy");
    userButton.setAttribute("aria-expanded", "false");
    userButton.textContent = "Peržiūrėti naudotoją #" + userButton.dataset.userId;
  }

  function showDetailError(message, bookingId, retry, requiresLogin) {
    detailStatus.replaceChildren(document.createTextNode(message));
    if (requiresLogin) {
      var loginLink = document.createElement("a");
      loginLink.href = "login.html?returnTo=admin-profile.html";
      loginLink.textContent = " Prisijunkite iš naujo.";
      detailStatus.appendChild(loginLink);
    } else if (retry) {
      var retryButton = document.createElement("button");
      retryButton.className = "btn btn-soft resource-retry";
      retryButton.type = "button";
      retryButton.textContent = "Bandyti dar kartą";
      retryButton.addEventListener("click", function () {
        loadBookingDetails(bookingId);
      });
      detailStatus.append(" ", retryButton);
    }
  }

  async function loadBookingDetails(bookingId) {
    var requestId = ++detailRequestId;
    clearBookingUser();
    selectedBookingId = bookingId;
    detailPanel.hidden = false;
    detailPanel.setAttribute("aria-busy", "true");
    detailTitle.textContent = "Rezervacija Nr. " + bookingId;
    detailStatus.textContent = "Įkeliama rezervacijos informacija…";
    detailMetadata.replaceChildren();
    detailItems.replaceChildren();
    detailTotal.replaceChildren();
    listElement.querySelectorAll(".admin-booking-card").forEach(function (card) {
      var isSelected = Number(card.dataset.bookingId) === bookingId;
      card.classList.toggle("is-expanded", isSelected);
      card.setAttribute("aria-expanded", String(isSelected));
      if (isSelected) card.setAttribute("aria-busy", "true");
      else card.removeAttribute("aria-busy");
    });

    try {
      var booking = await api.getAdminBooking(bookingId);
      if (requestId !== detailRequestId) return;
      if (!isValidBookingDetail(booking)) {
        throw new Error("Serveris grąžino netinkamą rezervacijos informaciją.");
      }
      renderBookingDetail(booking);
      detailStatus.textContent = "";
      detailPanel.removeAttribute("aria-busy");
      detailTitle.focus();
      listElement.querySelectorAll(".admin-booking-card").forEach(function (card) {
        card.removeAttribute("aria-busy");
      });
    } catch (error) {
      if (requestId !== detailRequestId) return;
      detailPanel.removeAttribute("aria-busy");
      listElement.querySelectorAll(".admin-booking-card").forEach(function (card) {
        card.removeAttribute("aria-busy");
      });
      if (error.status === 401) {
        showDetailError("Prisijungimo sesija nebegalioja.", bookingId, false, true);
      } else if (error.status === 403) {
        showDetailError("Jūsų paskyrai nesuteikta teisė peržiūrėti šios rezervacijos.", bookingId);
      } else {
        showDetailError("Nepavyko įkelti išsamios rezervacijos: " + error.message, bookingId, true);
      }
    }
  }

  function createDayButton(date) {
    var dateValue = [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, "0"),
      String(date.getDate()).padStart(2, "0")
    ].join("-");
    var dayBookings = bookingsByDate[dateValue] || [];
    var button = document.createElement("button");
    button.className = "admin-calendar-day";
    button.type = "button";
    button.disabled = dayBookings.length === 0;
    button.setAttribute("aria-pressed", String(selectedDate === dateValue));
    button.setAttribute(
      "aria-label",
      formatDate(dateValue) + ", " + (dayBookings.length
        ? bookingCountLabel(dayBookings.length)
        : "rezervacijų nėra")
    );

    var number = textElement("span", "admin-calendar-day-number", String(date.getDate()));
    button.appendChild(number);
    if (dayBookings.length) {
      button.classList.add("has-bookings");
      button.classList.toggle("is-selected", selectedDate === dateValue);
      button.appendChild(textElement(
        "span",
        "admin-calendar-day-count",
        dayBookings.length + " rez."
      ));
      button.addEventListener("click", function () {
        selectedDate = dateValue;
        renderCalendar();
        renderSelectedDay();
        var selectedButton = calendarGrid.querySelector(".admin-calendar-day.is-selected");
        if (selectedButton) selectedButton.focus();
      });
    }
    return button;
  }

  function renderCalendar() {
    var year = calendarView.getFullYear();
    var month = calendarView.getMonth();
    var daysInMonth = new Date(year, month + 1, 0).getDate();
    var leadingBlanks = (new Date(year, month, 1).getDay() + 6) % 7;
    var cells = leadingBlanks + daysInMonth;
    var totalCells = Math.ceil(cells / 7) * 7;
    var monthLabel = monthFormatter.format(calendarView);
    monthTitle.textContent = monthLabel.charAt(0).toLocaleUpperCase("lt-LT") + monthLabel.slice(1);
    calendarGrid.replaceChildren();

    for (var blank = 0; blank < leadingBlanks; blank++) {
      var emptyCell = document.createElement("span");
      emptyCell.className = "admin-calendar-blank";
      emptyCell.setAttribute("aria-hidden", "true");
      calendarGrid.appendChild(emptyCell);
    }
    for (var day = 1; day <= daysInMonth; day++) {
      calendarGrid.appendChild(createDayButton(new Date(year, month, day)));
    }
    for (var trailing = cells; trailing < totalCells; trailing++) {
      var trailingCell = document.createElement("span");
      trailingCell.className = "admin-calendar-blank";
      trailingCell.setAttribute("aria-hidden", "true");
      calendarGrid.appendChild(trailingCell);
    }
  }

  function renderSelectedDay() {
    closeBookingDetail();
    listElement.replaceChildren();
    if (!selectedDate) {
      dayTitle.textContent = "Pasirinkite pažymėtą dieną";
      dayCountElement.textContent = "";
      return;
    }

    var dayBookings = bookingsByDate[selectedDate] || [];
    dayTitle.textContent = formatDate(selectedDate);
    dayCountElement.textContent = bookingCountLabel(dayBookings.length);
    dayBookings.forEach(renderBooking);
  }

  function setStatus(message, retry) {
    statusElement.replaceChildren(document.createTextNode(message));
    if (retry) {
      var button = document.createElement("button");
      button.className = "btn btn-soft resource-retry";
      button.type = "button";
      button.textContent = "Bandyti dar kartą";
      button.addEventListener("click", loadBookings);
      statusElement.append(" ", button);
    }
  }

  function showLoginMessage(message) {
    statusElement.replaceChildren(document.createTextNode(message));
    var link = document.createElement("a");
    link.href = "login.html?returnTo=admin-profile.html";
    link.textContent = " Prisijunkite iš naujo.";
    statusElement.appendChild(link);
  }

  async function loadBookings() {
    closeBookingDetail();
    listElement.replaceChildren();
    emptyElement.hidden = true;
    totalCountElement.textContent = "";
    setStatus("Įkeliamos visos rezervacijos…");
    try {
      var result = await api.getAdminBookings();
      if (!Array.isArray(result) || !result.every(isValidBooking)) {
        throw new Error("Serveris grąžino netinkamą rezervacijų sąrašą.");
      }
      bookings = result;
      bookingsByDate = Object.create(null);
      bookings.forEach(function (booking) {
        if (!bookingsByDate[booking.date]) bookingsByDate[booking.date] = [];
        bookingsByDate[booking.date].push(booking);
      });
      if (!bookingsByDate[selectedDate]) selectedDate = "";
      totalCountElement.textContent = "Iš viso: " + bookingCountLabel(bookings.length);
      renderCalendar();
      renderSelectedDay();
      if (!bookings.length) {
        emptyElement.hidden = false;
        setStatus("");
        return;
      }
      setStatus("");
    } catch (error) {
      if (error.status === 401) {
        showLoginMessage("Prisijungimo sesija nebegalioja.");
      } else if (error.status === 403) {
        setStatus("Jūsų paskyrai nesuteikta teisė peržiūrėti visas rezervacijas.");
      } else {
        setStatus("Nepavyko įkelti rezervacijų: " + error.message, true);
      }
    }
  }

  logoutButton.addEventListener("click", function () {
    localStorage.removeItem("authToken");
    sessionStorage.removeItem("authToken");
    window.dispatchEvent(new Event("dideles-akys-auth-changed"));
    window.location.href = "index.html";
  });

  previousMonthButton.addEventListener("click", function () {
    calendarView = new Date(calendarView.getFullYear(), calendarView.getMonth() - 1, 1);
    selectedDate = "";
    renderCalendar();
    renderSelectedDay();
  });

  nextMonthButton.addEventListener("click", function () {
    calendarView = new Date(calendarView.getFullYear(), calendarView.getMonth() + 1, 1);
    selectedDate = "";
    renderCalendar();
    renderSelectedDay();
  });

  closeDetailButton.addEventListener("click", function () {
    var trigger = listElement.querySelector('[data-booking-id="' + selectedBookingId + '"]');
    closeBookingDetail();
    if (trigger) trigger.focus();
  });

  userButton.addEventListener("click", toggleBookingUser);

  renderCalendar();
  renderSelectedDay();
  loadBookings();
})();
