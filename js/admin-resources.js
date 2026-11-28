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
  var submitButton = form.querySelector('button[type="submit"]');
  var logoutButton = document.getElementById("logout-button");

  if (!api.getToken()) {
    window.location.replace("login.html?returnTo=admin-resources.html");
    return;
  }
  if (!window.bookingAuth.isAdmin()) {
    window.location.replace("profile.html");
    return;
  }

  function setStatus(message, state) {
    statusElement.textContent = message;
    statusElement.dataset.state = state || "";
  }

  function setSubmitLoading(loading) {
    submitButton.disabled = loading;
    submitButton.textContent = loading ? "Kuriama…" : "Sukurti išteklių";
    submitButton.setAttribute("aria-busy", String(loading));
  }

  function showLoginMessage() {
    statusElement.dataset.state = "error";
    statusElement.replaceChildren(document.createTextNode("Prisijungimo sesija nebegalioja."));
    var link = document.createElement("a");
    link.href = "login.html?returnTo=admin-resources.html";
    link.textContent = " Prisijunkite iš naujo.";
    statusElement.appendChild(link);
  }

  nameInput.addEventListener("input", function () {
    nameInput.setCustomValidity("");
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

    setStatus("");
    setSubmitLoading(true);
    try {
      await api.createAdminResource(resourceRequest);
      form.reset();
      nameInput.focus();
      setStatus("Išteklius sėkmingai sukurtas.", "success");
    } catch (error) {
      if (error.status === 401) {
        showLoginMessage();
      } else if (error.status === 403) {
        setStatus("Jūsų paskyrai nesuteikta teisė kurti išteklius.", "error");
      } else {
        setStatus("Nepavyko sukurti ištekliaus: " + error.message, "error");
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
})();
