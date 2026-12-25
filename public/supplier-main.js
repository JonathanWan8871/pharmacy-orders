import { mountSupplier } from "/supplier.js";
import { httpApi } from "/common.js";
mountSupplier(document.getElementById("app"), { api: httpApi, code: location.pathname.split("/")[2] || "" });
