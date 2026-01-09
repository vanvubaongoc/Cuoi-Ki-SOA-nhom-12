// ========= Auth page logic (login & register) =========
(function () {
  // Set background image for auth pages
  function applyBg() {
    const bg = window.AUTH_BG_IMAGE || "/image/login%20and%20register.jpg";
    document.documentElement.style.setProperty("--auth-bg", `url("${bg}")`);
  }

  // Unified auth message helper
  function ensureAuthMessageEl() {
    let el = document.getElementById("authMessage");
    if (!el) {
      el = document.createElement("div");
      el.id = "authMessage";
      el.className = "auth-message hidden";
      document.body.appendChild(el);
    }
    return el;
  }

  function showAuthMessage(message, type = "error") {
    const el = ensureAuthMessageEl();
    el.textContent = message;
    el.classList.remove("hidden", "error", "success", "info");
    el.classList.add(type);

    window.clearTimeout(showAuthMessage._t);
    showAuthMessage._t = window.setTimeout(() => {
      el.classList.add("hidden");
      el.classList.remove("error", "success", "info");
    }, 5000);
  }

  function setButtonLoading(btn, isLoading) {
    if (!btn) return;
    btn.disabled = !!isLoading;
    if (isLoading) {
      btn.dataset._oldText = btn.textContent;
      btn.textContent = "Please wait...";
    } else {
      btn.textContent = btn.dataset._oldText || btn.textContent;
      delete btn.dataset._oldText;
    }
  }

  function getRolesFromResponseOrToken(res) {
    if (res && res.user && Array.isArray(res.user.roles)) {
      return res.user.roles.map(r => {
        if (typeof r === "string") return r.toLowerCase().trim();
        if (r && typeof r === "object" && r.name) return String(r.name).toLowerCase().trim();
        return String(r).toLowerCase().trim();
      });
    }
    if (typeof window.getUserRoles === "function") {
      const roles = window.getUserRoles();
      if (Array.isArray(roles)) return roles.map(x => String(x).toLowerCase().trim());
      if (roles) return [String(roles).toLowerCase().trim()];
    }
    return [];
  }

  function isAdminRoles(roles) {
    if (typeof window.checkIsAdmin !== "undefined") {
      try { return window.checkIsAdmin(roles); } catch (_) {}
    }
    const adminRoles = ["admin", "manager", "receptionist"];
    return Array.isArray(roles) && roles.some(r => adminRoles.includes(String(r).toLowerCase().trim()));
  }

  // Wait until api.js attaches window.authAPI
  async function waitForAuthAPI(timeoutMs = 5000) {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      if (window.authAPI && typeof window.authAPI.login === "function" && typeof window.authAPI.register === "function") {
        return true;
      }
      await new Promise(r => setTimeout(r, 50));
    }
    return false;
  }

  async function doLogin(username, password) {
    const ok = await waitForAuthAPI(5000);
    if (!ok) throw new Error("Hệ thống API chưa sẵn sàng (api.js). Hãy hard reload Ctrl+Shift+R.");

    const res = await window.authAPI.login(username, password);
    if (!res || !res.access_token) throw new Error("Phản hồi login không hợp lệ (thiếu access_token).");

    if (typeof window.setToken !== "function") throw new Error("setToken chưa tồn tại (kiểm tra /js/jwt-utils.js).");
    window.setToken(res.access_token);

    // load current user (optional)
    try {
      if (window.authAPI.getMe && typeof window.authAPI.getMe === "function") {
        window.currentUser = await window.authAPI.getMe();
      } else {
        window.currentUser = res.user || null;
      }
    } catch (_) {
      window.currentUser = res.user || null;
    }

    const roles = getRolesFromResponseOrToken(res);

    // redirect
    if (window.router && typeof window.router.onLoginSuccess === "function") {
      window.router.onLoginSuccess(roles);
    } else {
      if (isAdminRoles(roles)) window.location.href = "/admin/admin.html#dashboard";
      else window.location.href = "/user/user.html#home";
    }
    return true;
  }

  async function doRegister(userData) {
    const ok = await waitForAuthAPI(5000);
    if (!ok) throw new Error("Hệ thống API chưa sẵn sàng (api.js). Hãy hard reload Ctrl+Shift+R.");

    const res = await window.authAPI.register(userData);
    if (!res || !res.access_token) throw new Error("Phản hồi register không hợp lệ (thiếu access_token).");

    if (typeof window.setToken !== "function") throw new Error("setToken chưa tồn tại (kiểm tra /js/jwt-utils.js).");
    window.setToken(res.access_token);
    window.currentUser = res.user || null;

    const roles = getRolesFromResponseOrToken(res);

    if (window.router && typeof window.router.onLoginSuccess === "function") {
      window.router.onLoginSuccess(roles);
    } else {
      if (isAdminRoles(roles)) window.location.href = "/admin/admin.html#dashboard";
      else window.location.href = "/user/user.html#home";
    }
    return true;
  }

  // prevent double submit
  let loginInProgress = false;
  let registerInProgress = false;

  document.addEventListener("DOMContentLoaded", async () => {
    applyBg();

    // warm up (so user click nhanh cũng ok)
    await waitForAuthAPI(5000);

    // ----- LOGIN -----
    const loginForm = document.getElementById("loginForm");
    if (loginForm) {
      const btn = document.getElementById("loginBtnSubmit") || document.querySelector("#loginForm button[type='submit']");
      loginForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        if (loginInProgress) return;

        loginInProgress = true;
        setButtonLoading(btn, true);

        try {
          const username = (document.getElementById("email")?.value || "").trim();
          const password = (document.getElementById("password")?.value || "").trim();

          if (!username || !password) {
            showAuthMessage("Vui lòng nhập đầy đủ Email và Password.", "error");
            return;
          }

          showAuthMessage("Đang đăng nhập...", "info");
          await doLogin(username, password);
        } catch (err) {
          const msg = err?.message || "Đăng nhập thất bại. Vui lòng thử lại.";
          showAuthMessage(msg, "error");
          if (typeof window.showToast === "function") {
            try { window.showToast(msg, "error"); } catch (_) {}
          }
        } finally {
          loginInProgress = false;
          setButtonLoading(btn, false);
        }
      });
    }

    // ----- REGISTER -----
    const registerForm = document.getElementById("registerForm");
    if (registerForm) {
      const btn = document.getElementById("registerBtnSubmit") || document.querySelector("#registerForm button[type='submit']");
      registerForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        if (registerInProgress) return;

        registerInProgress = true;
        setButtonLoading(btn, true);

        try {
          const fullName = (document.getElementById("fullName")?.value || "").trim();
          const email = (document.getElementById("regEmail")?.value || "").trim();
          const password = (document.getElementById("regPassword")?.value || "").trim();
          const confirm = (document.getElementById("regConfirm")?.value || "").trim();
          const phone = (document.getElementById("regPhone")?.value || "").trim();

          if (!fullName || !email || !password || !confirm) {
            showAuthMessage("Vui lòng nhập đầy đủ thông tin đăng ký.", "error");
            return;
          }

          const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
          if (!emailRegex.test(email)) {
            showAuthMessage("Email không hợp lệ.", "error");
            return;
          }
          if (password.length < 6) {
            showAuthMessage("Mật khẩu phải có ít nhất 6 ký tự.", "error");
            return;
          }
          if (password !== confirm) {
            showAuthMessage("Mật khẩu xác nhận không khớp.", "error");
            return;
          }

          showAuthMessage("Đang tạo tài khoản...", "info");

          const userData = {
            username: email,
            email,
            full_name: fullName,
            password,
            role_name: "customer"
          };

          if (phone) userData.phone = phone;

          await doRegister(userData);
        } catch (err) {
          const msg = err?.message || "Đăng ký thất bại. Vui lòng thử lại.";
          showAuthMessage(msg, "error");
          if (typeof window.showToast === "function") {
            try { window.showToast(msg, "error"); } catch (_) {}
          }
        } finally {
          registerInProgress = false;
          setButtonLoading(btn, false);
        }
      });
    }
  });
})();

