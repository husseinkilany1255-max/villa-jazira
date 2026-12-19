(function () {
    const state = { tab: "halls", venues: [], settings: null, editing: null, requests: [], loading: false };
    const app = () => document.getElementById("app");

    function el(tag, attrs, children) {
        const node = document.createElement(tag);
        if (attrs) for (const k in attrs) {
            if (k === "class") node.className = attrs[k];
            else if (k === "html") node.innerHTML = attrs[k];
            else if (k.startsWith("on")) node.addEventListener(k.slice(2), attrs[k]);
            else if (k === "checked") node.checked = !!attrs[k];
            else node.setAttribute(k, attrs[k]);
        }
        (children || []).forEach((c) => node.appendChild(typeof c === "string" ? document.createTextNode(c) : c));
        return node;
    }
    function toast(msg) {
        const t = document.getElementById("toast");
        t.textContent = msg; t.classList.add("show");
        clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove("show"), 2200);
    }
    function field(label, value, oninput, opts) {
        const wrap = el("label", { class: "field" });
        wrap.appendChild(el("span", null, [label]));
        const tag = (opts && opts.textarea) ? "textarea" : "input";
        const input = el(tag, { type: "text", value: value == null ? "" : value });
        if (tag === "textarea") input.value = value || "";
        input.addEventListener("input", (e) => oninput(e.target.value));
        wrap.appendChild(input);
        return wrap;
    }

    function renderLogin() {
        app().innerHTML = "";
        app().appendChild(el("h1", null, ["لوحة الأدمن"]));
        app().appendChild(el("p", { class: "fact" }, ["دخول صاحب المكان بس."]));
        const email = { v: "" }, pass = { v: "" };
        app().appendChild(field("الإيميل", "", (v) => (email.v = v)));
        const pw = field("الباسورد", "", (v) => (pass.v = v));
        pw.querySelector("input").setAttribute("type", "password");
        app().appendChild(pw);
        const btn = el("button", { class: "primary", type: "button" }, ["دخول"]);
        const st = el("p", { class: "status" });
        btn.addEventListener("click", async () => {
            btn.disabled = true; st.textContent = "بيدخل…";
            try { await window.DB.signIn(email.v.trim(), pass.v); await boot(); }
            catch (e) { st.textContent = "مش قادر أدخل: " + e.message; btn.disabled = false; }
        });
        app().appendChild(btn);
        app().appendChild(st);
        if (window.DB.isMock) app().appendChild(el("p", { class: "caption" }, ["وضع تجربة محلي: أي إيميل وأي باسورد ٦ حروف وأكتر."]));
    }

    async function boot() {
        if (!window.DB.currentUser()) { renderLogin(); return; }
        if (window.DB.checkSession && !(await window.DB.checkSession())) { await window.DB.signOut(); renderLogin(); return; }
        try {
            state.settings = await window.DB.getSettings();
            state.venues = await window.DB.listVenues();
        } catch (e) {
            app().innerHTML = '<p class="loading">مش قادر أحمّل البيانات: ' + e.message + '</p>';
            return;
        }
        renderApp();
    }

    function renderApp() {
        app().innerHTML = "";
        const bar = el("div", { class: "bar" });
        bar.appendChild(el("div", null, [el("h1", null, ["لوحة الأدمن"]), el("p", { class: "fact" }, [window.DB.currentUser().email || ""])]));
        const out = el("button", { class: "ghost", type: "button" }, ["خروج"]);
        out.addEventListener("click", async () => { await window.DB.signOut(); renderLogin(); });
        bar.appendChild(out);
        app().appendChild(bar);

        const tabs = el("div", { class: "tabs" });
        [["halls", "القاعات"], ["rooms", "الغرف"], ["days", "الأيام المحجوزة"], ["videos", "فيديوهات"], ["requests", "طلبات الحجز"], ["settings", "الصفحة"]].forEach(([k, l]) => {
            const b = el("button", { class: "tab", type: "button", "aria-pressed": String(state.tab === k) }, [l]);
            b.addEventListener("click", () => { state.tab = k; state.editing = null; renderApp(); });
            tabs.appendChild(b);
        });
        app().appendChild(tabs);

        if (state.tab === "days") return renderDays();
        if (state.tab === "videos") return renderVideos();
        if (state.tab === "requests") return renderRequests();
        if (state.tab === "settings") return renderSettings();
        if (state.editing) return renderEditor(state.editing);
        renderList(state.tab);
    }

    function renderList(section) {
        const list = state.venues.filter((v) => v.section === section).sort((a, b) => (a.sort || 0) - (b.sort || 0));
        const add = el("button", { class: "primary", type: "button" }, [section === "rooms" ? "أضف قسم غرف" : "أضف قاعة"]);
        add.addEventListener("click", () => {
            const nv = { id: "v" + Date.now(), section, sort: list.length + 1, visible: true, name: "", kind: "", price: "", seats: "", includes: [], note: "", photos: [] };
            state.venues.push(nv); state.editing = nv; renderApp();
        });
        app().appendChild(add);
        app().appendChild(el("div", { style: "height:14px" }));
        list.forEach((v) => {
            const item = el("div", { class: "venue-item" }, [
                el("div", null, [el("b", null, [v.name || "(بدون اسم)"]), el("small", null, [v.price || "بدون سعر"])]),
                el("div", { class: "row" }, [el("span", { class: "badge" }, [v.visible === false ? "مخفي" : "ظاهر"])])
            ]);
            const edit = el("button", { class: "ghost", type: "button" }, ["تعديل"]);
            edit.addEventListener("click", () => { state.editing = v; renderApp(); });
            item.appendChild(edit);
            app().appendChild(item);
        });
    }

    function renderEditor(v) {
        const back = el("button", { class: "ghost", type: "button" }, ["رجوع"]);
        back.addEventListener("click", () => { state.editing = null; renderApp(); });
        app().appendChild(back);
        app().appendChild(el("h2", { style: "margin-top:14px" }, [v.name || "قاعة جديدة"]));

        app().appendChild(field("الاسم", v.name, (x) => (v.name = x)));
        app().appendChild(field("النوع (يظهر فوق الاسم)", v.kind, (x) => (v.kind = x)));
        const g = el("div", { class: "grid2" });
        g.appendChild(field("السعر", v.price, (x) => (v.price = x)));
        g.appendChild(field("السعة", v.seats, (x) => (v.seats = x)));
        app().appendChild(g);
        app().appendChild(field("بنود «شامل» (كل بند في سطر)", (v.includes || []).join("\n"), (x) => (v.includes = x.split("\n").map((s) => s.trim()).filter(Boolean)), { textarea: true }));
        app().appendChild(field("الوصف", v.note, (x) => (v.note = x), { textarea: true }));

        app().appendChild(el("h3", { style: "margin-top:16px" }, ["الصور"]));
        const photos = el("div", { class: "photos" });
        (v.photos || []).forEach((p, i) => {
            const box = el("div", { class: "ph" });
            box.appendChild(el("img", { src: p.src, alt: p.alt || "" }));
            const ops = el("div", { class: "ops" });
            const up = el("button", { type: "button" }, ["◀"]);
            up.addEventListener("click", () => { if (i > 0) { const a = v.photos; [a[i - 1], a[i]] = [a[i], a[i - 1]]; renderApp(); } });
            const del = el("button", { type: "button" }, ["حذف"]);
            del.addEventListener("click", () => { v.photos.splice(i, 1); renderApp(); });
            const next = el("button", { type: "button" }, ["▶"]);
            next.addEventListener("click", () => { if (i < v.photos.length - 1) { const a = v.photos; [a[i + 1], a[i]] = [a[i], a[i + 1]]; renderApp(); } });
            ops.appendChild(up); ops.appendChild(del); ops.appendChild(next);
            box.appendChild(ops);
            photos.appendChild(box);
        });
        app().appendChild(photos);

        const fileInput = el("input", { type: "file", accept: "image/*", style: "display:none" });
        const addPhoto = el("button", { class: "ghost", type: "button" }, ["+ أضف صورة"]);
        addPhoto.addEventListener("click", () => fileInput.click());
        fileInput.addEventListener("change", async () => {
            const f = fileInput.files[0];
            if (!f) return;
            toast("برفع الصورة…");
            try {
                const blob = await compress(f);
                const p = await window.DB.uploadPhoto(blob);
                v.photos = v.photos || [];
                v.photos.push({ src: p.src, alt: v.name || "" });
                await window.DB.saveVenue(v);
                toast("الصورة اتضافت");
                renderApp();
            } catch (e) { toast("مش قادر أرفع الصورة: " + e.message); }
            fileInput.value = "";
        });
        app().appendChild(addPhoto);
        app().appendChild(fileInput);

        const vis = el("label", { class: "field row" });
        const cb = el("input", { type: "checkbox", checked: v.visible !== false, style: "width:auto" });
        cb.addEventListener("change", () => (v.visible = cb.checked));
        vis.appendChild(cb); vis.appendChild(el("span", { style: "margin:0 8px 0 0" }, ["ظاهر على الموقع"]));
        app().appendChild(vis);

        const save = el("button", { class: "primary", type: "button" }, ["حفظ"]);
        const st = el("p", { class: "status" });
        save.addEventListener("click", async () => {
            save.disabled = true; st.textContent = "بيحفظ…";
            try {
                await window.DB.saveVenue(v);
                state.venues = await window.DB.listVenues();
                toast("اتحفظ");
                state.editing = null;
                renderApp();
            } catch (e) { st.textContent = "مش قادر أحفظ: " + e.message; save.disabled = false; }
        });
        app().appendChild(el("div", { style: "height:12px" }));
        app().appendChild(save);
        app().appendChild(st);

        const del = el("button", { class: "ghost", type: "button", style: "margin-top:12px;color:#8a2b2b" }, ["امسح القسم ده"]);
        del.addEventListener("click", async () => {
            if (!confirm("متأكد تمسح «" + (v.name || "بدون اسم") + "»؟")) return;
            await window.DB.deleteVenue(v.id);
            state.venues = await window.DB.listVenues();
            state.editing = null; renderApp();
        });
        app().appendChild(del);
    }


    async function renderDays() {
        const wrap = el("div", null, [el("p", { class: "fact" }, ["علّم اليوم المحجوز لكل قاعة بضغطة. الزبون مش هيقدر يختار اليوم ده."])]);
        app().appendChild(wrap);
        if (!state.availability) {
            try { state.availability = await window.DB.listAvailability(); }
            catch (e) { state.availability = []; wrap.appendChild(el("p", { class: "status" }, ["مش قادر أحمّل الأيام: " + e.message])); }
        }
        const AR = "٠١٢٣٤٥٦٧٨٩";
        const ar = (x) => String(x).replace(/[0-9]/g, (d) => AR[+d]);
        const WEEK = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
        const MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
        const base = new Date(); base.setHours(0, 0, 0, 0);
        const ds = Array.from({ length: 30 }, (_, i) => {
            const d = new Date(base); d.setDate(base.getDate() + i);
            const iso = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
            return { iso, label: WEEK[d.getDay()] + " " + ar(d.getDate()) + " " + MONTHS[d.getMonth()] };
        });
        const isBooked = (venueId, iso) => (state.availability || []).some((a) => a.venue_id === venueId && a.date === iso);
        state.venues.filter((v) => v.section !== "rooms").forEach((v) => {
            const card = el("div", { class: "req" }, [el("div", { class: "who" }, [v.name])]);
            const grid = el("div", { style: "display:grid;grid-template-columns:repeat(auto-fill,minmax(92px,1fr));gap:6px;margin-top:10px" });
            ds.forEach((d) => {
                const booked = isBooked(v.id, d.iso);
                const b = el("button", { class: "tab", type: "button", "aria-pressed": String(booked), style: "font-size:12px;padding:8px 6px" }, [d.label + (booked ? " ✕" : "")]);
                b.addEventListener("click", async () => {
                    b.disabled = true;
                    try {
                        await window.DB.setAvailability(v.id, d.iso, "full", !booked);
                        state.availability = await window.DB.listAvailability();
                        toast(booked ? "اليوم بقى متاح" : "اليوم اتقفل");
                        renderApp();
                    } catch (e) { toast("مش قادر أحفظ: " + e.message); b.disabled = false; }
                });
                grid.appendChild(b);
            });
            card.appendChild(grid);
            app().appendChild(card);
        });
    }


    async function renderVideos() {
        if (!state.videos) { try { state.videos = await window.DB.listVideos(); } catch (e) { state.videos = []; } }
        const intro = el("p", { class: "fact" }, ["ارفع فيديو من موبايلك (لغاية ٤٠ ميجا)، أو حط لينك يوتيوب للفيديوهات الطويلة. الزبون يشوفه في الموقع."]);
        app().appendChild(intro);

        const form = el("div", { class: "req" });
        const titleI = el("input", { type: "text", placeholder: "عنوان الفيديو (مثال: فرح في قصر الجزيرة)" });
        const descI = el("input", { type: "text", placeholder: "وصف قصير (اختياري)" });
        const linkI = el("input", { type: "text", placeholder: "لينك يوتيوب (سيبه فاضي لو هترفع ملف)" });
        const fileI = el("input", { type: "file", accept: "video/*" });
        const msg = el("p", { class: "status" });
        form.appendChild(titleI); form.appendChild(descI); form.appendChild(linkI); form.appendChild(fileI); form.appendChild(msg);

        const addBtn = el("button", { class: "primary", type: "button" }, ["أضف الفيديو"]);
        addBtn.addEventListener("click", async () => {
            const title = titleI.value.trim();
            const link = linkI.value.trim();
            const file = fileI.files && fileI.files[0];
            if (!title) { msg.textContent = "اكتب عنوان للفيديو."; return; }
            if (!link && !file) { msg.textContent = "حط لينك أو اختار ملف فيديو."; return; }
            if (file && file.size > 40 * 1024 * 1024) { msg.textContent = "الملف أكبر من ٤٠ ميجا. ارفعه على يوتيوب وحط اللينك."; return; }
            addBtn.disabled = true; msg.textContent = file ? "بيرفع…" : "بيحفظ…";
            try {
                let url = link, kind = "link", poster = "";
                if (file) { url = await window.DB.uploadVideo(file); kind = "upload"; }
                await window.DB.saveVideo({ id: "vid" + Date.now(), title, description: descI.value.trim(), kind, url, poster, sort: (state.videos.length + 1), visible: true });
                state.videos = await window.DB.listVideos();
                toast("الفيديو اتضاف");
                renderApp();
            } catch (e) { msg.textContent = "مش قادر: " + e.message; addBtn.disabled = false; }
        });
        form.appendChild(addBtn);
        app().appendChild(form);

        (state.videos || []).forEach((v) => {
            const card = el("div", { class: "venue-item" }, [
                el("div", null, [el("b", null, [v.title || "(بدون عنوان)"]), el("small", null, [v.kind === "upload" ? "ملف مرفوع" : "لينك"])]),
                el("span", { class: "badge" }, [v.visible === false ? "مخفي" : "ظاهر"])
            ]);
            const row = el("div", { class: "row" });
            const hide = el("button", { class: "ghost", type: "button" }, [v.visible === false ? "إظهار" : "إخفاء"]);
            hide.addEventListener("click", async () => { v.visible = v.visible === false; await window.DB.saveVideo(v); state.videos = await window.DB.listVideos(); renderApp(); });
            const up = el("button", { class: "ghost", type: "button" }, ["↑"]);
            up.addEventListener("click", async () => { v.sort = (v.sort || 0) - 1.5; await window.DB.saveVideo(v); state.videos = await window.DB.listVideos(); renderApp(); });
            const del = el("button", { class: "ghost", type: "button" }, ["حذف"]);
            del.addEventListener("click", async () => { if (!confirm("تحذف الفيديو؟")) return; await window.DB.deleteVideo(v.id); state.videos = await window.DB.listVideos(); renderApp(); });
            row.appendChild(hide); row.appendChild(up); row.appendChild(del);
            card.appendChild(row);
            app().appendChild(card);
        });
    }

    async function renderRequests() {
        state.requests = await window.DB.listRequests();
        if (!state.requests.length) { app().appendChild(el("p", { class: "caption" }, ["مفيش طلبات لسه."])); return; }
        state.requests.forEach((r) => {
            const box = el("div", { class: "req" });
            const head = el("div", { class: "row", style: "justify-content:space-between" });
            head.appendChild(el("span", { class: "who" }, [r.name || ""]));
            head.appendChild(el("span", { class: "badge " + (r.status || "new") }, [r.status === "confirmed" ? "اتأكد" : r.status === "rejected" ? "مرفوض" : "جديد"]));
            box.appendChild(head);
            box.appendChild(el("p", { style: "margin:6px 0" }, [[(r.venue_name || ""), (r.date_label || ""), (r.period || "")].filter(Boolean).join(" · ")]));
            box.appendChild(el("p", { class: "caption", style: "margin:0 0 8px" }, [(r.price || "") + " · " + (r.phone || "") + (r.notes ? " · " + r.notes : "")]));
            const row = el("div", { class: "row" });
            [["confirmed", "اتأكد"], ["rejected", "مرفوض"], ["new", "جديد"]].forEach(([k, l]) => {
                const b = el("button", { class: "ghost", type: "button" }, [l]);
                b.addEventListener("click", async () => { await window.DB.setRequestStatus(r.id, k); renderApp(); });
                row.appendChild(b);
            });
            const call = el("a", { class: "ghost", href: "tel:" + (r.phone || ""), style: "text-decoration:none;display:inline-block" }, ["اتصل"]);
            row.appendChild(call);
            box.appendChild(row);
            app().appendChild(box);
        });
    }

    function renderSettings() {
        const s = state.settings;
        app().appendChild(field("اسم المكان", s.title, (x) => (s.title = x)));
        app().appendChild(field("السطر تحت الاسم", s.fact, (x) => (s.fact = x)));
        app().appendChild(field("المقدمة", s.intro, (x) => (s.intro = x), { textarea: true }));
        app().appendChild(field("آخر سطر في الصفحة", s.closing, (x) => (s.closing = x)));
        const save = el("button", { class: "primary", type: "button" }, ["حفظ"]);
        const st = el("p", { class: "status" });
        save.addEventListener("click", async () => {
            save.disabled = true; st.textContent = "بيحفظ…";
            try { await window.DB.saveSettings(s); toast("اتحفظ"); save.disabled = false; st.textContent = ""; }
            catch (e) { st.textContent = "مش قادر أحفظ: " + e.message; save.disabled = false; }
        });
        app().appendChild(save);
        app().appendChild(st);
    }

    function compress(file) {
        return new Promise((resolve, reject) => {
            const img = new Image();
            const url = URL.createObjectURL(file);
            img.onload = () => {
                const max = 1200;
                let w = img.naturalWidth, h = img.naturalHeight;
                if (w > max) { h = Math.round(h * max / w); w = max; }
                const c = document.createElement("canvas");
                c.width = w; c.height = h;
                c.getContext("2d").drawImage(img, 0, 0, w, h);
                URL.revokeObjectURL(url);
                c.toBlob((b) => (b ? resolve(b) : reject(new Error("مش قادر أضغط الصورة"))), "image/jpeg", 0.78);
            };
            img.onerror = () => reject(new Error("الملف مش صورة"));
            img.src = url;
        });
    }

    async function selftest() {
        const out = [];
        const ok = (n, c, x) => out.push((c ? "PASS " : "FAIL ") + n + (x ? " :: " + x : ""));
        try {
            await window.DB.signIn("hussein@test.local", "123456");
            ok("login", !!window.DB.currentUser());
            await boot();
            ok("list-rendered", document.getElementById("app").innerText.includes("قصر الجزيرة Vip"));
            // افتح محرر قاعة وعدّل سعرها من نفس واجهة الأدمن
            const v = state.venues.find((x) => x.id === "qasr");
            state.editing = v; renderApp();
            const inputs = document.querySelectorAll("#app input[type=text]");
            ok("editor-fields", inputs.length >= 4, "inputs=" + inputs.length);
            v.price = "١٦٠٠٠ ج";
            await window.DB.saveVenue(v);
            const after = (await window.DB.listVenues()).find((x) => x.id === "qasr");
            ok("price-saved", after.price === "١٦٠٠٠ ج", after.price);
            // طلب حجز يظهر في اللوحة ويتعلّم
            await window.DB.createRequest({ venue_id: "qasr", venue_name: "قصر الجزيرة Vip", date_label: "السبت ١٩ ديسمبر", period: "مسائية", name: "تجربة", phone: "01000000000", notes: "" });
            const reqs = await window.DB.listRequests();
            ok("request-listed", reqs.length > 0, "n=" + reqs.length);
            if (reqs.length) {
                await window.DB.setRequestStatus(reqs[0].id, "confirmed");
                const r2 = (await window.DB.listRequests())[0];
                ok("request-status", r2.status === "confirmed", r2.status);
            } else ok("request-status", false, "no requests");
            localStorage.clear();
        } catch (e) { ok("exception", false, e.message); }
        const d = document.createElement("div");
        d.id = "selftest"; d.textContent = out.join("\n");
        document.body.appendChild(d);
    }
    async function demoBoot() {
        const q = new URLSearchParams(location.search);
        if (q.get("reset")) localStorage.removeItem("villa-mock-db");
        if (window.DB.isMock && q.get("demo") && !window.DB.currentUser()) await window.DB.signIn("demo@local", "123456");
        await boot();
        const edit = q.get("edit");
        if (edit) { const v = state.venues.find((x) => x.id === edit); if (v) { state.editing = v; renderApp(); } }
    }
    if (location.search.indexOf("selftest=1") >= 0) { selftest(); } else { demoBoot(); }
})();
