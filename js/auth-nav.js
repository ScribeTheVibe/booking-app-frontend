(function () {
  "use strict";

  function isLoggedIn() {
    return Boolean(
      localStorage.getItem("authToken") ||
      sessionStorage.getItem("authToken")
    );
  }

  function getTokenClaims(token) {
    var parts = (token || "").split(".");
    if (parts.length !== 3 || !parts[1]) return null;

    try {
      var payload = parts[1].replace(/-/g, "+").replace(/_/g, "/");
      while (payload.length % 4) payload += "=";
      var claims = JSON.parse(window.atob(payload));
      return claims && typeof claims === "object" && !Array.isArray(claims)
        ? claims
        : null;
    } catch (error) {
      return null;
    }
  }

  function isAdmin(token) {
    var storedToken = token ||
      localStorage.getItem("authToken") ||
      sessionStorage.getItem("authToken");
    var claims = getTokenClaims(storedToken);
    return Boolean(claims && claims.admin === true);
  }

  window.bookingAuth = { isAdmin: isAdmin };

  function updateAuthNavigation() {
    var loggedIn = isLoggedIn();
    var profileUrl = loggedIn && isAdmin() ? "admin-profile.html" : "profile.html";
    document.querySelectorAll("[data-auth-login]").forEach(function (link) {
      link.hidden = loggedIn;
      link.style.display = loggedIn ? "none" : "";
    });
    document.querySelectorAll("[data-auth-profile]").forEach(function (link) {
      link.hidden = !loggedIn;
      link.style.display = loggedIn ? "" : "none";
      link.href = profileUrl;
    });
  }

  updateAuthNavigation();
  window.addEventListener("storage", updateAuthNavigation);
  window.addEventListener("dideles-akys-auth-changed", updateAuthNavigation);
})();
