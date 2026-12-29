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

  async function request(path, { method = "GET", body, headers = {} } = {}) {
    const response = await fetchImpl(`${supabaseUrl}${path}`, {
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
      await request("/auth/v1/otp", {
        method: "POST",
        body: {
          email: normalized,
          create_user: true,
          ...(redirectTo ? { email_redirect_to: redirectTo } : {}),
        },
        headers: {
          Authorization: `Bearer ${anonKey}`,
        },
      });
      return normalized;
    },
    async exchangeCodeFromUrl(url = globalThis.location?.href) {
      if (!url) return null;
      const parsed = new URL(url);
      const code = parsed.searchParams.get("code");
      if (!code) {
        // hash tokens from older magic links
        const hash = new URLSearchParams(parsed.hash.replace(/^#/, ""));
        const access_token = hash.get("access_token");
        const refresh_token = hash.get("refresh_token");
        if (access_token) {
          saveSession({ access_token, refresh_token });
          return session;
        }
        return null;
      }
      const data = await request("/auth/v1/token?grant_type=pkce", {
        method: "POST",
        body: { auth_code: code },
        headers: { Authorization: `Bearer ${anonKey}` },
      }).catch(async () =>
        // fallback grant type used by some projects
        request("/auth/v1/token?grant_type=authorization_code", {
          method: "POST",
          body: { auth_code: code },
          headers: { Authorization: `Bearer ${anonKey}` },
        }),
      );
      saveSession({
        access_token: data.access_token,
        refresh_token: data.refresh_token,
        user: data.user,
      });
      return session;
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
