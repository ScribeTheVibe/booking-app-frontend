(function () {
  "use strict";

  function isLoggedIn() {
    return Boolean(
      localStorage.getItem("authToken") ||
      sessionStorage.getItem("authToken")
    );
  }

  function updateAuthNavigation() {
    var loggedIn = isLoggedIn();
    document.querySelectorAll("[data-auth-login]").forEach(function (link) {
      link.hidden = loggedIn;
      link.style.display = loggedIn ? "none" : "";
    });
    document.querySelectorAll("[data-auth-profile]").forEach(function (link) {
      link.hidden = !loggedIn;
      link.style.display = loggedIn ? "" : "none";
    });
  }

  updateAuthNavigation();
  window.addEventListener("storage", updateAuthNavigation);
  window.addEventListener("dideles-akys-auth-changed", updateAuthNavigation);
})();
