/* طبقة البيانات: نفس الواجهة للمحرّكين — محلي (تجربة) و Supabase (حقيقي). */
(function () {
    const CFG = window.CONFIG || {};
    const MOCK_KEY = "villa-mock-db";
    const TOKEN_KEY = "villa-token";
    const REFRESH_KEY = "villa-refresh";
    const useSupabase = !!(CFG.SUPABASE_URL && CFG.SUPABASE_ANON_KEY);

    function readMock() {
        const raw = localStorage.getItem(MOCK_KEY);
        if (raw) return JSON.parse(raw);
        const fresh = JSON.parse(JSON.stringify(window.SEED));
        localStorage.setItem(MOCK_KEY, JSON.stringify(fresh));
        return fresh;
    }
    function writeMock(db) { localStorage.setItem(MOCK_KEY, JSON.stringify(db)); }

    function sbHeaders(extra) {
        const token = localStorage.getItem(TOKEN_KEY);
        return Object.assign({
            apikey: CFG.SUPABASE_ANON_KEY,
            Authorization: "Bearer " + (token || CFG.SUPABASE_ANON_KEY),
            "Content-Type": "application/json"
        }, extra || {});
    }
    async function refreshSession() {
        const rt = localStorage.getItem(REFRESH_KEY);
        if (!rt) return false;
        const res = await fetch(CFG.SUPABASE_URL.replace(/\/$/, "") + "/auth/v1/token?grant_type=refresh_token", {
            method: "POST",
            headers: { apikey: CFG.SUPABASE_ANON_KEY, "Content-Type": "application/json" },
            body: JSON.stringify({ refresh_token: rt })
        });
        if (!res.ok) return false;
        const body = await res.json();
        localStorage.setItem(TOKEN_KEY, body.access_token);
        if (body.refresh_token) localStorage.setItem(REFRESH_KEY, body.refresh_token);
        return true;
    }
    async function sb(path, opts, retried) {
        const res = await fetch(CFG.SUPABASE_URL.replace(/\/$/, "") + path, opts);
        const text = await res.text();
        const body = text ? JSON.parse(text) : null;
        if (res.status === 401 && !retried && path.indexOf("/auth/v1/token") !== 0) {
            if (await refreshSession()) {
                const retry = Object.assign({}, opts, { headers: sbHeaders(Object.assign({}, (opts || {}).headers)) });
                if (opts && opts.headers && opts.headers.Prefer) retry.headers.Prefer = opts.headers.Prefer;
                return sb(path, retry, true);
            }
        }
        if (!res.ok) throw new Error((body && (body.message || body.error_description || body.error)) || ("HTTP " + res.status));
        return body;
    }

    const DB = {
        mode: useSupabase ? "supabase" : "mock",
        isMock: !useSupabase,

        async getSettings() {
            if (!useSupabase) return readMock().settings;
            const rows = await sb("/rest/v1/settings?select=*&id=eq.1", { headers: sbHeaders() });
            return rows[0] || JSON.parse(JSON.stringify(window.SEED.settings));
        },
        async saveSettings(s) {
            if (!useSupabase) { const db = readMock(); db.settings = s; writeMock(db); return s; }
            await sb("/rest/v1/settings", { method: "POST", headers: sbHeaders({ Prefer: "resolution=merge-duplicates" }), body: JSON.stringify([Object.assign({ id: 1 }, s)]) });
            return s;
        },

        async listVenues() {
            if (!useSupabase) return readMock().venues.slice().sort((a, b) => (a.sort || 0) - (b.sort || 0));
            return sb("/rest/v1/venues?select=*&order=sort.asc", { headers: sbHeaders() });
        },
        async saveVenue(v) {
            if (!useSupabase) {
                const db = readMock();
                const i = db.venues.findIndex((x) => x.id === v.id);
                if (i >= 0) db.venues[i] = v; else db.venues.push(v);
                writeMock(db); return v;
            }
            await sb("/rest/v1/venues", { method: "POST", headers: sbHeaders({ Prefer: "resolution=merge-duplicates" }), body: JSON.stringify([v]) });
            return v;
        },
        async deleteVenue(id) {
            if (!useSupabase) { const db = readMock(); db.venues = db.venues.filter((x) => x.id !== id); writeMock(db); return; }
            await sb("/rest/v1/venues?id=eq." + encodeURIComponent(id), { method: "DELETE", headers: sbHeaders() });
        },

        async uploadPhoto(file) {
            if (!useSupabase) {
                const dataUrl = await new Promise((resolve, reject) => {
                    const fr = new FileReader();
                    fr.onload = () => resolve(fr.result);
                    fr.onerror = reject;
                    fr.readAsDataURL(file);
                });
                return { src: dataUrl, alt: "" };
            }
            const name = Date.now() + "-" + Math.random().toString(36).slice(2, 8) + ".jpg";
            const token = localStorage.getItem(TOKEN_KEY);
            const res = await fetch(CFG.SUPABASE_URL.replace(/\/$/, "") + "/storage/v1/object/" + CFG.BUCKET + "/" + name, {
                method: "POST",
                headers: { apikey: CFG.SUPABASE_ANON_KEY, Authorization: "Bearer " + (token || CFG.SUPABASE_ANON_KEY), "Content-Type": "image/jpeg", "x-upsert": "false" },
                body: file
            });
            if (!res.ok) throw new Error("فشل رفع الصورة: " + (await res.text()));
            return { src: CFG.SUPABASE_URL.replace(/\/$/, "") + "/storage/v1/object/public/" + CFG.BUCKET + "/" + name, alt: "" };
        },

        async listAvailability() {
            if (!useSupabase) return readMock().availability || [];
            return sb("/rest/v1/availability?select=venue_id,date,period,status", { headers: sbHeaders() });
        },
        async setAvailability(venueId, date, period, booked) {
            if (!useSupabase) {
                const db = readMock(); db.availability = db.availability || [];
                db.availability = db.availability.filter((a) => !(a.venue_id === venueId && a.date === date && a.period === period));
                if (booked) db.availability.push({ venue_id: venueId, date, period, status: "booked" });
                writeMock(db); return;
            }
            if (!booked) {
                await sb("/rest/v1/availability?venue_id=eq." + encodeURIComponent(venueId) + "&date=eq." + encodeURIComponent(date) + "&period=eq." + encodeURIComponent(period), { method: "DELETE", headers: sbHeaders() });
                return;
            }
            await sb("/rest/v1/availability", { method: "POST", headers: sbHeaders({ Prefer: "resolution=merge-duplicates" }), body: JSON.stringify([{ venue_id: venueId, date, period, status: "booked" }]) });
        },

        async listVideos() {
            if (!useSupabase) return (readMock().videos || []);
            return sb("/rest/v1/videos?select=*&order=sort.asc", { headers: sbHeaders() });
        },
        async saveVideo(v) {
            if (!useSupabase) {
                const db = readMock(); db.videos = db.videos || [];
                const i = db.videos.findIndex((x) => x.id === v.id);
                if (i >= 0) db.videos[i] = v; else db.videos.push(v);
                writeMock(db); return v;
            }
            const row = { id: v.id, title: v.title || "", description: v.description || "", kind: v.kind || "link", url: v.url || "", poster: v.poster || "", sort: v.sort || 0, visible: v.visible !== false };
            await sb("/rest/v1/videos", { method: "POST", headers: sbHeaders({ Prefer: "resolution=merge-duplicates" }), body: JSON.stringify([row]) });
            return row;
        },
        async deleteVideo(id) {
            if (!useSupabase) { const db = readMock(); db.videos = (db.videos || []).filter((x) => x.id !== id); writeMock(db); return; }
            await sb("/rest/v1/videos?id=eq." + encodeURIComponent(id), { method: "DELETE", headers: sbHeaders() });
        },
        async uploadVideo(file) {
            const token = localStorage.getItem(TOKEN_KEY);
            const name = Date.now() + "-" + Math.random().toString(36).slice(2, 8) + (file.name && file.name.indexOf(".") > 0 ? file.name.slice(file.name.lastIndexOf(".")) : ".mp4");
            const res = await fetch(CFG.SUPABASE_URL.replace(/\/$/, "") + "/storage/v1/object/videos/" + name, {
                method: "POST",
                headers: { apikey: CFG.SUPABASE_ANON_KEY, Authorization: "Bearer " + (token || CFG.SUPABASE_ANON_KEY), "Content-Type": file.type || "video/mp4", "x-upsert": "false" },
                body: file
            });
            if (!res.ok) throw new Error("فشل رفع الفيديو: " + (await res.text()));
            return CFG.SUPABASE_URL.replace(/\/$/, "") + "/storage/v1/object/public/videos/" + name;
        },

        async createRequest(r) {
            const row = Object.assign({ status: "new" }, r);
            if (!useSupabase) { const db = readMock(); db.requests.unshift(Object.assign({ id: "req-" + Date.now(), created_at: new Date().toISOString() }, row)); writeMock(db); return row; }
            await sb("/rest/v1/requests", { method: "POST", headers: sbHeaders({ Prefer: "return=minimal" }), body: JSON.stringify([row]) });
            return row;
        },
        async listRequests() {
            if (!useSupabase) return readMock().requests;
            return sb("/rest/v1/requests?select=*&order=created_at.desc", { headers: sbHeaders() });
        },
        async setRequestStatus(id, status) {
            if (!useSupabase) { const db = readMock(); const r = db.requests.find((x) => x.id === id); if (r) r.status = status; writeMock(db); return; }
            await sb("/rest/v1/requests?id=eq." + encodeURIComponent(id), { method: "PATCH", headers: sbHeaders(), body: JSON.stringify({ status }) });
        },

        async signIn(email, password) {
            if (!useSupabase) {
                if (!email || !email.includes("@") || (password || "").length < 6) throw new Error("الإيميل أو الباسورد غلط");
                localStorage.setItem(TOKEN_KEY, "mock-token");
                localStorage.setItem("villa-user", email);
                return { email };
            }
            const body = await sb("/auth/v1/token?grant_type=password", { method: "POST", headers: { apikey: CFG.SUPABASE_ANON_KEY, "Content-Type": "application/json" }, body: JSON.stringify({ email, password }) });
            localStorage.setItem(TOKEN_KEY, body.access_token);
            if (body.refresh_token) localStorage.setItem(REFRESH_KEY, body.refresh_token);
            localStorage.setItem("villa-user", email);
            return body.user;
        },
        async signOut() { localStorage.removeItem(TOKEN_KEY); localStorage.removeItem(REFRESH_KEY); localStorage.removeItem("villa-user"); },
        async checkSession() {
            if (!useSupabase) return !!localStorage.getItem(TOKEN_KEY);
            if (!localStorage.getItem(TOKEN_KEY)) return false;
            try { await sb("/rest/v1/venues?select=id&limit=1", { headers: sbHeaders() }); return true; }
            catch (e) { return false; }
        },
        currentUser() { return localStorage.getItem(TOKEN_KEY) ? { email: localStorage.getItem("villa-user") || "" } : null; }
    };

    window.DB = DB;
})();
