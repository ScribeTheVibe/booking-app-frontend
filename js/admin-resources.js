(function () {
  "use strict";

  var api = window.bookingApi;
  var form = document.getElementById("admin-resource-form");
  var nameInput = document.getElementById("resource-name");
  var descriptionInput = document.getElementById("resource-description");
  var typeInput = document.getElementById("resource-type");
  var priceInput = document.getElementById("resource-price");
  var capacityInput = document.getElementById("resource-capacity");
  var statusElement = document.getElementById("admin-resource-status");
  var listStatusElement = document.getElementById("admin-resource-list-status");
  var resourceList = document.getElementById("admin-resource-list");
  var formTitle = document.getElementById("create-resource-title");
  var submitButton = form.querySelector('button[type="submit"]');
  var cancelEditButton = document.getElementById("cancel-resource-edit");
  var logoutButton = document.getElementById("logout-button");
  var editingResource = null;
  var money = new Intl.NumberFormat("lt-LT", {
    style: "currency",
    currency: "EUR"
  });

  if (!api.getToken()) {
    window.location.replace("login.html?returnTo=admin-resources.html");
    return;
  }
  if (!window.bookingAuth.isAdmin()) {
    window.location.replace("profile.html");
    return;
  }

  function setStatus(element, message, state) {
    element.textContent = message;
    element.dataset.state = state || "";
  }

  function setSubmitLoading(loading) {
    submitButton.disabled = loading;
    cancelEditButton.disabled = loading;
    submitButton.textContent = loading
      ? (editingResource ? "Išsaugoma…" : "Kuriama…")
      : (editingResource ? "Išsaugoti pakeitimus" : "Sukurti išteklių");
    submitButton.setAttribute("aria-busy", String(loading));
  }

  function showLoginMessage(element) {
    element.dataset.state = "error";
    element.replaceChildren(document.createTextNode("Prisijungimo sesija nebegalioja."));
    var link = document.createElement("a");
    link.href = "login.html?returnTo=admin-resources.html";
    link.textContent = " Prisijunkite iš naujo.";
    element.appendChild(link);
  }

  function validateResource(resource) {
    if (!resource || !Number.isSafeInteger(resource.id) || resource.id <= 0 ||
        typeof resource.name !== "string" ||
        (resource.description !== null && typeof resource.description !== "string") ||
        (resource.type !== "TICKET" && resource.type !== "GEAR") ||
        typeof resource.unitPrice !== "number" || !Number.isFinite(resource.unitPrice) ||
        !Number.isSafeInteger(resource.totalCapacity) || resource.totalCapacity < 0 ||
        typeof resource.active !== "boolean" ||
        !Number.isInteger(resource.version) || resource.version < 0) {
      throw new Error("Serveris grąžino netinkamą ištekliaus informaciją.");
    }
    return resource;
  }

  function makeTextElement(tagName, className, text) {
    var element = document.createElement(tagName);
    element.className = className;
    element.textContent = text;
    return element;
  }

  function renderResource(resource) {
    var item = document.createElement("li");
    item.className = "admin-resource-item";

    var details = document.createElement("div");
    details.className = "admin-resource-details";
    var titleRow = document.createElement("div");
    titleRow.className = "admin-resource-title-row";
    titleRow.appendChild(makeTextElement("h3", "", resource.name));
    titleRow.appendChild(makeTextElement(
      "span",
      "admin-resource-badge" + (resource.active ? " is-active" : ""),
      resource.active ? "Aktyvus" : "Deaktyvuotas"
    ));
    details.appendChild(titleRow);

    var type = resource.type === "TICKET" ? "Bilietas" : "Įranga";
    var description = resource.description ? " · " + resource.description : "";
    details.appendChild(makeTextElement(
      "p",
      "muted",
      type + " · " + money.format(resource.unitPrice) +
        " / vnt. · Kiekis: " + resource.totalCapacity + description
    ));

    var actions = document.createElement("div");
    actions.className = "admin-resource-item-actions";

    var editButton = document.createElement("button");
    editButton.type = "button";
    editButton.className = "btn btn-soft";
    editButton.textContent = "Redaguoti";
    editButton.addEventListener("click", function () {
      beginEdit(resource);
    });
    actions.appendChild(editButton);

    var activeButton = document.createElement("button");
    activeButton.type = "button";
    activeButton.className = resource.active ? "btn btn-danger" : "btn btn-soft";
    activeButton.textContent = resource.active ? "Deaktyvuoti" : "Aktyvuoti";
    activeButton.addEventListener("click", function () {
      changeActiveState(resource, activeButton);
    });
    actions.appendChild(activeButton);

    item.append(details, actions);
    return item;
  }

  async function loadResources() {
    resourceList.setAttribute("aria-busy", "true");
    resourceList.replaceChildren();
    setStatus(listStatusElement, "Įkeliami ištekliai…");
    try {
      var resources = await api.getAdminResources();
      if (!Array.isArray(resources)) {
        throw new Error("Serveris grąžino netinkamą išteklių sąrašą.");
      }
      resources = resources.map(validateResource);
      resourceList.removeAttribute("aria-busy");
      if (!resources.length) {
        setStatus(listStatusElement, "Išteklių dar nėra.");
        return resources;
      }
      resources.forEach(function (resource) {
        resourceList.appendChild(renderResource(resource));
      });
      setStatus(listStatusElement, "");
      return resources;
    } catch (error) {
      resourceList.removeAttribute("aria-busy");
      if (error.status === 401) {
        showLoginMessage(listStatusElement);
      } else if (error.status === 403) {
        setStatus(listStatusElement, "Jūsų paskyrai nesuteikta teisė peržiūrėti išteklius.", "error");
      } else {
        setStatus(listStatusElement, "Nepavyko įkelti išteklių: " + error.message, "error");
      }
      return null;
    }
  }

  function beginEdit(resource) {
    editingResource = resource;
    formTitle.textContent = "Redaguoti išteklių";
    nameInput.value = resource.name;
    descriptionInput.value = resource.description || "";
    typeInput.value = resource.type;
    priceInput.value = String(resource.unitPrice);
    capacityInput.value = String(resource.totalCapacity);
    submitButton.textContent = "Išsaugoti pakeitimus";
    cancelEditButton.hidden = false;
    setStatus(statusElement, "");
    form.scrollIntoView({ behavior: "smooth", block: "start" });
    nameInput.focus();
  }

  function resetForm() {
    editingResource = null;
    form.reset();
    formTitle.textContent = "Sukurti išteklių";
    submitButton.textContent = "Sukurti išteklių";
    cancelEditButton.hidden = true;
    nameInput.setCustomValidity("");
  }

  async function changeActiveState(resource, button) {
    var nextActive = !resource.active;
    var confirmation = nextActive
      ? "Ar tikrai norite vėl aktyvuoti šį išteklių?"
      : "Ar tikrai norite deaktyvuoti šį išteklių? Esamos rezervacijos nebus pakeistos.";
    if (!window.confirm(confirmation)) return;

    button.disabled = true;
    setStatus(listStatusElement, nextActive ? "Aktyvuojamas išteklius…" : "Deaktyvuojamas išteklius…");
    try {
      validateResource(await api.setAdminResourceActive(resource.id, nextActive));
      if (await loadResources()) {
        setStatus(
          listStatusElement,
          nextActive ? "Išteklius aktyvuotas." : "Išteklius deaktyvuotas.",
          "success"
        );
      } else {
        setStatus(
          listStatusElement,
          "Išteklius " + (nextActive ? "aktyvuotas" : "deaktyvuotas") +
            ", tačiau sąrašo nepavyko atnaujinti. Atnaujinkite puslapį.",
          "error"
        );
      }
    } catch (error) {
      button.disabled = false;
      if (error.status === 401) {
        showLoginMessage(listStatusElement);
      } else if (error.status === 403) {
        setStatus(listStatusElement, "Jūsų paskyrai nesuteikta teisė keisti išteklių būseną.", "error");
      } else {
        setStatus(listStatusElement, "Nepavyko pakeisti ištekliaus būsenos: " + error.message, "error");
      }
    }
  }

  nameInput.addEventListener("input", function () {
    nameInput.setCustomValidity("");
  });

  cancelEditButton.addEventListener("click", function () {
    resetForm();
    setStatus(statusElement, "");
  });

  form.addEventListener("submit", async function (event) {
    event.preventDefault();
    nameInput.setCustomValidity(nameInput.value.trim() ? "" : "Įveskite ištekliaus pavadinimą.");
    if (!form.reportValidity()) return;

    var resourceRequest = {
      name: nameInput.value.trim(),
      description: descriptionInput.value.trim() || null,
      type: typeInput.value,
      unitPrice: Number(priceInput.value),
      totalCapacity: Number(capacityInput.value)
    };

    setStatus(statusElement, "");
    setSubmitLoading(true);
    try {
      if (editingResource) {
        resourceRequest.version = editingResource.version;
        validateResource(await api.updateAdminResource(editingResource.id, resourceRequest));
        resetForm();
        await loadResources();
        setStatus(statusElement, "Ištekliaus pakeitimai išsaugoti.", "success");
      } else {
        validateResource(await api.createAdminResource(resourceRequest));
        form.reset();
        nameInput.focus();
        await loadResources();
        setStatus(statusElement, "Išteklius sėkmingai sukurtas.", "success");
      }
    } catch (error) {
      if (error.status === 401) {
        showLoginMessage(statusElement);
      } else if (error.status === 403) {
        setStatus(statusElement, "Jūsų paskyrai nesuteikta teisė keisti išteklius.", "error");
      } else if (error.status === 409 && editingResource) {
        setStatus(
          statusElement,
          "Ištekliaus nepavyko atnaujinti. Jis gali būti naudojamas rezervacijose arba buvo pakeistas kito administratoriaus: " +
            error.message,
          "error"
        );
        var resources = await loadResources();
        if (resources) {
          editingResource = resources.find(function (resource) {
            return resource.id === editingResource.id;
          }) || editingResource;
        }
      } else {
        setStatus(
          statusElement,
          (editingResource ? "Nepavyko atnaujinti" : "Nepavyko sukurti") +
            " ištekliaus: " + error.message,
          "error"
        );
      }
    } finally {
      setSubmitLoading(false);
    }
  });

  logoutButton.addEventListener("click", function () {
    localStorage.removeItem("authToken");
    sessionStorage.removeItem("authToken");
    window.dispatchEvent(new Event("dideles-akys-auth-changed"));
    window.location.href = "index.html";
  });

  loadResources();
})();
