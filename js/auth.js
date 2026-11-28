const API_BASE_URL = window.bookingApi.baseUrl;
const AUTH_TOKEN_KEY = "authToken";

document.querySelectorAll("[data-password-toggle]").forEach((button) => {
  button.addEventListener("click", () => {
    const input = document.getElementById(button.dataset.passwordToggle);
    if (!input) return;
    const show = input.type === "password";
    input.type = show ? "text" : "password";
    button.textContent = show ? "Slėpti" : "Rodyti";
    button.setAttribute("aria-label", show ? "Slėpti slaptažodį" : "Rodyti slaptažodį");
  });
});

function setFeedback(element, message, state) {
  element.textContent = message;
  element.dataset.state = state;
}

function setButtonLoading(button, loading, text) {
  if (loading) {
    button.dataset.defaultText = button.textContent;
    button.disabled = true;
    button.textContent = text;
    button.setAttribute("aria-busy", "true");
    return;
  }

  button.disabled = false;
  button.textContent = button.dataset.defaultText;
  button.removeAttribute("aria-busy");
}

async function getErrorMessage(response) {
  const body = await response.json().catch(() => null);
  if (body && typeof body.detail === "string") return body.detail;
  if (body && typeof body.message === "string") return body.message;
  return `Užklausa nepavyko (${response.status}). Bandykite dar kartą.`;
}

function saveAuthToken(token, remember) {
  localStorage.removeItem(AUTH_TOKEN_KEY);
  sessionStorage.removeItem(AUTH_TOKEN_KEY);
  const storage = remember ? localStorage : sessionStorage;
  storage.setItem(AUTH_TOKEN_KEY, token);
  window.dispatchEvent(new Event("dideles-akys-auth-changed"));
}

function isAllowedReturnTo(returnTo) {
  return returnTo === "confirmation.html" ||
    returnTo === "admin-profile.html" ||
    returnTo === "admin-resources.html" ||
    /^confirmation\.html\?bookingId=[1-9]\d*$/.test(returnTo || "");
}

const authReturnTo = new URLSearchParams(window.location.search).get("returnTo");
if (isAllowedReturnTo(authReturnTo)) {
  document.querySelectorAll('a[href="register.html"]').forEach((link) => {
    link.href = "register.html?returnTo=" + encodeURIComponent(authReturnTo);
  });
  document.querySelectorAll('a[href="login.html"]').forEach((link) => {
    link.href = "login.html?returnTo=" + encodeURIComponent(authReturnTo);
  });
}

const loginForm = document.getElementById("login-form");
if (loginForm) {
  const feedback = document.getElementById("login-feedback");
  const submitButton = loginForm.querySelector('button[type="submit"]');
  if (new URLSearchParams(window.location.search).get("registered") === "1") {
    setFeedback(feedback, "Paskyra sukurta. Prisijunkite, kad galėtumėte tęsti.", "success");
  }

  loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    setFeedback(feedback, "", "");
    setButtonLoading(submitButton, true, "Jungiamasi…");

    try {
      const response = await fetch(`${API_BASE_URL}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: loginForm.elements.email.value.trim(),
          password: loginForm.elements.password.value
        })
      });

      if (!response.ok) {
        throw new Error(await getErrorMessage(response));
      }

      const result = await response.json();
      if (!result || typeof result.accessToken !== "string" || !result.accessToken) {
        throw new Error("Prisijungimas nepavyko: serveris negrąžino prieigos rakto.");
      }

      saveAuthToken(result.accessToken, document.getElementById("login-remember").checked);
      const returnTo = new URLSearchParams(window.location.search).get("returnTo");
      const defaultProfile = window.bookingAuth.isAdmin(result.accessToken)
        ? "admin-profile.html"
        : "profile.html";
      window.location.href = isAllowedReturnTo(returnTo) ? returnTo : defaultProfile;
    } catch (error) {
      setFeedback(
        feedback,
        error instanceof TypeError
          ? "Nepavyko susisiekti su serveriu. Patikrinkite ryšį ir bandykite dar kartą."
          : error.message,
        "error"
      );
    } finally {
      setButtonLoading(submitButton, false);
    }
  });
}

const registerForm = document.getElementById("register-form");
if (registerForm) {
  const firstName = document.getElementById("register-first-name");
  const lastName = document.getElementById("register-last-name");
  const email = document.getElementById("register-email");
  const phone = document.getElementById("register-phone");
  const password = document.getElementById("register-password");
  const confirm = document.getElementById("register-confirm");
  const passwordError = document.getElementById("password-error");
  const feedback = document.getElementById("register-feedback");
  const submitButton = registerForm.querySelector('button[type="submit"]');

  registerForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (password.value !== confirm.value) {
      passwordError.textContent = "Slaptažodžiai nesutampa.";
      confirm.setAttribute("aria-invalid", "true");
      confirm.focus();
      return;
    }
    passwordError.textContent = "";
    confirm.removeAttribute("aria-invalid");

    setFeedback(feedback, "", "");
    setButtonLoading(submitButton, true, "Kuriama paskyra…");

    try {
      const response = await fetch(`${API_BASE_URL}/api/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          firstName: firstName.value.trim(),
          lastName: lastName.value.trim(),
          email: email.value.trim(),
          phone: phone.value.trim(),
          password: password.value
        })
      });

      if (!response.ok) {
        throw new Error(await getErrorMessage(response));
      }

      const returnTo = new URLSearchParams(window.location.search).get("returnTo");
      const loginParams = new URLSearchParams({ registered: "1" });
      if (isAllowedReturnTo(returnTo)) loginParams.set("returnTo", returnTo);
      window.location.replace("login.html?" + loginParams.toString());
    } catch (error) {
      setFeedback(
        feedback,
        error instanceof TypeError
          ? "Nepavyko susisiekti su serveriu. Patikrinkite ryšį ir bandykite dar kartą."
          : error.message,
        "error"
      );
    } finally {
      setButtonLoading(submitButton, false);
    }
  });
}
