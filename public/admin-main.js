import { mountAdmin } from "/admin.js";
import { httpApi } from "/common.js";
mountAdmin(document.getElementById("app"), { api: httpApi, base: location.origin });
