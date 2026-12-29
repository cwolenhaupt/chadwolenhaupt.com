export function mergeCompletedDates(localDates, remoteDates) {
  return [...new Set([...(localDates || []), ...(remoteDates || [])])].sort();
}

export function normalizeEmail(value) {
  if (typeof value !== "string") {
    return null;
  }
  const email = value.trim().toLowerCase();
  return email.includes("@") ? email : null;
}

export function resolveAuthRedirectUrl(
  locationLike = globalThis.location,
  appPath = "/mybiblereadingplan/",
) {
  const callbackSuffix = "auth/callback/";
  if (!locationLike) {
    return `https://chadwolenhaupt.com${appPath}${callbackSuffix}`;
  }
  const origin = locationLike.origin || "https://chadwolenhaupt.com";
  const host = locationLike.hostname || "";
  const path = locationLike.pathname || "/";

  let appBase;
  if (host.endsWith("chadwolenhaupt.com")) {
    appBase = `${origin}${appPath}`;
  } else if (path.includes("/mybiblereadingplan")) {
    const idx = path.indexOf("/mybiblereadingplan");
    const prefix = path.slice(0, idx + "/mybiblereadingplan".length);
    appBase = `${origin}${prefix.endsWith("/") ? prefix : `${prefix}/`}`;
  } else {
    const folder = path.endsWith("/") ? path : path.replace(/[^/]+$/, "");
    appBase = `${origin}${folder.endsWith("/") ? folder : `${folder}/`}`;
  }

  if (!appBase.endsWith("/")) {
    appBase += "/";
  }
  return `${appBase}${callbackSuffix}`;
}

export function createCloudClient({
  supabaseUrl,
  anonKey,
  fetchImpl = fetch,
  storage = localStorage,
}) {
  if (!supabaseUrl || !anonKey) {
    return null;
  }

  const authStorageKey = "my-bible-plan:supabase-session";
  let session = null;

  try {
    session = JSON.parse(storage.getItem(authStorageKey) || "null");
  } catch {
    session = null;
  }

  function saveSession(next) {
    session = next;
    if (next) {
      storage.setItem(authStorageKey, JSON.stringify(next));
    } else {
      storage.removeItem(authStorageKey);
    }
  }

  async function request(path, { method = "GET", body, headers = {}, query } = {}) {
    const url = new URL(`${supabaseUrl}${path}`);
    if (query) {
      for (const [key, value] of Object.entries(query)) {
        if (value != null && value !== "") {
          url.searchParams.set(key, value);
        }
      }
    }
    const response = await fetchImpl(url.toString(), {
      method,
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${session?.access_token || anonKey}`,
        "Content-Type": "application/json",
        ...headers,
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const text = await response.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = text;
    }
    if (!response.ok) {
      const message =
        (data && data.msg) ||
        (data && data.error_description) ||
        (data && data.message) ||
        `Request failed (${response.status})`;
      throw new Error(message);
    }
    return data;
  }

  async function hydrateSession(tokens) {
    saveSession(tokens);
    try {
      const user = await request("/auth/v1/user");
      saveSession({ ...tokens, user });
    } catch {
      // token session still usable without hydrated user profile
    }
    return session;
  }

  return {
    isConfigured: true,
    getSession() {
      return session;
    },
    async sendMagicLink(email, redirectTo) {
      const normalized = normalizeEmail(email);
      if (!normalized) {
        throw new Error("Enter a valid email address.");
      }
      // GoTrue expects redirect_to as a query param, not only a body field.
      await request("/auth/v1/otp", {
        method: "POST",
        query: redirectTo ? { redirect_to: redirectTo } : undefined,
        body: {
          email: normalized,
          create_user: true,
        },
        headers: {
          Authorization: `Bearer ${anonKey}`,
        },
      });
      return normalized;
    },
    async verifyEmailCode(email, token) {
      const normalized = normalizeEmail(email);
      const code = String(token || "").trim();
      if (!normalized) {
        throw new Error("Enter the same email address you used for the magic link.");
      }
      if (!/^\d{6,8}$/.test(code)) {
        throw new Error("Enter the 6-digit code from your email.");
      }
      const verified = await request("/auth/v1/verify", {
        method: "POST",
        body: {
          email: normalized,
          token: code,
          type: "email",
        },
        headers: {
          Authorization: `Bearer ${anonKey}`,
        },
      });
      return hydrateSession({
        access_token: verified.access_token,
        refresh_token: verified.refresh_token,
        user: verified.user,
      });
    },
    async exchangeCodeFromUrl(url = globalThis.location?.href) {
      if (!url) return null;
      const parsed = new URL(url);
      const hash = new URLSearchParams(parsed.hash.replace(/^#/, ""));
      const access_token =
        parsed.searchParams.get("access_token") || hash.get("access_token");
      const refresh_token =
        parsed.searchParams.get("refresh_token") || hash.get("refresh_token");
      if (access_token) {
        return hydrateSession({ access_token, refresh_token });
      }

      const token_hash =
        parsed.searchParams.get("token_hash") || hash.get("token_hash");
      const type = parsed.searchParams.get("type") || hash.get("type") || "email";
      if (token_hash) {
        const verified = await request("/auth/v1/verify", {
          method: "POST",
          body: { token_hash, type },
          headers: { Authorization: `Bearer ${anonKey}` },
        });
        return hydrateSession({
          access_token: verified.access_token,
          refresh_token: verified.refresh_token,
          user: verified.user,
        });
      }

      const code = parsed.searchParams.get("code");
      if (!code) {
        return null;
      }
      const data = await request("/auth/v1/token?grant_type=pkce", {
        method: "POST",
        body: { auth_code: code },
        headers: { Authorization: `Bearer ${anonKey}` },
      }).catch(async () =>
        request("/auth/v1/token?grant_type=authorization_code", {
          method: "POST",
          body: { auth_code: code },
          headers: { Authorization: `Bearer ${anonKey}` },
        }),
      );
      return hydrateSession({
        access_token: data.access_token,
        refresh_token: data.refresh_token,
        user: data.user,
      });
    },
    async signOut() {
      if (session?.access_token) {
        try {
          await request("/auth/v1/logout", { method: "POST" });
        } catch {
          // local sign-out still proceeds
        }
      }
      saveSession(null);
    },
    async ensureProfile({ reminderTime, reminderEnabled, timezone }) {
      if (!session?.access_token) {
        throw new Error("Sign in required.");
      }
      const user = session.user || (await request("/auth/v1/user"));
      const id = user.id;
      const email = user.email || null;
      await request("/rest/v1/profiles?on_conflict=id", {
        method: "POST",
        headers: {
          Prefer: "resolution=merge-duplicates,return=minimal",
        },
        body: {
          id,
          email,
          reminder_time: reminderTime,
          reminder_enabled: reminderEnabled,
          timezone,
          updated_at: new Date().toISOString(),
        },
      });
      return { id, email };
    },
    async fetchCompletedDates() {
      const rows = await request(
        "/rest/v1/completed_days?select=plan_date&order=plan_date.asc",
      );
      return (rows || []).map((row) => row.plan_date);
    },
    async replaceCompletedDates(dates) {
      const user = session.user || (await request("/auth/v1/user"));
      const userId = user.id;
      const existing = await this.fetchCompletedDates();
      const desired = new Set(dates);
      const current = new Set(existing);
      const toAdd = [...desired].filter((date) => !current.has(date));
      const toRemove = [...current].filter((date) => !desired.has(date));
      if (toAdd.length) {
        await request("/rest/v1/completed_days", {
          method: "POST",
          headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
          body: toAdd.map((plan_date) => ({ user_id: userId, plan_date })),
        });
      }
      for (const plan_date of toRemove) {
        await request(
          `/rest/v1/completed_days?plan_date=eq.${encodeURIComponent(plan_date)}`,
          { method: "DELETE", headers: { Prefer: "return=minimal" } },
        );
      }
    },
    async syncCompletedDates(localDates) {
      const remote = await this.fetchCompletedDates();
      const merged = mergeCompletedDates(localDates, remote);
      await this.replaceCompletedDates(merged);
      return merged;
    },
    async deleteBackupData() {
      if (!session?.access_token) {
        throw new Error("Sign in required.");
      }
      await request("/rest/v1/completed_days?plan_date=gte.2027-01-01", {
        method: "DELETE",
        headers: { Prefer: "return=minimal" },
      });
      await request("/rest/v1/push_subscriptions?id=not.is.null", {
        method: "DELETE",
        headers: { Prefer: "return=minimal" },
      });
      await request("/rest/v1/profiles?id=not.is.null", {
        method: "DELETE",
        headers: { Prefer: "return=minimal" },
      });
      try {
        await request("/auth/v1/user", { method: "DELETE" });
      } catch {
        // Row cleanup still succeeded; auth user removal can require dashboard help.
      }
      saveSession(null);
    },
  };
}
