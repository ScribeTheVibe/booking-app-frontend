(function () {
  "use strict";

  var form = document.getElementById("booking-form");
  var list = document.getElementById("attractions-list");
  var status = document.getElementById("resource-status");
  var summaryTitle = document.querySelector("[data-summary-title]");
  var summaryDetail = document.querySelector("[data-summary-detail]");
  var submit = document.querySelector("[data-summary-submit]");
  var resources = [];
  var money = new Intl.NumberFormat("lt-LT", {
    style: "currency",
    currency: "EUR"
  });

  function formatMoney(amount) {
    return money.format(amount);
  }

  function setStatus(message, retry) {
    status.replaceChildren(document.createTextNode(message));
    if (retry) {
      var button = document.createElement("button");
      button.className = "btn btn-soft resource-retry";
      button.type = "button";
      button.textContent = "Bandyti dar kartą";
      button.addEventListener("click", loadResources);
      status.append(" ", button);
    }
  }

  function updateSummary() {
    var selections = window.resourceSelections.getQuantities("TICKET");
    var selected = resources.filter(function (resource) {
      return selections[String(resource.id)] > 0;
    });
    var count = selected.reduce(function (total, resource) {
      return total + selections[String(resource.id)];
    }, 0);
    var total = selected.reduce(function (sum, resource) {
      return sum + selections[String(resource.id)] * resource.unitPrice;
    }, 0);
    var invalid = list.querySelector('[aria-invalid="true"]');

    summaryTitle.textContent = "Pasirinkta bilietų: " + count;
    summaryDetail.textContent = count
      ? selected.map(function (resource) {
        return resource.name + " × " + selections[String(resource.id)];
      }).join(", ") + " · " + formatMoney(total)
      : "Pasirinkite norimus bilietus.";
    submit.disabled = count === 0 || Boolean(invalid) || list.getAttribute("aria-busy") === "true";
  }

  function saveQuantity(resource, input) {
    var quantity = input.value === "" ? 0 : Number(input.value);
    if (!Number.isSafeInteger(quantity) || quantity < 0) {
      input.setAttribute("aria-invalid", "true");
      input.setCustomValidity("Kiekis turi būti neneigiamas sveikasis skaičius.");
      updateSummary();
      return false;
    }
    input.removeAttribute("aria-invalid");
    input.setCustomValidity("");
    window.resourceSelections.setQuantity("TICKET", resource.id, quantity);
    var card = input.closest(".resource-card");
    card.querySelector('[data-step="-1"]').disabled = quantity === 0;
    card.querySelector('[data-step="1"]').disabled = quantity === Number.MAX_SAFE_INTEGER;
    updateSummary();
    return true;
  }

  function renderResource(resource, quantity) {
    var card = document.createElement("li");
    card.className = "card resource-card";
    card.dataset.resourceId = String(resource.id);

    var body = document.createElement("div");
    body.className = "card-body";
    var heading = document.createElement("div");
    heading.className = "card-head";
    var name = document.createElement("h2");
    name.textContent = resource.name;
    var price = document.createElement("p");
    price.className = "resource-price";
    price.textContent = formatMoney(resource.unitPrice) + " / vnt.";
    heading.append(name, price);
    body.appendChild(heading);

    if (resource.description) {
      var description = document.createElement("p");
      description.className = "card-text";
      description.textContent = resource.description;
      body.appendChild(description);
    }

    var controls = document.createElement("div");
    controls.className = "resource-controls";
    var label = document.createElement("label");
    label.htmlFor = "ticket-quantity-" + resource.id;
    label.textContent = "Kiekis";
    var stepper = document.createElement("div");
    stepper.className = "stepper";
    var decrement = document.createElement("button");
    decrement.className = "quantity-step";
    decrement.type = "button";
    decrement.dataset.step = "-1";
    decrement.textContent = "−";
    decrement.setAttribute("aria-label", resource.name + ": sumažinti kiekį");
    decrement.disabled = quantity === 0;
    var input = document.createElement("input");
    input.className = "resource-quantity";
    input.id = "ticket-quantity-" + resource.id;
    input.type = "number";
    input.inputMode = "numeric";
    input.min = "0";
    input.step = "1";
    input.value = String(quantity);
    input.setAttribute("aria-label", resource.name + " kiekis");
    var increment = document.createElement("button");
    increment.className = "quantity-step";
    increment.type = "button";
    increment.dataset.step = "1";
    increment.textContent = "+";
    increment.setAttribute("aria-label", resource.name + ": padidinti kiekį");
    increment.disabled = quantity === Number.MAX_SAFE_INTEGER;
    stepper.append(decrement, input, increment);
    controls.append(label, stepper);
    body.appendChild(controls);
    card.appendChild(body);

    input.addEventListener("input", function () {
      saveQuantity(resource, input);
    });
    input.addEventListener("change", function () {
      if (!saveQuantity(resource, input)) {
        input.value = String(window.resourceSelections.getQuantities("TICKET")[String(resource.id)] || 0);
        input.removeAttribute("aria-invalid");
        input.setCustomValidity("");
        updateSummary();
      }
    });
    stepper.addEventListener("click", function (event) {
      var button = event.target.closest("[data-step]");
      if (!button) return;
      var current = Number.isSafeInteger(Number(input.value)) && Number(input.value) >= 0
        ? Number(input.value)
        : window.resourceSelections.getQuantities("TICKET")[String(resource.id)] || 0;
      input.value = String(Math.max(0, current + Number(button.dataset.step)));
      saveQuantity(resource, input);
    });
    return card;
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
    return response.filter(function (resource) { return resource.type === "TICKET"; });
  }

  async function loadResources() {
    list.setAttribute("aria-busy", "true");
    list.replaceChildren();
    setStatus("Įkeliami bilietai…");
    summaryTitle.textContent = "Įkeliami bilietai…";
    summaryDetail.textContent = "";
    submit.disabled = true;
    try {
      resources = validateResources(await window.bookingApi.getResources());
      var removedSelections = window.resourceSelections.retain("TICKET", resources.map(function (resource) {
        return resource.id;
      }));
      list.removeAttribute("aria-busy");
      if (!resources.length) {
        setStatus("Šiuo metu bilietų nėra.");
        updateSummary();
        return;
      }
      var quantities = window.resourceSelections.getQuantities("TICKET");
      resources.forEach(function (resource) {
        list.appendChild(renderResource(resource, quantities[String(resource.id)] || 0));
      });
      setStatus(removedSelections
        ? "Kai kurie anksčiau pasirinkti bilietai nebeaktyvūs ir buvo pašalinti."
        : "");
      updateSummary();
    } catch (error) {
      list.removeAttribute("aria-busy");
      setStatus("Nepavyko įkelti bilietų: " + error.message, true);
      summaryTitle.textContent = "Bilietų įkelti nepavyko";
      summaryDetail.textContent = "Pabandykite dar kartą prieš tęsdami.";
      submit.disabled = true;
    }
  }

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    updateSummary();
    if (submit.disabled) return;
    window.location.href = "gear.html";
  });

  loadResources();
})();
