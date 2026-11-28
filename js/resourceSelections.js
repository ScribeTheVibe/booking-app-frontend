(function () {
  "use strict";

  var STORAGE_KEY = "dideles-akys-resource-selections";
  var TYPES = {
    TICKET: "tickets",
    GEAR: "gear"
  };

  function read() {
    var value = sessionStorage.getItem(STORAGE_KEY);
    if (!value) return { tickets: {}, gear: {} };
    try {
      var selections = JSON.parse(value);
      return {
        tickets: selections && selections.tickets && typeof selections.tickets === "object" &&
          !Array.isArray(selections.tickets)
          ? selections.tickets
          : {},
        gear: selections && selections.gear && typeof selections.gear === "object" &&
          !Array.isArray(selections.gear)
          ? selections.gear
          : {}
      };
    } catch (error) {
      console.error("Could not read saved resource selections.", error);
      return { tickets: {}, gear: {} };
    }
  }

  function quantities(type) {
    var key = TYPES[type];
    if (!key) throw new Error("Unsupported resource type: " + type);
    var stored = read()[key];
    var result = {};
    Object.keys(stored).forEach(function (resourceId) {
      var quantity = stored[resourceId];
      if (/^[1-9]\d*$/.test(resourceId) &&
          Number.isSafeInteger(quantity) && quantity > 0) {
        result[resourceId] = quantity;
      }
    });
    return result;
  }

  function setQuantity(type, resourceId, quantity) {
    var key = TYPES[type];
    if (!key) throw new Error("Unsupported resource type: " + type);
    if (!Number.isSafeInteger(resourceId) || resourceId <= 0 ||
        !Number.isSafeInteger(quantity) || quantity < 0) {
      throw new Error("Resource ID and quantity must be non-negative integers.");
    }

    var selections = read();
    if (quantity === 0) {
      delete selections[key][String(resourceId)];
    } else {
      selections[key][String(resourceId)] = quantity;
    }
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(selections));
  }

  function retain(type, resourceIds) {
    var key = TYPES[type];
    if (!key) throw new Error("Unsupported resource type: " + type);
    var available = new Set(resourceIds.map(String));
    var selections = read();
    var removed = 0;
    Object.keys(selections[key]).forEach(function (resourceId) {
      if (!available.has(resourceId)) {
        delete selections[key][resourceId];
        removed += 1;
      }
    });
    if (removed) sessionStorage.setItem(STORAGE_KEY, JSON.stringify(selections));
    return removed;
  }

  function clear() {
    sessionStorage.removeItem(STORAGE_KEY);
  }

  window.resourceSelections = {
    getQuantities: quantities,
    setQuantity: setQuantity,
    retain: retain,
    clear: clear
  };
})();
