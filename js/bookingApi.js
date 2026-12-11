(function () {
  "use strict";

  var baseUrl = "https://dideles-akys.onrender.com";

  function getToken() {
    return localStorage.getItem("authToken") || sessionStorage.getItem("authToken");
  }

  async function request(path, options) {
    var requestOptions = options || {};
    var headers = new Headers(requestOptions.headers || {});
    var token = getToken();
    if (token) headers.set("Authorization", "Bearer " + token);
    if (requestOptions.body && !headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json");
    }

    var response;
    try {
      response = await fetch(baseUrl + path, Object.assign({}, requestOptions, { headers: headers }));
    } catch (error) {
      throw new Error("Nepavyko susisiekti su rezervacijų serveriu. Patikrinkite ryšį ir bandykite dar kartą.");
    }

    if (!response.ok) {
      var message = "Užklausa nepavyko (" + response.status + ").";
      try {
        var body = await response.json();
        if (body && typeof body.detail === "string") message = body.detail;
        else if (body && typeof body.message === "string") message = body.message;
      } catch (error) {
        // Use the status-based message when the server does not return JSON.
      }
      var requestError = new Error(message);
      requestError.status = response.status;
      throw requestError;
    }

    return response.json();
  }

  window.bookingApi = {
    baseUrl: baseUrl,
    getToken: getToken,
    getResources: function () {
      return request("/api/resources");
    },
    createAdminResource: function (resourceRequest) {
      return request("/api/admin/resources", {
        method: "POST",
        body: JSON.stringify(resourceRequest)
      });
    },
    getAdminResources: function () {
      return request("/api/admin/resources?status=ALL");
    },
    updateAdminResource: function (resourceId, resourceRequest) {
      return request("/api/admin/resources/" + encodeURIComponent(resourceId), {
        method: "PUT",
        body: JSON.stringify(resourceRequest)
      });
    },
    setAdminResourceActive: function (resourceId, active) {
      return request(
        "/api/admin/resources/" + encodeURIComponent(resourceId) +
          (active ? "/activate" : "/deactivate"),
        { method: "POST" }
      );
    },
    getAvailability: function (availabilityRequest) {
      return request("/api/bookings/availability", {
        method: "POST",
        body: JSON.stringify(availabilityRequest)
      });
    },
    createBooking: function (bookingRequest) {
      return request("/api/bookings", {
        method: "POST",
        body: JSON.stringify(bookingRequest)
      });
    },
    getBookings: function () {
      return request("/api/bookings");
    },
    getAdminBookings: function () {
      return request("/api/admin/bookings");
    },
    getAdminBooking: function (bookingId) {
      return request("/api/admin/bookings/" + encodeURIComponent(bookingId));
    },
    getAdminUser: function (userId) {
      return request("/api/admin/users/" + encodeURIComponent(userId));
    },
    getBooking: function (bookingId) {
      return request("/api/bookings/" + encodeURIComponent(bookingId));
    },
    getCurrentUser: function () {
      return request("/api/users/me");
    }
  };
})();
