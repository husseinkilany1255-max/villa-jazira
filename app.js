(function () {
    const WEEK = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
    const MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
    const PERIODS = [{ v: "morning", l: "صباح" }, { v: "evening", l: "مسائية" }, { v: "full", l: "يوم كامل" }];

    const state = { venues: [], settings: null, placeId: "", dayIso: "", period: "", name: "", phone: "", notes: "", availability: [] };

    // يوم مقفول لو القاعة محجوزة فيه كله، أو محجوزة في الفترة المختارة
    function closedFor(venueId, iso, period) {
        if (!venueId) return false;
        return (state.availability || []).some((a) => a.venue_id === venueId && a.date === iso && (a.period === "full" || a.period === "يوم كامل" || !period || a.period === period));
    }

    function el(tag, attrs, children) {
        const node = document.createElement(tag);
        if (attrs) for (const k in attrs) {
            if (k === "class") node.className = attrs[k];
            else if (k === "html") node.innerHTML = attrs[k];
            else if (k.startsWith("on")) node.addEventListener(k.slice(2), attrs[k]);
            else node.setAttribute(k, attrs[k]);
        }
        (children || []).forEach((c) => node.appendChild(typeof c === "string" ? document.createTextNode(c) : c));
        return node;
    }

    const AR = "٠١٢٣٤٥٦٧٨٩";
    const ar = (x) => String(x).replace(/[0-9]/g, (d) => AR[+d]);

    function days(count) {
        const base = new Date(); base.setHours(0, 0, 0, 0);
        return Array.from({ length: count }, (_, i) => {
            const d = new Date(base); d.setDate(base.getDate() + i);
            const iso = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
            return { iso, w: WEEK[d.getDay()], n: ar(d.getDate()), m: MONTHS[d.getMonth()], label: WEEK[d.getDay()] + " " + ar(d.getDate()) + " " + MONTHS[d.getMonth()] };
        });
    }

    const bookable = (v) => v.visible !== false && v.bookable !== false && v.section !== "rooms";
    const detailOf = (v) => [v.price, v.seats].filter(Boolean).join(" · ");

    function render() {
        const app = document.getElementById("app");
        app.innerHTML = "";
        const s = state.settings || {};
        const shown = state.venues.filter((v) => v.visible !== false && v.showSection !== false);

        // هيرو: أول صورة من أول قاعة ظاهرة
        const heroVenue = shown.find((v) => v.photos && v.photos.length);
        const heroPhoto = heroVenue ? heroVenue.photos[0] : null;
        if (heroPhoto) {
            const hero = el("section", { class: "hero" });
            hero.appendChild(el("img", { class: "hero-img", src: heroPhoto.src, alt: heroPhoto.alt || heroVenue.name }));
            hero.appendChild(el("div", { class: "hero-veil" }));
            const txt = el("div", { class: "hero-text" });
            if (s.fact) txt.appendChild(el("p", { class: "hero-kicker" }, [s.fact]));
            txt.appendChild(el("h1", null, [s.title || ""]));
            txt.appendChild(el("p", { class: "hero-loc" }, ["مركز إسنا، الأقصر"]));
            txt.appendChild(el("div", { class: "hero-rule" }));
            hero.appendChild(txt);
            app.appendChild(hero);
        } else {
            const head = el("div", { class: "intro-card" });
            head.appendChild(el("h1", null, [s.title || ""]));
            if (s.fact) head.appendChild(el("p", { class: "tiny" }, [s.fact]));
            app.appendChild(head);
        }

        if (s.intro) {
            const intro = el("div", { class: "intro-card" });
            intro.appendChild(el("p", null, [s.intro]));
            app.appendChild(intro);
        }

        const chips = el("ul", { class: "chips" });
        state.venues.filter((v) => v.visible !== false).forEach((v) => chips.appendChild(el("li", { class: "pill" }, [v.name])));
        app.appendChild(chips);

        shown.forEach((v) => {
            const card = el("article", { class: "venue" });
            const head = el("div", { class: "venue-head" });
            if (v.kind) head.appendChild(el("p", { class: "kicker" }, [v.kind]));
            head.appendChild(el("h2", null, [v.name]));
            card.appendChild(head);

            if (v.photos && v.photos.length) {
                const strip = el("div", { class: "gallery" });
                v.photos.forEach((p, i) => {
                    const eager = new URLSearchParams(location.search).get("eager") === "1";
                    const img = el("img", { src: p.src, alt: p.alt || v.name, loading: (eager || i === 0) ? "eager" : "lazy", decoding: "async" });
                    img.addEventListener("click", () => openViewer(p.src));
                    strip.appendChild(img);
                });
                card.appendChild(strip);
            } else {
                card.appendChild(el("div", { class: "photo-empty" }, ["الصور هتتضاف قريب"]));
            }

            const stats = [];
            if (v.price) stats.push(el("div", { class: "stat price" }, [el("span", null, ["السعر"]), el("b", null, [v.price])]));
            if (v.seats) stats.push(el("div", { class: "stat" }, [el("span", null, ["السعة"]), el("b", null, [v.seats])]));
            if (stats.length) {
                const row = el("div", { class: "stats" });
                row.style.gridTemplateColumns = "repeat(" + stats.length + ", 1fr)";
                stats.forEach((x) => row.appendChild(x));
                card.appendChild(row);
            }

            if (v.includes && v.includes.length) {
                card.appendChild(el("p", { class: "inc-title" }, ["شامل الاتى"]));
                card.appendChild(el("ul", { class: "inc" }, v.includes.map((i) => el("li", null, [i]))));
            }
            if (v.note) card.appendChild(el("p", { class: "note" }, [v.note]));
            app.appendChild(card);
        });

        const booking = el("section", { class: "booking" });
        const stepHead = (n, title) => {
            const wrap = el("div", { class: "step" });
            const lab = el("div", { class: "step-label" }, ["الخطوة", el("i", null, [n])]);
            wrap.appendChild(lab);
            wrap.appendChild(el("h2", null, [title]));
            return wrap;
        };

        const s1 = stepHead("١", "المكان");
        const places = el("div", { class: "places" });
        state.venues.filter(bookable).forEach((v) => {
            const b = el("button", { class: "place", type: "button", "aria-pressed": String(state.placeId === v.id) }, [
                el("span", null, [el("b", null, [v.name]), el("small", null, [detailOf(v) || ""])]),
                el("span", { class: "place-mark" }, [state.placeId === v.id ? "✓" : ""])
            ]);
            b.addEventListener("click", () => { state.placeId = v.id; render(); });
            places.appendChild(b);
        });
        s1.appendChild(places);
        booking.appendChild(s1);

        const s2 = stepHead("٢", "اليوم");
        const dayWrap = el("div", { class: "days" });
        const ds = days(21);
        ds.forEach((d) => {
            const off = closedFor(state.placeId, d.iso, state.period);
            const b = el("button", { class: "day" + (off ? " off" : ""), type: "button", "aria-pressed": String(state.dayIso === d.iso), "aria-disabled": off ? "true" : "false", title: off ? "اليوم ده محجوز" : "" }, [
                el("span", { class: "w" }, [d.w]), el("span", { class: "n" }, [String(d.n)]), el("span", { class: "m" }, [off ? "محجوز" : d.m])
            ]);
            if (!off) b.addEventListener("click", () => { state.dayIso = d.iso; render(); });
            dayWrap.appendChild(b);
        });
        s2.appendChild(dayWrap);
        booking.appendChild(s2);

        const s3 = stepHead("٣", "الفترة");
        const seg = el("div", { class: "segmented" });
        PERIODS.forEach((p) => {
            const b = el("button", { type: "button", "aria-pressed": String(state.period === p.v) }, [p.l]);
            b.addEventListener("click", () => { state.period = p.v; render(); });
            seg.appendChild(b);
        });
        s3.appendChild(seg);
        booking.appendChild(s3);

        const s4 = stepHead("٤", "بياناتك");
        [["الاسم", "name", "text"], ["الموبايل", "phone", "tel"], ["ملاحظات (اختياري)", "notes", "area"]].forEach(([label, key, type]) => {
            const wrap = el("label", { class: "field" });
            wrap.appendChild(el("span", null, [label]));
            const input = type === "area" ? el("textarea", {}) : el("input", { type, value: state[key] || "" });
            if (type === "area") input.value = state[key] || "";
            input.addEventListener("input", (e) => { state[key] = e.target.value; });
            wrap.appendChild(input);
            s4.appendChild(wrap);
        });
        s4.appendChild(el("p", { class: "fineprint" }, ["اكتب عدد الضيوف ونوع المناسبة وأي تفاصيل تحب تقولها."]));
        booking.appendChild(s4);

        const s5 = stepHead("٥", "راجع وابعت");
        const place = state.venues.find((v) => v.id === state.placeId);
        const day = ds.find((d) => d.iso === state.dayIso);
        const periodLabel = (PERIODS.find((p) => p.v === state.period) || {}).l || "";
        const sum = el("div", { class: "summary" });
        [["المكان", place ? place.name : "لسه ما اتحددش"], ["اليوم", day ? day.label : "لسه ما اتحددش"], ["الفترة", periodLabel || "لسه ما اتحددتش"], ["الاسم", state.name.trim() || "لسه ما اتكتبش"], ["الموبايل", state.phone.replace(/[^0-9]/g, "") || "لسه ما اتكتبش"], ["ملاحظات", state.notes.trim() || "مفيش"]]
            .forEach(([k, v]) => sum.appendChild(el("div", { class: "summary-row" }, [el("span", { class: "k" }, [k]), el("span", { class: "v" }, [v])])));
        s5.appendChild(sum);

        const problems = [];
        if (!place) problems.push("اختار المكان");
        if (!day) problems.push("اختار اليوم");
        if (day && closedFor(state.placeId, day.iso, state.period)) problems.push("اليوم ده محجوز — اختار يوم تاني");
        if (!periodLabel) problems.push("اختار الفترة");
        if (state.name.trim().length < 3) problems.push("اكتب اسمك");
        if (state.phone.replace(/[^0-9]/g, "").length < 10) problems.push("اكتب رقم موبايل صح");

        if (problems.length) {
            s5.appendChild(el("p", { class: "missing" }, ["ناقص: " + problems.join("، ") + "."]));
        } else {
            const btn = el("button", { class: "primary", type: "button" }, ["ابعت طلب الحجز"]);
            const status = el("p", { class: "status" });
            btn.addEventListener("click", async () => {
                btn.disabled = true; btn.textContent = "بيبعت…";
                try {
                    await window.DB.createRequest({
                        venue_id: place.id, venue_name: place.name, price: detailOf(place),
                        date: state.dayIso, date_label: day.label, period: periodLabel,
                        name: state.name.trim(), phone: state.phone.replace(/[^0-9]/g, ""), notes: state.notes.trim()
                    });
                    status.textContent = "وصل طلب الحجز. هنراجعه ونأكدلك. لو محتاج تغيّر حاجة ابعت طلب تاني.";
                    btn.textContent = "تم الإرسال";
                } catch (e) {
                    status.textContent = "مش قادر أبعت الطلب دلوقتي. جرب تاني أو كلمنا على واتساب.";
                    btn.disabled = false; btn.textContent = "ابعت طلب الحجز";
                }
            });
            s5.appendChild(btn);
            s5.appendChild(status);
        }
        s5.appendChild(el("p", { class: "fineprint" }, ["الحجز مش نهائي غير لما يتأكد. مفيش دفع أونلاين."]));
        booking.appendChild(s5);
        app.appendChild(booking);

        if (s.closing) app.appendChild(el("p", { class: "closing" }, [s.closing]));
    }

    function openViewer(src) {
        const v = document.getElementById("viewer");
        v.querySelector("img").src = src;
        v.classList.add("open");
    }
    document.getElementById("viewer").addEventListener("click", function () { this.classList.remove("open"); });

    async function boot() {
        try {
            state.settings = await window.DB.getSettings();
            state.venues = await window.DB.listVenues();
            try { state.availability = await window.DB.listAvailability(); } catch (e2) { state.availability = []; }
        } catch (e) {
            document.getElementById("app").innerHTML = '<p class="loading">مش قادر أحمّل بيانات المكان. جرب تحدّث الصفحة.</p>';
            return;
        }
        render();
        const q = new URLSearchParams(location.search);
        if (q.get("scroll")) setTimeout(() => window.scrollTo(0, Number(q.get("scroll")) || 0), 60);
        if (location.search.indexOf("selftest=1") >= 0) selftest();
    }

    /* فحص ذاتي: بيشتغل بـ ?selftest=1 وبيطبع النتيجة في الصفحة (للتجربة المحلية بس) */
    async function selftest() {
        const out = [];
        const ok = (name, cond, extra) => out.push((cond ? "PASS " : "FAIL ") + name + (extra ? " :: " + extra : ""));
        const text = () => document.getElementById("app").innerText;
        ok("title", text().includes(state.settings.title));
        ok("halls-4", ["قصر الجزيرة Vip", "قاعة ماليكا", "قاعة اوبن اير الجزيرة", "قاعة اوبن اير فيلا الجزيرة"].every((n) => text().includes(n)));
        ok("prices", ["١٥٠٠٠ ج", "٨٥٠٠ ج", "٧٠٠٠ ج"].every((p) => text().includes(p)));
        ok("includes", text().includes("التورتة ٣ ادوار + الكوكتيل"));
        ok("rooms", text().includes("الغرف") && text().includes("يتحدد"));
        ok("placeholder", document.querySelectorAll(".photo-empty").length === 1);
        ok("pills", document.querySelectorAll(".pill").length === 6);
        // تعديل السعر من طبقة البيانات ثم إعادة الرسم
        const v = state.venues.find((x) => x.id === "malika");
        v.price = "٩٠٠٠ ج";
        await window.DB.saveVenue(v);
        state.venues = await window.DB.listVenues();
        render();
        ok("edit-price-reflected", text().includes("٩٠٠٠ ج"));
        // طلب حجز
        state.placeId = "malika"; state.dayIso = days(1)[0].iso; state.period = "evening";
        state.name = "تجربة"; state.phone = "01000000000";
        render();
        const btn = document.querySelector("button.primary");
        ok("send-button", !!btn);
        if (btn) {
            btn.click();
            await new Promise((r) => setTimeout(r, 300));
            const reqs = await window.DB.listRequests();
            ok("request-saved", reqs.length === 1 && reqs[0].venue_id === "malika", JSON.stringify(reqs[0] || {}));
            ok("thanks", document.getElementById("app").innerText.includes("وصل طلب الحجز"));
        }
        localStorage.clear();
        const div = document.createElement("div");
        div.id = "selftest";
        div.textContent = out.join("\n");
        document.body.appendChild(div);
    }

    boot();
})();
