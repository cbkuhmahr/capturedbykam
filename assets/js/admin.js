(() => {
  const cfg = window.CBK_SUPABASE;
  const client = window.supabase.createClient(cfg.url, cfg.key, { auth: { persistSession: false } });

  const loginPanel = document.getElementById("loginPanel");
  const dashboard = document.getElementById("adminDashboard");
  const signOutButton = document.getElementById("signOutButton");
  const adminTitle = document.getElementById("adminTitle");
  const adminChoice = document.getElementById("adminChoice");
  const cbkBusinessPanel = document.getElementById("cbkBusinessPanel");
  const openWholeThangButton = document.getElementById("openWholeThangButton");
  const openCbkBusinessButton = document.getElementById("openCbkBusinessButton");
  const adminHomeButton = document.getElementById("adminHomeButton");
  const businessHeaderActions = document.getElementById("businessHeaderActions");
  const refreshDashboardButton = document.getElementById("refreshDashboardButton");
  const adminRefreshStatus = document.getElementById("adminRefreshStatus");
  const businessTabs = [...document.querySelectorAll("[data-admin-view-target]")];
  const businessViews = [...document.querySelectorAll("[data-admin-view]")];
  const loginForm = document.getElementById("loginForm");
  const loginPin = document.getElementById("loginPin");
  const loginMessage = document.getElementById("loginMessage");
  const passkeyLoginButton = document.getElementById("passkeyLoginButton");
  const loginDivider = document.getElementById("loginDivider");
  const loginIntro = document.getElementById("loginIntro");
  const totpLoginForm = document.getElementById("totpLoginForm");
  const loginTotpCode = document.getElementById("loginTotpCode");
  const totpLoginMessage = document.getElementById("totpLoginMessage");
  const cancelTotpLogin = document.getElementById("cancelTotpLogin");

  const securityOverall = document.getElementById("securityOverall");
  const passkeyStatus = document.getElementById("passkeyStatus");
  const totpStatus = document.getElementById("totpStatus");
  const registerPasskeyButton = document.getElementById("registerPasskeyButton");
  const setupAuthenticatorButton = document.getElementById("setupAuthenticatorButton");
  const securityMessage = document.getElementById("securityMessage");
  const totpSetupPanel = document.getElementById("totpSetupPanel");
  const totpSecret = document.getElementById("totpSecret");
  const copyTotpSecret = document.getElementById("copyTotpSecret");
  const totpSetupForm = document.getElementById("totpSetupForm");
  const totpSetupCode = document.getElementById("totpSetupCode");

  const projectForm = document.getElementById("projectForm");
  const uploadForm = document.getElementById("uploadForm");
  const uploadProject = document.getElementById("uploadProject");
  const projectList = document.getElementById("adminProjects");
  const orderList = document.getElementById("adminOrders");
  const bookingList = document.getElementById("adminBookings");
  const photoFilesInput = document.getElementById("photoFiles");
  const photoSelectionCount = document.getElementById("photoSelectionCount");
  const editProjectDialog = document.getElementById("editProjectDialog");
  const editProjectForm = document.getElementById("editProjectForm");
  const editProjectMessage = document.getElementById("editProjectMessage");
  const repairOriginalsForm = document.getElementById("repairOriginalsForm");
  const repairProject = document.getElementById("repairProject");
  const repairFiles = document.getElementById("repairFiles");
  const repairSelectionCount = document.getElementById("repairSelectionCount");

  // Remove the legacy readable browser token. New sessions live only in a Secure HttpOnly cookie.
  localStorage.removeItem("cbk_admin_session_v1");

  const MFA_PENDING_KEY = "cbk_admin_pending_totp";
  let mfaToken = "";
  function clearPendingMfa() {
    mfaToken = "";
    try { sessionStorage.removeItem(MFA_PENDING_KEY); } catch {}
  }
  function savePendingMfa(token, expiry) {
    mfaToken = String(token || "");
    if (!mfaToken) return;
    try {
      sessionStorage.setItem(MFA_PENDING_KEY, JSON.stringify({
        token: mfaToken,
        expires: Date.parse(String(expiry || "")) || Date.now() + 5 * 60 * 1000
      }));
    } catch {}
  }
  function restorePendingMfa() {
    try {
      const pending = JSON.parse(sessionStorage.getItem(MFA_PENDING_KEY) || "null");
      if (!pending || typeof pending.token !== "string" || !/^[a-f0-9]{64}$/i.test(pending.token) ||
          !Number.isFinite(pending.expires) || Date.now() >= pending.expires) {
        clearPendingMfa();
        return false;
      }
      mfaToken = pending.token;
      loginForm.hidden = true;
      passkeyLoginButton.hidden = true;
      loginDivider.hidden = true;
      totpLoginForm.hidden = false;
      totpLoginMessage.textContent = "PIN already accepted. Enter the current 6-digit code from Microsoft Authenticator. No number-matching approval is needed.";
      return true;
    } catch {
      clearPendingMfa();
      return false;
    }
  }
  let projects = [];
  let photos = [];
  let orders = [];
  let bookings = [];
  let bookingsAvailable = true;
  let seniorCounts = null;
  let seniorActionBusy = false;
  const seniorType = 'Senior Portraits — Holiday Special';
  let orderFilter = "new";
  let photoCounts = new Map();
  const projectSearch = document.getElementById("adminProjectSearch");
  const projectStatus = document.getElementById("adminProjectStatus");
  const orderSearch = document.getElementById("adminOrderSearch");
  const bookingSearch = document.getElementById("adminBookingSearch");
  const includesQuery = (values, query) => values.filter(value => value != null).join(" ").toLocaleLowerCase().includes(query.trim().toLocaleLowerCase());
  function resultCount(id, visible, total, noun) {
    const element = document.getElementById(id);
    if (element) element.textContent = visible + " of " + total + " " + noun;
  }

  async function requestJson(url, action, payload = {}) {
    const response = await fetch(url, {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, ...payload })
    });

    let data = {};
    try { data = await response.json(); } catch {}

    if (!response.ok) {
      const error = new Error(data.error || "Request failed.");
      error.status = response.status;
      throw error;
    }
    return data;
  }

  async function authApi(action, payload = {}) {
    try {
      return await requestJson("/api/admin-auth", action, payload);
    } catch (error) {
      if (error.status === 401 && !["login", "verifyTotpLogin", "passkeyAuthenticate"].includes(action)) {
        showLogin("Session expired. Sign in again.");
      }
      throw error;
    }
  }

  async function api(action, payload = {}) {
    try {
      return await requestJson("/api/admin-api", action, payload);
    } catch (error) {
      if (error.status === 401) showLogin("Session expired. Sign in again.");
      throw error;
    }
  }

  async function refreshPublicSecurity() {
    try {
      const status = await authApi("publicSecurityStatus");
      const hasPasskey = Boolean(status.passkey_enabled);
      const label = document.getElementById("passkeyButtonLabel");
      if (label) label.textContent = /iPhone/i.test(navigator.userAgent || "") ? "Continue with Face ID" : "Continue with device passkey";
      passkeyLoginButton.hidden = !hasPasskey;
      loginDivider.hidden = !hasPasskey;
      loginIntro.textContent = hasPasskey
        ? "Use your passkey for the fastest, strongest sign-in. PIN + Microsoft Authenticator is your backup."
        : "Enter your current admin PIN. Once inside, secure this page with a passkey and Microsoft Authenticator.";
    } catch {
      passkeyLoginButton.hidden = true;
      loginDivider.hidden = true;
    }
  }

  function completeLogin() {
    clearPendingMfa();
    loginPin.value = "";
    loginTotpCode.value = "";
    totpLoginForm.hidden = true;
    loginForm.hidden = false;
    return openDashboard();
  }

  loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const pin = loginPin.value.trim();
    if (!/^\d{6}$/.test(pin)) {
      loginMessage.textContent = "Enter all 6 digits.";
      return;
    }

    loginMessage.textContent = "Checking PIN…";
    const button = loginForm.querySelector("button[type='submit']");
    button.disabled = true;

    try {
      const data = await authApi("login", { pin });
      if (data.mfa_required) {
        savePendingMfa(data.mfa_token, data.expires_at);
        loginMessage.textContent = "";
        loginForm.hidden = true;
        passkeyLoginButton.hidden = true;
        loginDivider.hidden = true;
        totpLoginForm.hidden = false;
        totpLoginMessage.textContent = "PIN accepted. Enter the 6-digit code shown in Microsoft Authenticator. Do not use number-matching approval.";
        setTimeout(() => loginTotpCode.focus(), 50);
      } else {
        await completeLogin();
      }
    } catch (error) {
      loginMessage.textContent = error.message;
      loginPin.select();
    } finally {
      button.disabled = false;
    }
  });

  totpLoginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const code = loginTotpCode.value.replace(/\D/g, "").slice(0, 6);
    if (!/^\d{6}$/.test(code)) {
      totpLoginMessage.textContent = "Enter the current 6-digit code.";
      return;
    }

    const button = totpLoginForm.querySelector("button[type='submit']");
    button.disabled = true;
    totpLoginMessage.textContent = "Verifying…";
    try {
      await authApi("verifyTotpLogin", { mfa_token: mfaToken, code });
      await completeLogin();
    } catch (error) {
      if (/challenge (expired|is missing)|challenge missing/i.test(String(error.message || ""))) {
        clearPendingMfa();
        showLogin("Authenticator verification expired. Enter your PIN again or use your iPhone passkey.");
        await refreshPublicSecurity();
      } else {
        totpLoginMessage.textContent = error.message;
        loginTotpCode.select();
      }
    } finally {
      button.disabled = false;
    }
  });

  passkeyLoginButton.addEventListener("click", async () => {
    if (!window.SimpleWebAuthnBrowser?.startAuthentication) {
      loginMessage.textContent = "This browser cannot use passkeys here. Use PIN backup access.";
      return;
    }

    passkeyLoginButton.disabled = true;
    loginMessage.textContent = "Waiting for your passkey…";
    try {
      const start = await authApi("passkeyAuthOptions");
      const response = await window.SimpleWebAuthnBrowser.startAuthentication({ optionsJSON: start.options });
      await authApi("passkeyAuthenticate", {
        challenge_id: start.challenge_id,
        response
      });
      await completeLogin();
    } catch (error) {
      loginMessage.textContent = error.message || "Passkey sign-in was canceled.";
    } finally {
      passkeyLoginButton.disabled = false;
    }
  });

  cancelTotpLogin.addEventListener("click", async () => {
    clearPendingMfa();
    loginTotpCode.value = "";
    totpLoginForm.hidden = true;
    loginForm.hidden = false;
    totpLoginMessage.textContent = "";
    await refreshPublicSecurity();
    setTimeout(() => loginPin.focus(), 50);
  });

  loginPin.addEventListener("input", () => {
    loginPin.value = loginPin.value.replace(/\D/g, "").slice(0, 6);
  });
  loginTotpCode.addEventListener("input", () => {
    loginTotpCode.value = loginTotpCode.value.replace(/\D/g, "").slice(0, 6);
  });
  totpSetupCode.addEventListener("input", () => {
    totpSetupCode.value = totpSetupCode.value.replace(/\D/g, "").slice(0, 6);
  });

  signOutButton.addEventListener("click", async () => {
    try { await authApi("logout"); } catch {}
    showLogin("Admin locked.");
    await refreshPublicSecurity();
  });

  function showAdminChoice() {
    adminChoice.hidden = false;
    cbkBusinessPanel.hidden = true;
    businessHeaderActions.hidden = true;
    adminHomeButton.hidden = true;
    adminTitle.textContent = "Admin";
  }

  async function showBusinessView(name) {
    businessTabs.forEach((button) => {
      const active = button.dataset.adminViewTarget === name;
      button.classList.toggle("is-active", active);
      if (active) button.setAttribute("aria-current", "page"); else button.removeAttribute("aria-current");
    });
    businessViews.forEach((view) => { view.hidden = view.dataset.adminView !== name; });
    if (name === "security") await refreshSecurity();
  }

  async function openBusinessDashboard() {
    adminChoice.hidden = true;
    cbkBusinessPanel.hidden = false;
    businessHeaderActions.hidden = false;
    adminHomeButton.hidden = false;
    adminTitle.textContent = "CBK Business";
    await showBusinessView("overview");
    await refreshAll();
  }

  businessTabs.forEach((button) => button.addEventListener("click", async () => {
    await showBusinessView(button.dataset.adminViewTarget);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }));
  document.querySelectorAll("[data-admin-shortcut]").forEach((button) => {
    button.addEventListener("click", async () => {
      if (button.dataset.adminOrderStatus === "all") {
        orderFilter = "all";
        document.querySelectorAll("[data-order-filter]").forEach(item => item.classList.toggle("is-active", item.dataset.orderFilter === "all"));
        renderOrders();
      }
      await showBusinessView(button.dataset.adminShortcut);
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  });

  async function openDashboard() {
    loginPanel.hidden = true;
    document.getElementById("adminSkip").href = "#adminDashboard";
    dashboard.hidden = false;
    signOutButton.hidden = false;
    loginMessage.textContent = "";
    totpLoginMessage.textContent = "";
    showAdminChoice();
    resetIdleTimer();
  }

  openWholeThangButton.addEventListener("click", () => {
    window.location.href = "/whole-thang/";
  });

  openCbkBusinessButton.addEventListener("click", async () => {
    await openBusinessDashboard();
  });

  adminHomeButton.addEventListener("click", () => {
    showAdminChoice();
    window.scrollTo({ top: 0, behavior: "smooth" });
  });

  function showLogin(message = "") {
    clearTimeout(idleTimer);
    loginPanel.hidden = false;
    document.getElementById("adminSkip").href = "#loginPanel";
    dashboard.hidden = true;
    signOutButton.hidden = true;
    businessHeaderActions.hidden = true;
    adminHomeButton.hidden = true;
    adminTitle.textContent = "Admin";
    totpLoginForm.hidden = true;
    loginForm.hidden = false;
    mfaToken = "";
    loginMessage.textContent = message;
    securityMessage.textContent = "";
    setTimeout(() => loginPin.focus(), 50);
  }

  function deviceLabel() {
    const ua = navigator.userAgent || "";
    if (/iPhone/i.test(ua)) return "iPhone Face ID";
    if (/iPad/i.test(ua)) return "iPad Passkey";
    if (/Macintosh|Mac OS/i.test(ua)) return "Mac Passkey";
    if (/Windows/i.test(ua)) return "Windows Hello";
    if (/Android/i.test(ua)) return "Android Passkey";
    return "Studio Admin Passkey";
  }

  async function refreshSecurity() {
    try {
      const status = await authApi("securityStatus");
      const passkeys = Array.isArray(status.passkeys) ? status.passkeys : [];

      passkeyStatus.textContent = status.passkey_enabled
        ? `Active · ${passkeys.length} passkey${passkeys.length === 1 ? "" : "s"}`
        : "Not enrolled";
      totpStatus.textContent = status.totp_enabled
        ? "Active · Microsoft Authenticator"
        : "Not enrolled";

      registerPasskeyButton.textContent = status.passkey_enabled
        ? "Add Another Passkey"
        : "Register Passkey on This Device";

      setupAuthenticatorButton.disabled = !status.passkey_enabled || status.totp_enabled;
      setupAuthenticatorButton.textContent = status.totp_enabled
        ? "Microsoft Authenticator Active"
        : "Set Up Microsoft Authenticator";

      securityOverall.textContent = status.upgraded ? "Protected" : "Setup required";
      securityOverall.classList.toggle("is-secure", Boolean(status.upgraded));

      if (status.upgraded) {
        securityMessage.textContent = "Passkey is primary. PIN + Microsoft Authenticator is your backup.";
        totpSetupPanel.hidden = true;
      }
    } catch (error) {
      securityMessage.textContent = error.message;
    }
  }

  registerPasskeyButton.addEventListener("click", async () => {
    if (!/^(www\.)?capturedbykam\.com$/i.test(location.hostname)) {
      securityMessage.textContent = "Passkeys must be enrolled from capturedbykam.com, not a Vercel preview address.";
      return;
    }
    if (!window.SimpleWebAuthnBrowser?.startRegistration) {
      securityMessage.textContent = "This browser does not support passkey setup.";
      return;
    }

    registerPasskeyButton.disabled = true;
    securityMessage.textContent = "Your device will ask you to create or save a passkey…";

    try {
      const start = await authApi("passkeyRegisterOptions");
      const response = await window.SimpleWebAuthnBrowser.startRegistration({ optionsJSON: start.options });
      await authApi("passkeyRegisterVerify", {
        challenge_id: start.challenge_id,
        response,
        friendly_name: deviceLabel()
      });
      securityMessage.textContent = "Passkey registered. You can now sign in with Face ID, Touch ID, Windows Hello, or your saved passkey.";
      await refreshSecurity();
      await refreshPublicSecurity();
    } catch (error) {
      securityMessage.textContent = error.message || "Passkey setup was canceled.";
    } finally {
      registerPasskeyButton.disabled = false;
    }
  });

  setupAuthenticatorButton.addEventListener("click", async () => {
    setupAuthenticatorButton.disabled = true;
    securityMessage.textContent = "Creating Microsoft Authenticator setup…";
    try {
      const data = await authApi("totpEnrollStart");
      totpSecret.textContent = data.secret || "";
      totpSetupPanel.hidden = false;
      totpSetupCode.value = "";
      securityMessage.textContent = "Add the setup key to Microsoft Authenticator, then enter the current code below.";
      setTimeout(() => totpSetupCode.focus(), 50);
    } catch (error) {
      securityMessage.textContent = error.message;
      setupAuthenticatorButton.disabled = false;
    }
  });

  copyTotpSecret.addEventListener("click", async () => {
    const value = totpSecret.textContent.trim();
    if (!value || value === "—") return;
    try {
      await navigator.clipboard.writeText(value);
      copyTotpSecret.textContent = "Copied";
      setTimeout(() => { copyTotpSecret.textContent = "Copy Key"; }, 1400);
    } catch {
      securityMessage.textContent = "Press and hold the setup key to copy it.";
    }
  });

  totpSetupForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const code = totpSetupCode.value.replace(/\D/g, "").slice(0, 6);
    if (!/^\d{6}$/.test(code)) {
      securityMessage.textContent = "Enter the current 6-digit Microsoft Authenticator code.";
      return;
    }

    const button = totpSetupForm.querySelector("button[type='submit']");
    button.disabled = true;
    securityMessage.textContent = "Verifying Microsoft Authenticator…";
    try {
      await authApi("totpEnrollVerify", { code });
      totpSetupPanel.hidden = true;
      totpSecret.textContent = "—";
      totpSetupCode.value = "";
      securityMessage.textContent = "Microsoft Authenticator verified. Studio Admin security upgrade is complete.";
      await refreshSecurity();
      await refreshPublicSecurity();
    } catch (error) {
      securityMessage.textContent = error.message;
      totpSetupCode.select();
    } finally {
      button.disabled = false;
    }
  });

  projectForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const button = projectForm.querySelector('button[type="submit"]');
    if (button.disabled) return;
    button.disabled = true;
    projectForm.setAttribute("aria-busy", "true");
    const fd = new FormData(projectForm);
    const message = document.getElementById("projectMessage");
    message.textContent = "Creating project…";

    try {
      await api("createProject", {
        title: String(fd.get("title")).trim(),
        event_date: fd.get("event_date") || null,
        description: String(fd.get("description") || "").trim(),
        package_size: Number(fd.get("package_size")),
        package_price: Number(fd.get("package_price")),
        extra_photo_price: Number(fd.get("extra_photo_price")),
        status: fd.get("status")
      });
      message.textContent = "Project created. You can upload photos now.";
      projectForm.reset();
      projectForm.elements.package_size.value = 5;
      projectForm.elements.package_price.value = "25.00";
      projectForm.elements.extra_photo_price.value = "2.00";
      await refreshAll();
    } catch (error) {
      message.textContent = error.message;
    } finally {
      button.disabled = false;
      projectForm.removeAttribute("aria-busy");
    }
  });

  photoFilesInput.addEventListener("change", () => {
    const count = photoFilesInput.files.length;
    if (count > 20) {
      photoFilesInput.value = "";
      photoSelectionCount.textContent = "Please select no more than 20 photos at a time.";
      document.getElementById("uploadMessage").textContent = "Batch limit: 20 photos.";
      return;
    }
    photoSelectionCount.textContent = count
      ? count + " photo" + (count === 1 ? "" : "s") + " selected."
      : "No photos selected.";
    document.getElementById("uploadMessage").textContent = "";
  });

  uploadForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const projectId = uploadProject.value;
    const files = [...photoFilesInput.files];
    const message = document.getElementById("uploadMessage");
    const progress = document.getElementById("uploadProgress");
    const bar = progress.querySelector("span");
    const button = document.getElementById("uploadButton");

    if (!projectId || !files.length) return;
    if (files.length > 20) {
      message.textContent = "Please select no more than 20 photos at a time.";
      return;
    }

    const existingCodes = new Set(
      photos.filter((p) => p.project_id === projectId).map((p) => p.photo_code.toLowerCase())
    );

    progress.hidden = false;
    bar.style.width = "0%";
    button.disabled = true;
    let uploaded = 0;

    for (let index = 0; index < files.length; index++) {
      const file = files[index];
      const baseCode = filenameCode(file.name);
      let code = baseCode;
      let suffix = 2;
      while (existingCodes.has(code.toLowerCase())) code = `${baseCode}-${suffix++}`;
      existingCodes.add(code.toLowerCase());

      try {
        message.textContent = `Preparing ${index + 1} of ${files.length}…`;
        const blob = await makeWatermarkedPreview(file);
        const prepared = await api("prepareUpload", { project_id: projectId, photo_code: code, original_name: file.name });

        // Transfer the public preview and private original together.
        // Keep registerPhoto sequential so gallery order and cover selection stay stable.
        const originalType = file.type || "application/octet-stream";
        const [previewResult, originalResult] = await Promise.all([
          client.storage
            .from(cfg.bucket)
            .uploadToSignedUrl(prepared.preview.path, prepared.preview.token, blob, {
              contentType: "image/jpeg"
            }),
          client.storage
            .from("cbk-gallery-originals")
            .uploadToSignedUrl(prepared.original.path, prepared.original.token, file, {
              contentType: originalType
            })
        ]);
        if (previewResult.error) throw previewResult.error;
        if (originalResult.error) throw originalResult.error;

        await api("registerPhoto", {
          project_id: projectId,
          photo_code: code,
          storage_path: prepared.preview.path,
          original_path: prepared.original.path
        });

        uploaded++;
        bar.style.width = Math.round(((index + 1) / files.length) * 100) + "%";
        message.textContent = `Uploaded ${uploaded} of ${files.length} previews…`;
      } catch (error) {
        message.textContent = `Stopped after ${uploaded} uploads: ${error.message}`;
        break;
      }
    }

    if (uploaded === files.length) message.textContent = `${uploaded} photos added. Gallery is ready.`;
    button.disabled = false;
    photoFilesInput.value = "";
    photoSelectionCount.textContent = "No photos selected.";
    await refreshAll();
  });


  repairFiles.addEventListener("change", () => {
    const count = repairFiles.files.length;
    if (count > 20) {
      repairFiles.value = "";
      repairSelectionCount.textContent = "Please select no more than 20 originals at a time.";
      return;
    }
    repairSelectionCount.textContent = count
      ? count + " original" + (count === 1 ? "" : "s") + " selected."
      : "No originals selected.";
  });

  repairOriginalsForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const projectId = repairProject.value;
    const files = [...repairFiles.files];
    const message = document.getElementById("repairMessage");
    const progress = document.getElementById("repairProgress");
    const bar = progress.querySelector("span");
    const button = document.getElementById("repairButton");

    if (!projectId || !files.length) return;
    if (files.length > 20) {
      message.textContent = "Please select no more than 20 originals at a time.";
      return;
    }

    const missingByCode = new Map(
      photos
        .filter((photo) => photo.project_id === projectId && !photo.original_path)
        .map((photo) => [photo.photo_code.toLowerCase(), photo])
    );

    progress.hidden = false;
    bar.style.width = "0%";
    button.disabled = true;
    let matched = 0;
    let skipped = 0;

    for (let index = 0; index < files.length; index++) {
      const file = files[index];
      const code = filenameCode(file.name).toLowerCase();
      const photo = missingByCode.get(code);
      if (!photo) {
        skipped++;
        bar.style.width = Math.round(((index + 1) / files.length) * 100) + "%";
        continue;
      }

      try {
        message.textContent = `Attaching original ${index + 1} of ${files.length}…`;
        const prepared = await api("prepareOriginalRepair", { photo_id: photo.id, original_name: file.name });
        const { error: uploadError } = await client.storage
          .from("cbk-gallery-originals")
          .uploadToSignedUrl(prepared.path, prepared.token, file, {
            contentType: file.type || "application/octet-stream"
          });
        if (uploadError) throw uploadError;

        await api("attachOriginal", { photo_id: photo.id, original_path: prepared.path });
        matched++;
        bar.style.width = Math.round(((index + 1) / files.length) * 100) + "%";
      } catch (error) {
        message.textContent = `Stopped after ${matched} matched originals: ${error.message}`;
        button.disabled = false;
        await refreshAll();
        return;
      }
    }

    message.textContent = `${matched} originals attached${skipped ? `; ${skipped} filename${skipped === 1 ? "" : "s"} did not match a missing photo ID` : ""}.`;
    button.disabled = false;
    repairFiles.value = "";
    repairSelectionCount.textContent = "No originals selected.";
    await refreshAll();
  });

  async function makeWatermarkedPreview(file) {
    const bitmap = await createImageBitmap(file);
    const maxSide = 1800;
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();

    ctx.save();
    ctx.translate(width / 2, height / 2);
    ctx.rotate(-Math.PI / 6);
    ctx.font = `700 ${Math.max(26, Math.round(width / 24))}px Arial`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "rgba(255,255,255,.36)";
    ctx.strokeStyle = "rgba(0,0,0,.20)";
    ctx.lineWidth = 2;
    const text = "Capturedby_Kam";
    const stepX = Math.max(330, width * 0.34);
    const stepY = Math.max(180, height * 0.22);
    for (let y = -height; y <= height; y += stepY) {
      for (let x = -width; x <= width; x += stepX) {
        ctx.strokeText(text, x, y);
        ctx.fillText(text, x, y);
      }
    }
    ctx.restore();

    return await new Promise((resolve, reject) => {
      canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("Could not create preview.")), "image/jpeg", 0.82);
    });
  }

  let refreshPromise = null;
  async function refreshAll() {
    if (refreshPromise) return refreshPromise;
    refreshDashboardButton.disabled = true;
    adminRefreshStatus.textContent = "Updating data…";
    refreshPromise = (async () => {
      try {
        const data = await api("dashboard");
        projects = data.projects || [];
        photos = data.photos || [];
        photoCounts = new Map();
        for (const photo of photos) photoCounts.set(photo.project_id, (photoCounts.get(photo.project_id) || 0) + 1);
        orders = data.orders || [];
        bookings = data.bookings || [];
        bookingsAvailable = data.bookings_available !== false;
        seniorCounts = null;
        try {
          const senior = await api("campaignAdminSeniorList");
          seniorCounts = senior.counts || null;
          const known = new Map(bookings.map(b => [b.id,b]));
          for(const b of senior.bookings || []) known.set(b.id,b);
          bookings = Array.from(known.values()).sort((a,b)=>Date.parse(b.created_at)-Date.parse(a.created_at));
        } catch(error) { console.warn("Senior booking controls unavailable."); }
        renderStats();
        renderProjectSelect();
        renderProjects();
        renderOrders();
        renderBookings();
        adminRefreshStatus.textContent = "Updated " + new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
        return true;
      } catch (error) {
        adminRefreshStatus.textContent = "Update failed — tap Refresh data to retry";
        if (!dashboard.hidden) console.error(error);
        return false;
      }
    })();
    try { return await refreshPromise; }
    finally {
      refreshPromise = null;
      refreshDashboardButton.disabled = false;
    }
  }
  refreshDashboardButton.addEventListener("click", refreshAll);

  function renderStats() {
    document.getElementById("statProjects").textContent = projects.length;
    document.getElementById("statOpen").textContent = projects.filter((p) => p.status === "open").length;
    document.getElementById("statPhotos").textContent = photos.length;
    document.getElementById("statOrders").textContent = orders.filter((o) => !o.is_test && o.fulfillment_status === "new").length;
    document.getElementById("statAwaitingDelivery").textContent = orders.filter(order => !order.is_test && order.fulfillment_status !== "sent").length;
    document.getElementById("statInquiries").textContent = bookingsAvailable ? String(bookings.length) : "—";
    const latest = projects[0];
    document.getElementById("latestGalleryTitle").textContent = latest?.title || "No gallery yet";
    document.getElementById("latestGallerySummary").textContent = latest
      ? (photoCounts.get(latest.id) || 0) + " photos · " + latest.status + (latest.event_date ? " · " + latest.event_date : "")
      : "Create a project to get started.";
  }

  function renderProjectSelect() {
    const currentUpload = uploadProject.value;
    const currentRepair = repairProject.value;
    const options = '<option value="">Choose project…</option>' + projects.map((p) =>
      `<option value="${p.id}">${escapeHtml(p.title)} — ${p.status}</option>`
    ).join("");
    uploadProject.innerHTML = options;
    repairProject.innerHTML = options;
    if (projects.some((p) => p.id === currentUpload)) uploadProject.value = currentUpload;
    if (projects.some((p) => p.id === currentRepair)) repairProject.value = currentRepair;
  }

  // Display eligibility locally; the authenticated server rechecks before deleting.
  function galleryCleanupEligible(project) {
    const timestamps = [Date.parse(project.created_at)];
    if (project.event_date) timestamps.push(Date.parse(project.event_date + "T23:59:59Z"));
    for (const photo of photos) {
      if (photo.project_id === project.id) timestamps.push(Date.parse(photo.created_at));
    }
    return Date.now() - Math.max(...timestamps) >= 15 * 86400000;
  }

  function renderProjects() {
    const visibleProjects = projects.filter(project =>
      (projectStatus.value === "all" || project.status === projectStatus.value) &&
      includesQuery([project.title, project.slug, project.description, project.event_date], projectSearch.value));
    resultCount("adminProjectCount", visibleProjects.length, projects.length, "galleries");
    if (!projects.length) {
      projectList.innerHTML = '<div class="cbk-admin-empty">No projects yet. Create your first gallery above.</div>';
      return;
    }

    if (!visibleProjects.length) {
      projectList.innerHTML = '<div class="cbk-admin-empty">No galleries match your search and visibility filter.</div>';
      return;
    }
    projectList.innerHTML = visibleProjects.map((p) => {
      const count = photoCounts.get(p.id) || 0;
      const cleanupEligible = galleryCleanupEligible(p);
      return `<article class="cbk-admin-project">
        <div>
          <span class="cbk-status cbk-status-${p.status}">${p.status}</span>
          <h3>${escapeHtml(p.title)}</h3>
          <p>${count} photos · ${p.package_size} for $${Number(p.package_price).toFixed(0)} · +$${Number(p.extra_photo_price || 0).toFixed(0)} each extra</p>
        </div>
        <div class="cbk-admin-actions">
          <button class="button" type="button" data-upload="${p.id}">Add Photos</button>
          <button class="button" type="button" data-edit="${p.id}">Edit</button>
          <button class="button" type="button" data-photos="${p.id}">Manage Photos</button>
          <button class="button" type="button" data-cleanup="${p.id}" ${cleanupEligible && count ? "" : "disabled"} title="${cleanupEligible ? "Review and remove unpurchased photos" : "Available 15 days after the event and latest upload"}">Clear Dated Gallery</button>
          <a class="button" href="gallery.html?project=${encodeURIComponent(p.slug)}" target="_blank" rel="noopener">Preview</a>
          <a class="button" href="qr.html?project=${encodeURIComponent(p.slug)}&label=${encodeURIComponent(p.title)}" target="_blank" rel="noopener">QR Code</a>
          <button class="button" type="button" data-status="${p.id}" data-next="${p.status === "open" ? "closed" : "open"}">${p.status === "open" ? "Close" : "Open"}</button>
          <button class="button cbk-danger" type="button" data-delete="${p.id}">Delete</button>
        </div>
        <div class="cbk-project-photo-panel" id="photo-panel-${p.id}" hidden></div>
      </article>`;
    }).join("");

    projectList.querySelectorAll("[data-edit]").forEach((button) => button.addEventListener("click", () => openEditProject(button.dataset.edit)));
    projectList.querySelectorAll("[data-photos]").forEach((button) => button.addEventListener("click", () => toggleProjectPhotos(button.dataset.photos)));

    projectList.querySelectorAll("[data-upload]").forEach((button) => button.addEventListener("click", () => {
      uploadProject.value = button.dataset.upload;
      document.getElementById("uploadForm").scrollIntoView({ behavior: "smooth", block: "center" });
    }));

    projectList.querySelectorAll("[data-status]").forEach((button) => button.addEventListener("click", async () => {
      try {
        await api("setProjectStatus", { project_id: button.dataset.status, status: button.dataset.next });
        await refreshAll();
      } catch (error) { alert(error.message); }
    }));

    projectList.querySelectorAll("[data-cleanup]").forEach(button => button.addEventListener("click", async () => {
      button.disabled = true;
      try {
        const projectId = button.dataset.cleanup;
        const review = await api("getGalleryCleanupPreview", { project_id: projectId });
        if (!review.eligible) throw Error("Gallery is not yet eligible. Available after " + new Date(review.eligible_at).toLocaleDateString() + ".");
        if (review.blocked) throw Error("A real order needs its photo selections verified first.");
        if (!review.removable_photos) {
          alert("No unpurchased photos are eligible to clear. Purchased photos and order records remain protected.");
          return;
        }
        const message = 'Clear dated gallery "' + review.title + '"?\\n\\n' +
          review.removable_photos + " unpurchased photos will be permanently removed.\\n" +
          review.protected_photos + " photos protected for real orders.\\n" +
          review.test_orders + " test orders excluded from real sales.\\n\\n" +
          "The gallery will be closed. No customer sales records will be deleted.";
        if (!confirm(message)) return;
        const result = await api("clearDatedGallery", { project_id: projectId, confirm: "CLEAR DATED GALLERY" });
        alert("Cleared " + result.cleared + " eligible photos; preserved " + result.protected_photos + " purchased photos and all order records.");
        await refreshAll();
      } catch (error) {
        alert(error.message);
      } finally {
        button.disabled = false;
      }
    }));

    projectList.querySelectorAll("[data-delete]").forEach((button) => button.addEventListener("click", async () => {
      const project = projects.find((p) => p.id === button.dataset.delete);
      if (!confirm(`Delete "${project?.title}" and its gallery photos? This cannot be undone.`)) return;
      try {
        await api("deleteProject", { project_id: button.dataset.delete });
        await refreshAll();
      } catch (error) { alert(error.message); }
    }));
  }

  function renderBookings() {
    if (!bookingList) return;
    const seniorStatus = document.getElementById("seniorBookingCounts");
    if(seniorStatus) seniorStatus.textContent = seniorCounts
      ? seniorCounts.paid+" / "+seniorCounts.capacity+" paid · "+seniorCounts.held+" held · "+seniorCounts.remaining+" available · "+seniorCounts.new+" new requests"
      : "Senior capacity could not be verified. Refresh before sending invoices.";
    const visibleBookings = bookings.filter(booking => includesQuery([booking.name, booking.email, booking.phone, booking.shoot_type, booking.message, booking.preferred_date], bookingSearch.value));
    resultCount("adminBookingCount", visibleBookings.length, bookings.length, "inquiries");
    if (!bookingsAvailable) {
      bookingList.innerHTML = '<div class="cbk-admin-empty">Booking inquiries are currently unavailable. Refresh to retry.</div>';
      return;
    }
    if (!bookings.length) {
      bookingList.innerHTML = '<div class="cbk-admin-empty">No website booking inquiries yet.</div>';
      return;
    }

    if (!visibleBookings.length) {
      bookingList.innerHTML = '<div class="cbk-admin-empty">No inquiries match your search.</div>';
      return;
    }
    bookingList.innerHTML = visibleBookings.map((booking) => {
      const when = new Date(booking.created_at);
      const date = Number.isNaN(when.getTime()) ? "" : when.toLocaleString();
      const contact = booking.email ? '<a href="mailto:' + encodeURIComponent(booking.email) + '">' + escapeHtml(booking.email) + '</a>' : "No email";
      const isSenior = booking.shoot_type===seniorType;
      const labels={new:"NEW REQUEST",contacted:"SLOT HELD / AWAITING PAYMENT",booked:"PAYMENT CONFIRMED",closed:"CLOSED"};
      const validId=/^[0-9a-f-]{36}$/i.test(String(booking.id||""));
      const btn=(op,label)=>'<button class="button" type="button" data-senior-op="'+op+'" data-senior-id="'+escapeHtml(booking.id)+'">'+label+'</button>';
      const controls = isSenior && validId && seniorCounts ? '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">'
        +(booking.status==="new" ? (seniorCounts.remaining>0&&Date.now()<Date.parse("2027-01-09T00:00:00-05:00")?btn("hold","Hold spot"):"")+btn("release","Close request") : booking.status==="contacted" ? '<a class="button" href="https://squareup.com/dashboard/invoices" target="_blank" rel="noopener noreferrer">Open Square Invoices ↗</a>'+btn("paid","Confirm $100 paid")+btn("release","Cancel / release") : "")
        +'</div>' : "";
      const invoice = isSenior&&booking.status==="booked" ? '<p class="cbk-admin-help">Square invoice: '+escapeHtml(booking.senior_invoice_ref||"Not recorded")+' · Payment date: '+escapeHtml(booking.senior_payment_date||"Not recorded")+'</p>' : "";
      return '<article class="cbk-booking-inquiry">'
        + '<div class="cbk-order-top"><div>'
        + '<span class="cbk-status cbk-status-new">' + escapeHtml(isSenior?(labels[booking.status]||booking.status):(booking.status||"new")) + '</span>'
        + '<h3>' + escapeHtml(booking.name || "Customer") + ' · ' + escapeHtml(booking.shoot_type || "Project") + '</h3>'
        + '</div><time>' + escapeHtml(date) + '</time></div>'
        + '<div class="cbk-order-contact"><span>' + contact + '</span>'
        + '<span>' + escapeHtml(booking.phone || "No phone") + '</span>'
        + '<span>' + escapeHtml(booking.preferred_date || "Date TBD") + '</span>'
        + '<span>' + escapeHtml(booking.budget || "Budget TBD") + '</span></div>'
        + '<p class="cbk-booking-note">' + escapeHtml(booking.message || "") + '</p>'
        + invoice + controls + '</article>';
    }).join("");
  }

  bookingList?.addEventListener("click",async event=>{
    const button=event.target.closest("[data-senior-op]");
    if(!button||seniorActionBusy||!seniorCounts)return;
    const booking=bookings.find(b=>b.id===button.dataset.seniorId&&b.shoot_type===seniorType);
    if(!booking)return;
    const operation=button.dataset.seniorOp;
    const payload={id:booking.id,operation};
    if(operation==="hold"){
      if(!confirm("Hold one of the 20 spots for "+booking.name+"? Confirm availability and agreement before sending a full $100 Square invoice. Set the payment deadline no later than January 8, 2027."))return;
    }else if(operation==="paid"){
      if(!confirm("Have you independently verified that the matching Square invoice was paid IN FULL for $100, within the promotion period? This records payment; it does not charge the customer."))return;
      const invoice=prompt("Square invoice ID or unique invoice number");if(!invoice||invoice.trim().length<3)return;
      const today=new Date().toLocaleDateString("en-CA",{timeZone:"America/New_York",year:"numeric",month:"2-digit",day:"2-digit"});
      const paidDate=prompt("Actual payment date (YYYY-MM-DD)",today);
      if(!paidDate||!/^\d{4}-\d{2}-\d{2}$/.test(paidDate))return;
      Object.assign(payload,{verified:true,invoice_ref:invoice.trim(),payment_date:paidDate});
    }else if(operation==="release"){
      if(!confirm("Close this request? If an invoice was sent, cancel it in Square and verify that it is unpaid and no longer payable before releasing the spot."))return;
      payload.verified=true;
    }else return;
    seniorActionBusy=true;button.disabled=true;
    try{const result=await api("campaignAdminSeniorUpdate",payload);if(!result.ok)throw Error("Booking update failed.");await refreshAll();if(operation==="hold")alert("Spot held. Send the $100 invoice through Square after the customer accepts the agreement.");}
    catch(error){alert(error.message||"Unable to update booking. Refresh before retrying.");}
    finally{seniorActionBusy=false;button.disabled=false;}
  });

  function orderStage(order) {
    if (order.fulfillment_status === "sent") return "sent";
    if (order.payment_status === "confirmed") return "paid";
    return "new";
  }

  function renderOrders() {
    const statusOrders = orderFilter === "all" ? orders : orders.filter((o) => orderStage(o) === orderFilter);
    const visibleOrders = statusOrders.filter(order => includesQuery([order.order_code, order.customer_name, order.customer_email, order.customer_phone, order.cbk_shop_projects?.title, ...(order.selected_photo_codes || [])], orderSearch.value));
    resultCount("adminOrderCount", visibleOrders.length, statusOrders.length, "orders");
    document.querySelectorAll("[data-order-filter]").forEach(button => {
      const status = button.dataset.orderFilter;
      const count = status === "all" ? orders.length : orders.filter(order => orderStage(order) === status).length;
      button.textContent = status.toUpperCase() + " · " + count;
      button.setAttribute("aria-pressed", String(status === orderFilter));
    });
    if (!visibleOrders.length) {
      orderList.innerHTML = '<div class="cbk-admin-empty">' + (orderSearch.value ? 'No orders match your search in this status.' : 'No orders in this status.') + '</div>';
      return;
    }

    orderList.innerHTML = visibleOrders.map((o) => `
      <article class="cbk-order-card">
        <div class="cbk-order-top">
          <div>
            <span class="cbk-status cbk-status-${orderStage(o)}">${o.is_test ? "TEST · " : ""}${orderStage(o).toUpperCase()}</span>
            <h3>${escapeHtml(o.order_code)} · ${escapeHtml(o.customer_name)}</h3>
            <p>${escapeHtml(o.cbk_shop_projects?.title || "Gallery")} · $${Number(o.amount).toFixed(2)} · ${escapeHtml(o.payment_method)}</p>
          </div>
          <time>${new Date(o.created_at).toLocaleString()}</time>
        </div>
        <div class="cbk-order-codes">${o.selected_photo_codes.map((c) => `<span>${escapeHtml(c)}</span>`).join("")}</div>
        <div class="cbk-order-contact">
          <span>${o.customer_email ? escapeHtml(o.customer_email) : "No email"}</span>
          <span>${o.customer_phone ? escapeHtml(o.customer_phone) : "No phone"}</span>
          <span>Delivery: ${escapeHtml(o.delivery_method)}</span>
        </div>
        <div class="cbk-admin-actions">
          <button class="button button-dark" data-deliver="${o.id}" type="button">${o.fulfillment_status === "sent" ? "Delivered ✓" : (o.payment_status === "confirmed" ? "Resend Delivery" : "Confirm Payment & Send Photos")}</button>
          <button class="button" data-test-order="${o.id}" type="button">${o.is_test ? "Mark as real order" : "Mark as test order"}</button>
        </div>
      </article>`).join("");

    orderList.querySelectorAll("[data-test-order]").forEach(button => button.addEventListener("click", async () => {
      const order = orders.find(item => item.id === button.dataset.testOrder);
      if (!order) return;
      const next = !order.is_test;
      if (!confirm(next ? "Mark this transaction as a TEST? It will not count as a real purchase during cleanup." : "Mark this transaction as REAL? Its purchased photos will be protected.")) return;
      button.disabled = true;
      try {
        await api("markOrderTest", { order_id: order.id, is_test: next });
        await refreshAll();
      } catch (error) {
        alert(error.message);
      } finally {
        button.disabled = false;
      }
    }));

    orderList.querySelectorAll("[data-deliver]").forEach((button) => button.addEventListener("click", async () => {
      const order = orders.find((item) => item.id === button.dataset.deliver);
      if (!order) return;
      const actionText = order.payment_status === "confirmed" ? "Resend delivery email?" : "Confirm payment and send the purchased photos now?";
      if (!confirm(actionText)) return;
      const originalText = button.textContent;
      button.disabled = true;
      button.textContent = order.payment_status === "confirmed" ? "Resending…" : "Confirming & Sending…";
      try {
        await api("confirmAndDeliver", { order_id: order.id });
        await refreshAll();
      } catch (error) {
        alert(error.message);
        button.disabled = false;
        button.textContent = originalText;
      }
    }));
  }


  function openEditProject(projectId) {
    const p = projects.find((item) => item.id === projectId);
    if (!p) return;
    editProjectForm.elements.project_id.value = p.id;
    editProjectForm.elements.title.value = p.title || "";
    editProjectForm.elements.event_date.value = p.event_date || "";
    editProjectForm.elements.description.value = p.description || "";
    editProjectForm.elements.package_size.value = p.package_size;
    editProjectForm.elements.package_price.value = Number(p.package_price).toFixed(2);
    editProjectForm.elements.extra_photo_price.value = Number(p.extra_photo_price || 0).toFixed(2);
    editProjectForm.elements.status.value = p.status;
    editProjectMessage.textContent = "";
    editProjectDialog.showModal();
  }

  editProjectForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const fd = new FormData(editProjectForm);
    editProjectMessage.textContent = "Saving changes…";
    try {
      await api("updateProject", {
        project_id: fd.get("project_id"),
        title: String(fd.get("title") || "").trim(),
        event_date: fd.get("event_date") || null,
        description: String(fd.get("description") || "").trim(),
        package_size: Number(fd.get("package_size")),
        package_price: Number(fd.get("package_price")),
        extra_photo_price: Number(fd.get("extra_photo_price")),
        status: fd.get("status")
      });
      editProjectDialog.close();
      await refreshAll();
    } catch (error) {
      editProjectMessage.textContent = error.message;
    }
  });

  document.getElementById("closeEditProject").addEventListener("click", () => editProjectDialog.close());

  function toggleProjectPhotos(projectId) {
    const panel = document.getElementById("photo-panel-" + projectId);
    if (!panel) return;
    if (!panel.hidden) {
      panel.hidden = true;
      return;
    }

    const projectPhotos = photos.filter((photo) => photo.project_id === projectId);
    if (!projectPhotos.length) {
      panel.innerHTML = '<div class="cbk-admin-empty">No photos in this gallery yet.</div>';
    } else {
      panel.innerHTML = '<div class="cbk-admin-photo-grid">' + projectPhotos.map((photo) => {
        const url = client.storage.from(cfg.bucket).getPublicUrl(photo.storage_path).data.publicUrl;
        const originalStatus = photo.original_path ? "Original ready" : "Original missing";
        return '<article class="cbk-admin-photo"><img src="' + url + '" alt=""><span>' + escapeHtml(photo.photo_code) + '</span><small class="' + (photo.original_path ? 'cbk-original-ready' : 'cbk-original-missing') + '">' + originalStatus + '</small><button class="button cbk-danger" type="button" data-delete-photo="' + photo.id + '">Delete</button></article>';
      }).join("") + '</div>';

      panel.querySelectorAll("[data-delete-photo]").forEach((button) => button.addEventListener("click", async () => {
        const photo = photos.find((item) => item.id === button.dataset.deletePhoto);
        if (!photo || !confirm('Delete photo "' + photo.photo_code + '" from this gallery?')) return;
        try {
          await api("deletePhoto", { photo_id: photo.id });
          await refreshAll();
          const refreshedPanel = document.getElementById("photo-panel-" + projectId);
          if (refreshedPanel) {
            refreshedPanel.hidden = true;
            toggleProjectPhotos(projectId);
          }
        } catch (error) {
          alert(error.message);
        }
      }));
    }
    panel.hidden = false;
  }

  document.querySelectorAll("[data-order-filter]").forEach((button) => button.addEventListener("click", () => {
    orderFilter = button.dataset.orderFilter;
    document.querySelectorAll("[data-order-filter]").forEach((item) => item.classList.toggle("is-active", item === button));
    renderOrders();
  }));

  document.getElementById("refreshButton").addEventListener("click", refreshAll);
  projectSearch.addEventListener("input", renderProjects);
  projectStatus.addEventListener("change", renderProjects);
  orderSearch.addEventListener("input", renderOrders);
  bookingSearch.addEventListener("input", renderBookings);

  function filenameCode(name) {
    return String(name).replace(/\.[^.]+$/, "").trim().replace(/\s+/g, "-").slice(0, 80) || "CBK-PHOTO";
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (m) => ({ "&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#039;" }[m]));
  }

  const ADMIN_IDLE_MS = 10 * 60 * 1000;
  const BACKGROUND_LOCK_MS = 60 * 1000;
  let idleTimer = null;
  let hiddenAt = 0;
  let lastActivity = Date.now();
  let locking = false;

  async function lockAdmin(message) {
    if (locking || dashboard.hidden) return;
    locking = true;
    showLogin(message || "Session locked. Unlock with your passkey.");
    clearPendingMfa();
    try { await requestJson("/api/admin-auth", "logout"); } catch {}
    await refreshPublicSecurity();
    locking = false;
  }

  function resetIdleTimer() {
    clearTimeout(idleTimer);
    if (dashboard.hidden) return;
    lastActivity = Date.now();
    idleTimer = setTimeout(() => {
      lockAdmin("Admin locked after 10 minutes of inactivity.");
    }, ADMIN_IDLE_MS);
  }

  ["pointerdown","keydown","touchstart"].forEach((eventName) => {
    window.addEventListener(eventName, resetIdleTimer, { passive: true });
  });

  // The native Face ID / passkey ceremony is required again after leaving the app.
  // Never lock the unauthenticated PIN/TOTP flow when switching to Authenticator.
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      hiddenAt = Date.now();
    } else if (hiddenAt && !dashboard.hidden && Date.now() - hiddenAt >= BACKGROUND_LOCK_MS) {
      lockAdmin("Welcome back. Verify with Face ID / passkey.");
    }
    if (!document.hidden) hiddenAt = 0;
  });
  window.addEventListener("pageshow", event => {
    if (event.persisted && !dashboard.hidden) {
      lockAdmin("Security lock restored. Sign in again.");
    }
  });

  // Keep server idle tracking synchronized with actual interaction, not passive open tabs.
  setInterval(async () => {
    if (dashboard.hidden || document.hidden || Date.now() - lastActivity > 2 * 60 * 1000) return;
    try { await authApi("securityStatus"); } catch {}
  }, 60 * 1000);

  async function initializeAdmin() {
    // Never silently enter Admin based solely on a prior browser cookie.
    showLogin("Unlock with your device passkey or PIN + Authenticator.");
    try { await requestJson("/api/admin-auth", "logout"); } catch {}
    await refreshPublicSecurity();
    restorePendingMfa();
  }

  initializeAdmin();
})();
