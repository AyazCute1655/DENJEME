(() => {
  "strict";

  const CONFIG = window.EKMek_CONFIG || {};
  const hasSupabase = Boolean(CONFIG.supabaseUrl && CONFIG.supabaseAnonKey);
  const supabase = hasSupabase ? window.supabase.createClient(CONFIG.supabaseUrl, CONFIG.supabaseAnonKey) : null;
  const $ = (selector, scope = document) => scope.querySelector(selector);
  const $$ = (selector, scope = document) => [...scope.querySelectorAll(selector)];
  const storageKey = "ekmek-smp-data-v1";
  const now = () => new Date().toISOString();

  const seed = {
    applications: [
      {
        id: "seed-1",
        minecraft_name: "BreadKnight",
        age: 19,
        rank: "Moderatör",
        experience: "Bir Discord topluluğunda moderatör olarak 8 ay görev aldım.",
        reason: "EkmekSMP'de oyuncuların deneyimini daha güvenli ve keyifli hale getirmek istiyorum.",
        activity: "4–6 saat",
        status: "Beklemede",
        created_at: new Date(Date.now() - 1000 * 60 * 38).toISOString()
      }
    ],
    support: [],
    reports: [],
    announcements: [
      { id:"ann-1", title:"Sezon 3 başladı!", body:"Yeni dünya, yeni dostluklar ve yepyeni bir başlangıç kapıda.", category:"Güncelleme", created_at:now() },
      { id:"ann-2", title:"Hafta sonu etkinliği", body:"Cumartesi günü topluluk etkinliğiyle ödülleri kazanmayı unutma.", category:"Etkinlik", created_at:new Date(Date.now()-86400000).toISOString() },
      { id:"ann-3", title:"Bakım duyurusu", body:"Sunucu her Çarşamba saat 02.00'de kısa bakım geçirir.", category:"Duyuru", created_at:new Date(Date.now()-172800000).toISOString() }
    ],
    staff: [
      { id:"staff-1", minecraft_name:"AyazCute", rank:"Kurucu", description:"Sunucunun vizyonunu ve topluluğu yönetir.", color:"#e48a35" },
      { id:"staff-2", minecraft_name:"", rank:"Yapımcı", description:"Dünyaları, etkinlik alanlarını ve mekanları tasarlar.", color:"#83ad63" },
      { id:"staff-3", minecraft_name:"", rank:"Moderatör", description:"Oyuncu güvenliği ve topluluk kurallarını denetler.", color:"#6e9db1" },
      { id:"staff-4", minecraft_name:"", rank:"Destek", description:"Soruları yanıtlar ve destek taleplerini takip eder.", color:"#bd7872" }
    ]
  };

  function readLocal() {
    try {
      const parsed = JSON.parse(localStorage.getItem(storageKey));
      if (parsed) return parsed;
    } catch (_) {}
    localStorage.setItem(storageKey, JSON.stringify(seed));
    return JSON.parse(JSON.stringify(seed));
  }
  function writeLocal(data) { localStorage.setItem(storageKey, JSON.stringify(data)); }
  let localData = readLocal();

  function pruneLocal() {
    const cutoff = Date.now() - 24 * 60 * 60 * 1000;
    localData.applications = (localData.applications || []).filter(item => new Date(item.created_at).getTime() > cutoff);
    writeLocal(localData);
  }
  pruneLocal();

  const toast = (message, type = "") => {
    const item = document.createElement("div");
    item.className = `toast ${type}`;
    item.textContent = message;
    $("#toastStack").append(item);
    setTimeout(() => item.remove(), 3800);
  };

  const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, char => ({
    "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#039;"
  })[char]);
  const formatDate = value => new Intl.DateTimeFormat("tr-TR", { dateStyle:"medium", timeStyle:"short" }).format(new Date(value));
  const initials = name => String(name || "MC").slice(0, 2);

  async function list(table, order = "created_at") {
    if (supabase) {
      const { data, error } = await supabase.from(table).select("*").order(order, { ascending:true });
      if (error) throw error;
      return data || [];
    }
    if (!localData[table]) localData[table] = [];
    return [...localData[table]].sort((a,b) => new Date(a[order] || 0) - new Date(b[order] || 0));
  }
  async function insert(table, item) {
    if (supabase) {
      const { data, error } = await supabase.from(table).insert(item).select().single();
      if (error) throw error;
      return data;
    }
    item.id = item.id || `local-${Date.now()}-${Math.random().toString(16).slice(2)}`;
    item.created_at = item.created_at || now();
    localData[table].push(item);
    writeLocal(localData);
    return item;
  }
  async function remove(table, id) {
    if (supabase) {
      const { error } = await supabase.from(table).delete().eq("id", id);
      if (error) throw error;
      return;
    }
    localData[table] = (localData[table] || []).filter(item => item.id !== id);
    writeLocal(localData);
  }
  async function update(table, id, patch) {
    if (supabase) {
      const { data, error } = await supabase.from(table).update(patch).eq("id", id).select().single();
      if (error) throw error;
      return data;
    }
    const index = (localData[table] || []).findIndex(item => item.id === id);
    if (index >= 0) Object.assign(localData[table][index], patch);
    writeLocal(localData);
  }

  function renderApplications(items) {
    const listElement = $("#applicationList");
    if (!items.length) {
      listElement.innerHTML = `<div class="empty-state"><div><strong>Henüz başvuru yok</strong><br><small>İlk başvuruyu sen gönderebilirsin.</small></div></div>`;
      return;
    }
    listElement.innerHTML = items.map(item => `
      <article class="application-message">
        <img src="https://mc-heads.net/avatar/${encodeURIComponent(item.minecraft_name)}/48" alt="${escapeHtml(item.minecraft_name)}" onerror="this.style.display='none'" />
        <div class="message-main">
          <div class="message-meta"><strong>${escapeHtml(item.minecraft_name)}</strong><span>${formatDate(item.created_at)}</span><span class="status-pill ${escapeHtml(item.status).toLowerCase()}">${escapeHtml(item.status || "Beklemede")}</span></div>
          <div class="message-content">
            <div class="message-fields">
              <span><b>Yaş</b><em>${escapeHtml(item.age)}</em></span>
              <span><b>Rütbe</b><em>${escapeHtml(item.rank)}</em></span>
              <span><b>Aktiflik</b><em>${escapeHtml(item.activity)}</em></span>
              <span><b>Kalan süre</b><em>${remainingTime(item.created_at)}</em></span>
            </div>
            <p class="message-text"><b>Deneyim:</b> ${escapeHtml(item.experience)}</p>
            <p class="message-text"><b>Neden:</b> ${escapeHtml(item.reason)}</p>
          </div>
        </div>
      </article>
    `).join("");
  }
  function remainingTime(createdAt) {
    const left = new Date(createdAt).getTime() + 86400000 - Date.now();
    if (left <= 0) return "Sona eriyor";
    const hours = Math.floor(left / 3600000);
    return `${hours} saat`;
  }
  async function refreshApplications() {
    pruneLocal();
    try { renderApplications(await list("applications")); } catch (_) {
      renderApplications(localData.applications || []);
    }
  }

  function renderAnnouncements(items) {
    const grid = $("#announcementGrid");
    const visible = items.slice(-3).reverse();
    if (!visible.length) {
      grid.innerHTML = `<article class="announcement-card"><span class="tag">Duyuru</span><h3>Yeni haberler yakında</h3><p>Takipte kal.</p></article>`;
      return;
    }
    grid.innerHTML = visible.map(item => `
      <article class="announcement-card">
        <span class="tag">${escapeHtml(item.category)}</span>
        <div><h3>${escapeHtml(item.title)}</h3><p>${escapeHtml(item.body)}</p><time>${formatDate(item.created_at)}</time></div>
      </article>
    `).join("");
  }
  async function refreshAnnouncements() {
    try { renderAnnouncements(await list("announcements")); } catch (_) { renderAnnouncements(localData.announcements || seed.announcements); }
  }

  async function renderStaff() {
    let items;
    try { items = await list("staff"); } catch (_) { items = localData.staff || seed.staff; }
    $("#staffGrid").innerHTML = items.map(item => `
      <article class="staff-card reveal visible">
        <div class="staff-head"><span class="staff-initial">${escapeHtml(initials(item.rank))}</span></div>
        <h3>${escapeHtml(item.rank)}</h3><span class="rank">Yetkili kadrosu</span><p>${escapeHtml(item.description)}</p>
      </article>
    `).join("");
  }

  async function refreshStatus() {
    try {
      const response = await fetch(`https://api.mcsrvstat.us/3/${encodeURIComponent("EkmekSmp3.aternos.me")}`, { cache:"no-store" });
      const data = await response.json();
      const online = Boolean(data.online);
      $("#statusDot").style.background = online ? "#83ad63" : "#c96b55";
      $("#statusDot").style.boxShadow = online ? "0 0 12px #83ad63" : "0 0 12px #c96b55";
      $("#statusText").textContent = online ? "Sunucu açık" : "Sunucu çevrimdışı";
      $("#statusLatency").textContent = online ? "7/24 aktif" : "Aternos bekleme";
      const count = data.players?.online || 0;
      $("#activePlayers").textContent = count;
      $("#playerCount").textContent = count;
    } catch (_) {
      $("#statusText").textContent = "Durum alınamadı";
      $("#statusDot").style.background = "#c99b55";
    }
  }

  const copyIp = async () => {
    try {
      await navigator.clipboard.writeText("EkmekSmp3.aternos.me");
      toast("Sunucu IP adresi kopyalandı.", "success");
    } catch (_) {
      const area = document.createElement("textarea");
      area.value = "EkmekSmp3.aternos.me";
      document.body.append(area); area.select(); document.execCommand("copy"); area.remove();
      toast("Sunucu IP adresi kopyalandı.", "success");
    }
  };

  $("#copyIp").addEventListener("click", copyIp);
  $$("[data-copy-ip]").forEach(button => button.addEventListener("click", copyIp));
  $("#menuButton").addEventListener("click", () => {
    const open = $("#mainNav").classList.toggle("open");
    $("#menuButton").setAttribute("aria-expanded", String(open));
  });
  $$("#mainNav a").forEach(link => link.addEventListener("click", () => $("#mainNav").classList.remove("open")));

  const supportModal = $("#supportModal");
  const reportModal = $("#reportModal");
  $$("[data-open-support]").forEach(button => button.addEventListener("click", () => supportModal.showModal()));
  $$("[data-open-report]").forEach(button => button.addEventListener("click", () => reportModal.showModal()));

  $("#applicationForm").addEventListener("input", event => {
    if (event.target.name === "minecraft_name" && event.target.value) {
      $("#composerAvatar").src = `https://mc-heads.net/avatar/${encodeURIComponent(event.target.value)}/64`;
    }
    const form = event.currentTarget;
    const exp = form.elements.experience.value.length;
    const reason = form.elements.reason.value.length;
    $("#applicationCharCount").textContent = `${exp + reason} / 900 karakter`;
  });
  $("#applicationForm").addEventListener("submit", async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const submit = form.querySelector('[type="submit"]');
    const last = hasSupabase ? null : [...localData.applications].sort((a,b) => new Date(b.created_at)-new Date(a.created_at))[0];
    if (!hasSupabase && last && Date.now() - new Date(last.created_at).getTime() < 60000) {
      toast("Çok sık başvuru gönderiyorsunuz. Biraz bekleyin.", "error"); return;
    }
    submit.disabled = true;
    const data = Object.fromEntries(new FormData(form).entries());
    data.status = "Beklemede";
    data.created_at = now();
    try {
      await insert("applications", data);
      form.reset();
      $("#composerAvatar").src = "https://mc-heads.net/avatar/Steve/64";
      $("#applicationCharCount").textContent = "0 / 900 karakter";
      await refreshApplications();
      toast("Başvurunuz yayınlandı.", "success");
      $("#applicationList").scrollTop = $("#applicationList").scrollHeight;
    } catch (error) {
      toast(error.message || "Başvuru gönderilemedi.", "error");
    } finally { submit.disabled = false; }
  });

  $("#supportForm").addEventListener("submit", async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const submit = form.querySelector('[type="submit"]');
    submit.disabled = true;
    try {
      const data = Object.fromEntries(new FormData(form).entries());
      data.status = "Beklemede";
      data.created_at = now();
      await insert("support", data);
      form.reset(); supportModal.close(); toast("Destek talebiniz yönetim ekibine gönderildi.", "success");
    } catch (error) { toast(error.message || "Talep gönderilemedi.", "error"); }
    submit.disabled = false;
  });
  $("#reportForm").addEventListener("submit", async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const submit = form.querySelector('[type="submit"]');
    submit.disabled = true;
    try {
      const data = Object.fromEntries(new FormData(form).entries());
      data.status = "Beklemede";
      data.created_at = now();
      await insert("reports", data);
      form.reset(); reportModal.close(); toast("Şikâyetiniz güvenli şekilde kaydedildi.", "success");
    } catch (error) { toast(error.message || "Şikâyet gönderilemedi.", "error"); }
    submit.disabled = false;
  });

  const observer = new IntersectionObserver(entries => {
    entries.forEach(entry => { if (entry.isIntersecting) entry.target.classList.add("visible"); });
  }, { threshold:.12 });
  $$(".reveal").forEach(element => observer.observe(element));

  const navObserver = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        $$("#mainNav a").forEach(link => link.classList.toggle("active", link.getAttribute("href") === `#${entry.target.id}`));
      }
    });
  }, { rootMargin:"-40% 0px -55%", threshold:0 });
  $$("main section[id]").forEach(section => navObserver.observe(section));

  async function requireAdmin() {
    if (!supabase) {
      $("#adminNote").textContent = "Demo sürümünde yönetim için Supabase URL ve anon anahtarını config.js dosyasına ekleyin.";
      $("#adminModal").showModal();
      return false;
    }
    const { data:{ session } } = await supabase.auth.getSession();
    if (!session) { $("#adminModal").showModal(); return false; }
    const { data:profile, error } = await supabase.from("profiles").select("is_admin").eq("id", session.user.id).maybeSingle();
    if (error || !profile?.is_admin) { toast("Bu hesap için yönetici yetkisi yok.", "error"); $("#adminModal").showModal(); return false; }
    openPanel();
    return true;
  }
  $("#adminModalClose").addEventListener("click", () => $("#adminModal").close());
  $("#adminLoginForm").addEventListener("submit", async event => {
    event.preventDefault();
    if (!supabase) return;
    const form = event.currentTarget;
    const button = form.querySelector("button");
    button.disabled = true;
    const values = Object.fromEntries(new FormData(form).entries());
    const { data, error } = await supabase.auth.signInWithPassword(values);
    if (error) { toast("Giriş bilgileri doğrulanamadı.", "error"); button.disabled=false; return; }
    const { data:profile } = await supabase.from("profiles").select("is_admin").eq("id", data.user.id).maybeSingle();
    if (!profile?.is_admin) { await supabase.auth.signOut(); toast("Bu hesapta yönetici yetkisi bulunmuyor.", "error"); button.disabled=false; return; }
    form.reset(); button.disabled=false; $("#adminModal").close(); openPanel();
  });
  window.addEventListener("hashchange", () => {
    if (location.hash === "#admin") requireAdmin();
  });
  $("#adminPanelClose").addEventListener("click", () => { $("#adminPanelModal").close(); history.replaceState(null,"",location.pathname); });
  $("#adminLogout").addEventListener("click", async () => {
    if (supabase) await supabase.auth.signOut();
    $("#adminPanelModal").close(); toast("Güvenli çıkış yapıldı.", "success");
  });

  async function openPanel() {
    $("#adminPanelModal").showModal();
    switchPanel("overview");
  }
  $$(".panel-tab").forEach(button => button.addEventListener("click", () => switchPanel(button.dataset.panelTab)));

  async function switchPanel(tab) {
    $$(".panel-tab").forEach(button => button.classList.toggle("active", button.dataset.panelTab === tab));
    const titles = { overview:"Genel bakış", applications:"Başvurular", support:"Destek talepleri", reports:"Şikâyetler", announcements:"Duyurular", staff:"Yetkililer" };
    $("#panelTitle").textContent = titles[tab];
    const content = $("#panelContent");
    content.innerHTML = `<div class="empty-state">Yükleniyor...</div>`;
    if (tab === "overview") {
      const [applications,support,reports,announcements,staff] = await Promise.all([
        list("applications").catch(()=>[]), list("support").catch(()=>[]), list("reports").catch(()=>[]), list("announcements").catch(()=>[]), list("staff").catch(()=>[])
      ]);
      content.innerHTML = `<div class="stat-grid">
        ${statCard("Başvurular",applications.length)}
        ${statCard("Destek talepleri",support.length)}
        ${statCard("Şikâyetler",reports.length)}
        ${statCard("Aktif duyuru",announcements.length)}
      </div><div class="panel-list">${applications.slice(-5).reverse().map(application => panelApplication(application)).join("") || `<div class="empty-state">Yeni başvuru yok.</div>`}</div>`;
      bindPanelActions();
    } else if (tab === "applications") {
      const items = await list("applications").catch(()=>[]);
      content.innerHTML = `<div class="panel-list">${items.slice().reverse().map(application => panelApplication(application)).join("") || `<div class="empty-state">Başvuru bulunmuyor.</div>`}</div>`;
      bindPanelActions();
    } else if (tab === "support") {
      const items = await list("support").catch(()=>[]);
      content.innerHTML = `<div class="panel-list ticket-list">${items.slice().reverse().map(item => panelTicket(item, "support")).join("") || `<div class="empty-state">Destek talebi bulunmuyor.</div>`}</div>`;
      bindPanelActions();
    } else if (tab === "reports") {
      const items = await list("reports").catch(()=>[]);
      content.innerHTML = `<div class="panel-list ticket-list">${items.slice().reverse().map(item => panelTicket(item, "reports")).join("") || `<div class="empty-state">Şikâyet bulunmuyor.</div>`}</div>`;
      bindPanelActions();
    } else if (tab === "announcements") {
      content.innerHTML = `<form class="panel-form" id="announcementPanelForm"><div class="form-row"><label>Başlık<input name="title" maxlength="100" required /></label><label>Kategori<select name="category"><option>Duyuru</option><option>Güncelleme</option><option>Etkinlik</option><option>Bakım</option></select></label></div><label>İçerik<textarea name="body" maxlength="500" required></textarea></label><button class="primary-button" type="submit">Duyuru yayınla</button></form><div class="panel-list" id="announcementPanelList"></div>`;
      refreshPanelAnnouncements();
      $("#announcementPanelForm").addEventListener("submit", async event => {
        event.preventDefault();
        const values = Object.fromEntries(new FormData(event.currentTarget).entries());
        await insert("announcements", values);
        event.currentTarget.reset(); refreshPanelAnnouncements(); refreshAnnouncements(); toast("Duyuru yayınlandı.","success");
      });
    } else if (tab === "staff") {
      content.innerHTML = `<form class="panel-form" id="staffPanelForm"><label>Rütbe<input name="rank" maxlength="30" required /></label><label>Görev açıklaması<textarea name="description" maxlength="160" required></textarea></label><button class="primary-button" type="submit">Yetkili ekle</button></form><div class="panel-list" id="staffPanelList"></div>`;
      refreshPanelStaff();
      $("#staffPanelForm").addEventListener("submit", async event => {
        event.preventDefault();
        const values = Object.fromEntries(new FormData(event.currentTarget).entries());
        values.minecraft_name = "";
        await insert("staff", values);
        event.currentTarget.reset(); refreshPanelStaff(); renderStaff(); toast("Yetkili eklendi.","success");
      });
    }
  }
  function statCard(label,value) { return `<article class="stat-card"><span>${label}</span><strong>${value}</strong></article>`; }
  function panelApplication(item) {
    return `<article class="panel-item"><div><strong>${escapeHtml(item.minecraft_name)} • ${escapeHtml(item.rank)}</strong><p>${escapeHtml(item.reason)}</p><small>${escapeHtml(item.status || "Beklemede")} • ${formatDate(item.created_at)}</small></div><small>${escapeHtml(item.age)} yaş • ${escapeHtml(item.activity)}</small><div class="panel-actions"><button type="button" data-status-id="${item.id}" data-status="Onaylandı">Onayla</button><button type="button" data-status-id="${item.id}" data-status="Reddedildi">Reddet</button><button type="button" class="danger" data-delete-table="applications" data-delete-id="${item.id}">Sil</button></div></article>`;
  }
  function panelTicket(item, table) {
    const isReport = table === "reports";
    const player = isReport ? item.reported_player : item.minecraft_name;
    const categoryLabel = isReport ? "Şikâyet edilen" : "Gönderen";
    const status = item.status || "Beklemede";
    const statusClass = status === "Çözüldü" ? "ticket-status resolved" : status === "İnceleniyor" ? "ticket-status reviewing" : "ticket-status";
    return `<article class="panel-ticket">
      <div class="ticket-header">
        <div><span>${categoryLabel}</span><strong>${escapeHtml(player)}</strong></div>
        <span class="${statusClass}">${escapeHtml(status)}</span>
      </div>
      <div class="ticket-fields">
        <div><span>Kategori</span><strong>${escapeHtml(item.category)}</strong></div>
        <div><span>Gönderim</span><strong>${formatDate(item.created_at)}</strong></div>
      </div>
      <p>${escapeHtml(item.description)}</p>
      <div class="panel-actions">
        ${item.evidence_url ? `<a href="${escapeHtml(item.evidence_url)}" target="_blank"><button type="button">Kanıtı aç</button></a>` : ""}
        <button type="button" data-ticket-status-table="${table}" data-ticket-status-id="${item.id}" data-ticket-status="İnceleniyor">İncele</button>
        <button type="button" data-ticket-status-table="${table}" data-ticket-status-id="${item.id}" data-ticket-status="Çözüldü">Çöz</button>
        <button type="button" class="danger" data-delete-table="${table}" data-delete-id="${item.id}">Sil</button>
      </div>
    </article>`;
  }
  function bindPanelActions() {
    $$("[data-status-id]").forEach(button => button.addEventListener("click", async () => {
      await update("applications", button.dataset.statusId, { status:button.dataset.status });
      refreshApplications(); switchPanel("applications"); toast("Başvuru durumu güncellendi.","success");
    }));
    $$("[data-ticket-status-id]").forEach(button => button.addEventListener("click", async () => {
      const table = button.dataset.ticketStatusTable;
      await update(table, button.dataset.ticketStatusId, { status:button.dataset.ticketStatus });
      switchPanel(table === "support" ? "support" : "reports");
      toast("Talep durumu güncellendi.","success");
    }));
    $$("[data-delete-table]").forEach(button => button.addEventListener("click", async () => {
      await remove(button.dataset.deleteTable, button.dataset.deleteId);
      const tab = button.closest(".panel-content").querySelector("[id]");
      switchPanel($(".panel-tab.active").dataset.panelTab);
      refreshApplications(); refreshAnnouncements(); renderStaff(); toast("Kayıt silindi.","success");
    }));
  }
  async function refreshPanelAnnouncements() {
    const items = await list("announcements").catch(()=>[]);
    $("#announcementPanelList").innerHTML = items.slice().reverse().map(item => `<article class="panel-item"><div><strong>${escapeHtml(item.title)}</strong><p>${escapeHtml(item.category)} • ${escapeHtml(item.body)}</p></div><small>${formatDate(item.created_at)}</small><div class="panel-actions"><button type="button" class="danger" data-delete-table="announcements" data-delete-id="${item.id}">Sil</button></div></article>`).join("") || `<div class="empty-state">Duyuru yok.</div>`;
    bindPanelActions();
  }
  async function refreshPanelStaff() {
    const items = await list("staff").catch(()=>[]);
    $("#staffPanelList").innerHTML = items.map(item => `<article class="panel-item"><div><strong>${escapeHtml(item.rank)}</strong><p>${escapeHtml(item.description)}</p></div><small>Yetkili</small><div class="panel-actions"><button type="button" class="danger" data-delete-table="staff" data-delete-id="${item.id}">Çıkar</button></div></article>`).join("") || `<div class="empty-state">Yetkili yok.</div>`;
    bindPanelActions();
  }

  if (supabase) {
    supabase.channel("ekmek-live-applications")
      .on("postgres_changes", { event:"*", schema:"public", table:"applications" }, refreshApplications)
      .on("postgres_changes", { event:"*", schema:"public", table:"announcements" }, refreshAnnouncements)
      .subscribe();
  }
  setInterval(() => { pruneLocal(); refreshApplications(); }, 60000);
  setInterval(refreshStatus, 300000);

  $("#year").textContent = new Date().getFullYear();
  refreshApplications();
  refreshAnnouncements();
  renderStaff();
  refreshStatus();
  if (location.hash === "#admin") requireAdmin();
})();
