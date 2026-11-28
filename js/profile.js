(function () {
  "use strict";

  var api = window.bookingApi;
  var nameElement = document.getElementById("profile-name");
  var emailElement = document.getElementById("profile-email");
  var avatarElement = document.getElementById("profile-avatar");
  var listElement = document.getElementById("bookings-list");
  var emptyElement = document.getElementById("bookings-empty");
  var statusElement = document.getElementById("profile-status");
  var logoutButton = document.getElementById("logout-button");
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

  if (api.getToken() && window.bookingAuth.isAdmin()) {
    window.location.replace("admin-profile.html");
    return;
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

  function textElement(tagName, className, text) {
    var element = document.createElement(tagName);
    if (className) element.className = className;
    element.textContent = text;
    return element;
  }

  function setStatus(message, requiresLogin, retry) {
    statusElement.replaceChildren(document.createTextNode(message));
    if (requiresLogin) {
      var loginLink = document.createElement("a");
      loginLink.href = "login.html";
      loginLink.textContent = " Prisijunkite.";
      statusElement.appendChild(loginLink);
    }
    if (retry) {
      var button = document.createElement("button");
      button.className = "btn btn-soft resource-retry";
      button.type = "button";
      button.textContent = "Bandyti dar kartą";
      button.addEventListener("click", loadProfile);
      statusElement.append(" ", button);
    }
  }

  function renderBooking(booking, email) {
    var session = SESSION_DETAILS[booking.session];
    var tickets = booking.items.filter(function (item) { return item.type === "TICKET"; });
    var equipmentItems = booking.items.filter(function (item) { return item.type === "GEAR"; });
    var ticketNames = tickets.map(function (item) {
      return item.name + " × " + item.quantity;
    });
    var title = ticketNames.length ? ticketNames.join(", ") : "Kalnų diena";
    var card = document.createElement("article");
    card.className = "booking-card";

    var statusRow = document.createElement("div");
    statusRow.className = "booking-card-status";
    statusRow.append(
      textElement(
        "span",
        "booking-status booking-status--" + booking.status.toLowerCase(),
        STATUS_LABELS[booking.status] || booking.status
      ),
      textElement("span", "booking-reference", "Nr. " + booking.id)
    );

    var body = document.createElement("div");
    body.className = "booking-card-body";
    var main = document.createElement("div");
    main.append(
      textElement("h3", "", title),
      textElement("p", "muted", formatDate(booking.date) + " · " + session.label)
    );

    var meta = document.createElement("dl");
    meta.className = "booking-meta";
    [
      ["Laikas", session.start + "–" + session.end],
      ["Žmonių skaičius", booking.numberOfPeople + " asm."],
      ["Bilietai", ticketNames.length ? ticketNames.join(", ") : "Nenurodyta"],
      ["El. paštas", email || "Nenurodytas"]
    ].forEach(function (entry) {
      var item = document.createElement("div");
      item.append(
        textElement("dt", "", entry[0]),
        textElement("dd", "", entry[1])
      );
      meta.appendChild(item);
    });
    main.appendChild(meta);

    var equipment = document.createElement("div");
    equipment.className = "booking-equipment";
    equipment.appendChild(textElement("h3", "", "Nuomojama įranga"));
    if (equipmentItems.length) {
      equipmentItems.forEach(function (item) {
        equipment.appendChild(textElement(
          "p",
          "",
          item.quantity + " × " + item.name + " · " + formatMoney(item.lineTotal)
        ));
      });
    } else {
      equipment.appendChild(textElement("p", "", "Įranga nenuomojama"));
    }

    var total = document.createElement("div");
    total.className = "booking-total";
    total.append(
      textElement("span", "", "Iš viso"),
      textElement("strong", "", formatMoney(booking.totalPrice))
    );

    body.append(main, equipment, total);
    card.append(statusRow, body);
    listElement.appendChild(card);
  }

  function renderProfile(user) {
    var name = [user.firstName, user.lastName].filter(Boolean).join(" ").trim();
    nameElement.textContent = name || "keliautojai";
    emailElement.textContent = user.email || "";
    avatarElement.textContent = (name || "D").charAt(0).toUpperCase();
  }

  async function loadProfile() {
    listElement.replaceChildren();
    emptyElement.hidden = true;
    if (!api.getToken()) {
      setStatus("Norėdami peržiūrėti savo rezervacijas, prisijunkite.", true);
      return;
    }

    setStatus("Įkeliama paskyra ir rezervacijos…");
    try {
      var results = await Promise.all([api.getCurrentUser(), api.getBookings()]);
      var user = results[0];
      var bookings = results[1];
      if (!user || !Array.isArray(bookings)) {
        throw new Error("Serveris grąžino netinkamą paskyros arba rezervacijų formatą.");
      }
      renderProfile(user);
      if (!bookings.length) {
        emptyElement.hidden = false;
        setStatus("");
        return;
      }

      var details = await Promise.all(bookings.map(function (booking) {
        if (!booking || !Number.isSafeInteger(booking.id) || booking.id <= 0) {
          throw new Error("Serveris grąžino netinkamą rezervacijos įrašą.");
        }
        return api.getBooking(booking.id);
      }));
      details.forEach(function (booking) {
        if (!booking || !Array.isArray(booking.items) ||
            !Object.prototype.hasOwnProperty.call(STATUS_LABELS, booking.status) ||
            !Object.prototype.hasOwnProperty.call(SESSION_DETAILS, booking.session) ||
            !Number.isFinite(booking.totalPrice)) {
          throw new Error("Serveris grąžino netinkamą rezervacijos informaciją.");
        }
        renderBooking(booking, user.email);
      });
      setStatus("");
    } catch (error) {
      setStatus(
        "Nepavyko įkelti rezervacijų: " + error.message,
        error.status === 401 || error.status === 403,
        error.status !== 401 && error.status !== 403
      );
    }
  }

  logoutButton.addEventListener("click", function () {
    localStorage.removeItem("authToken");
    sessionStorage.removeItem("authToken");
    window.dispatchEvent(new Event("dideles-akys-auth-changed"));
    window.location.href = "index.html";
  });

  loadProfile();
})();
