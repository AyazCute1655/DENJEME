(() => {
  "strict";

  const CONFIG = window.EKMek_CONFIG || {};
  const hasSupabase = Boolean(CONFIG.supabaseUrl && CONFIG.supabaseAnonKey);
  const supabase = hasSupabase ? window.supabase.createClient(CONFIG.supabaseUrl, CONFIG.supabaseAnonKey) : null;
  const $ = (selector, scope = document) => scope.querySelector(selector);
  const $$ = (selector, scope = document) => [...scope.querySelectorAll(selector)];
  const storageKey = "ekmek-smp-data-v1";
  const now = () => new Date().toISOString();
  const communityTables = new Set(["applications", "support", "reports", "community_comments"]);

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
      if (communityTables.has(table)) {
        const { error } = await supabase.from(table).insert(item);
        if (error) throw error;
        return null;
      }
      const { data, error } = await supabase.from(table).insert(item).select().single();
      if (error) throw error;
      return data;
    }
    if (communityTables.has(table)) throw new Error("Kalıcı gönderiler için Supabase bağlantısı gerekli.");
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

  async function ensureCommunitySession() {
    if (!supabase) throw new Error("Kalıcı gönderiler için Supabase bağlantısı gerekli.");
    const { data: { session }, error: sessionError } = await supabase.auth.getSession();
    if (sessionError) throw sessionError;
    if (session) return session;
    const { data, error } = await supabase.auth.signInAnonymously();
    if (error) throw new Error("Otomatik kullanıcı hesabı oluşturulamadı. Supabase'de anonim giriş açık olmalı.");
    return data.session;
  }

  const hasPublicPersonalInfo = value =>
    /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(value) ||
    /(^|[^0-9])([0-9]{1,3}\.){3}[0-9]{1,3}([^0-9]|$)/.test(value) ||
    /(^|[^0-9])[+]?[0-9][0-9 ()-]{6,}[0-9]([^0-9]|$)/.test(value);

  function statusClass(status) {
    if (status === "Çözüldü" || status === "Kabul Edildi") return "community-status resolved";
    if (status === "İnceleniyor") return "community-status reviewing";
    if (status === "Reddedildi") return "community-status rejected";
    return "community-status pending";
  }

  function renderCommunityPost(post, comments) {
    const isApplication = post.post_type === "applications";
    const isReport = post.post_type === "reports";
    const details = isApplication
      ? `<div class="community-details"><span><b>Minecraft</b>${escapeHtml(post.player_name)}</span><span><b>Yaş</b>${escapeHtml(post.age)}</span><span><b>Aktiflik</b>${escapeHtml(post.activity)}</span></div><p><b>Deneyim:</b> ${escapeHtml(post.experience)}</p>`
      : isReport ? `<p class="reported-player"><b>Şikâyet edilen:</b> ${escapeHtml(post.reported_player)}</p>` : "";
    const commentCards = comments.map(comment => `
      <article class="community-comment">
        <div class="comment-meta"><strong>${escapeHtml(comment.author_name)}</strong>${comment.is_staff ? `<span class="staff-badge">Yetkili</span>` : ""}<time>${formatDate(comment.created_at)}</time></div>
        <p>${escapeHtml(comment.body)}</p>
      </article>`).join("");
    return `<article class="community-post">
      <header class="community-post-header">
        <div class="community-author"><span class="author-avatar">${escapeHtml(initials(post.author_name))}</span><div><strong>${escapeHtml(post.author_name)}</strong><time>${formatDate(post.created_at)}</time></div></div>
        <span class="${statusClass(post.status)}">${escapeHtml(post.status)}</span>
      </header>
      <div class="community-post-body">
        <span class="community-category">${escapeHtml(post.category)}${post.title && post.title !== post.category ? ` · ${escapeHtml(post.title)}` : ""}</span>
        ${details}
        <p>${escapeHtml(post.body)}</p>
        ${isApplication && post.reason !== post.body ? `<p><b>Neden:</b> ${escapeHtml(post.reason)}</p>` : ""}
      </div>
      <section class="post-comments">
        <header><strong>Yorumlar</strong><span>${comments.length}</span></header>
        <div class="comment-list">${commentCards || `<p class="no-comments">Henüz yorum yok.</p>`}</div>
        <form class="comment-form" data-post-type="${escapeHtml(post.post_type)}" data-post-id="${escapeHtml(post.id)}">
          <label class="sr-only" for="comment-${escapeHtml(post.id)}">Yorum yaz</label>
          <textarea id="comment-${escapeHtml(post.id)}" name="body" maxlength="1000" required placeholder="Yorumunu yaz..." rows="2"></textarea>
          <button class="secondary-button" type="submit">Yorum yap <span>↗</span></button>
        </form>
      </section>
    </article>`;
  }

  function renderCommunityFeed(element, posts, comments, type) {
    const items = posts.filter(post => post.post_type === type);
    if (!items.length) {
      element.innerHTML = `<div class="empty-state"><div><strong>Henüz gönderi yok</strong><br><small>Yeni bir gönderi oluşturarak konuşmayı başlat.</small></div></div>`;
      return;
    }
    element.innerHTML = items.map(post => renderCommunityPost(
      post,
      comments.filter(comment => comment.post_type === type && comment.post_id === post.id)
    )).join("");
  }

  async function fetchAllCommunityRows(view, order) {
    const rows = [];
    for (let offset = 0; ; offset += 500) {
      const { data, error } = await supabase.from(view).select("*")
        .order(order, { ascending:false }).range(offset, offset + 499);
      if (error) throw error;
      rows.push(...(data || []));
      if (!data || data.length < 500) return rows;
    }
  }

  async function refreshCommunityFeeds() {
    const feeds = [$("#applicationList"), $("#supportFeed"), $("#reportFeed")];
    if (!supabase) {
      feeds.forEach(feed => { feed.innerHTML = `<div class="empty-state"><div><strong>Veritabanı bağlantısı gerekli</strong><br><small>Gönderiler kalıcı olarak saklanabilmesi için Supabase ayarı yapılmalıdır.</small></div></div>`; });
      return;
    }
    try {
      const drafts = new Map($$(".comment-form").map(form => [
        `${form.dataset.postType}:${form.dataset.postId}`,
        form.elements.body.value
      ]));
      const { error: sessionError } = await supabase.auth.getSession();
      if (sessionError) throw sessionError;
      const [orderedPosts, comments] = await Promise.all([
        fetchAllCommunityRows("community_public_posts", "created_at"),
        fetchAllCommunityRows("community_public_comments", "created_at")
      ]);
      renderCommunityFeed($("#applicationList"), orderedPosts, comments, "applications");
      renderCommunityFeed($("#supportFeed"), orderedPosts, comments, "support");
      renderCommunityFeed($("#reportFeed"), orderedPosts, comments, "reports");
      $$(".comment-form").forEach(form => {
        form.elements.body.value = drafts.get(`${form.dataset.postType}:${form.dataset.postId}`) || "";
      });
      bindCommentForms();
    } catch (error) {
      feeds.forEach(feed => { feed.innerHTML = `<div class="empty-state"><div><strong>Gönderiler yüklenemedi</strong><br><small>${escapeHtml(error.message || "Veritabanı bağlantısı kontrol edilemedi.")}</small></div></div>`; });
    }
  }

  function bindCommentForms() {
    $$(".comment-form").forEach(form => form.addEventListener("submit", async event => {
      event.preventDefault();
      const button = form.querySelector('[type="submit"]');
      const body = form.elements.body.value.trim();
      if (!body) return toast("Yorum boş olamaz.", "error");
      if (hasPublicPersonalInfo(body)) return toast("Yorumda e-posta, telefon veya IP adresi paylaşmayın.", "error");
      button.disabled = true;
      try {
        await ensureCommunitySession();
        await insert("community_comments", {
          post_type:form.dataset.postType,
          post_id:form.dataset.postId,
          body
        });
        form.reset();
        await refreshCommunityFeeds();
        toast("Yorumunuz eklendi.", "success");
      } catch (error) {
        toast(error.message || "Yorum gönderilemedi.", "error");
      } finally { button.disabled = false; }
    }));
  }

  function refreshApplications() {
    pruneLocal();
    refreshCommunityFeeds();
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
  $$("[data-toggle-composer]").forEach(button => button.addEventListener("click", () => {
    const form = $(`#${button.dataset.toggleComposer}`);
    form.hidden = !form.hidden;
    if (!form.hidden) form.scrollIntoView({ behavior:"smooth", block:"center" });
  }));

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
    const values = Object.fromEntries(new FormData(form).entries());
    if (!values.experience.trim() || !values.reason.trim()) return toast("Başvuru alanları boş olamaz.", "error");
    if (hasPublicPersonalInfo(`${values.experience} ${values.reason}`)) return toast("Başvuruda e-posta, telefon veya IP adresi paylaşmayın.", "error");
    submit.disabled = true;
    try {
      await ensureCommunitySession();
      await insert("applications", values);
      form.reset();
      form.hidden = true;
      $("#composerAvatar").src = "https://mc-heads.net/avatar/Steve/64";
      $("#applicationCharCount").textContent = "0 / 900 karakter";
      await refreshApplications();
      toast("Başvurunuz yayınlandı.", "success");
    } catch (error) {
      toast(error.message || "Başvuru gönderilemedi.", "error");
    } finally { submit.disabled = false; }
  });

  $("#supportForm").addEventListener("submit", async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const submit = form.querySelector('[type="submit"]');
    const values = Object.fromEntries(new FormData(form).entries());
    if (!values.description.trim()) return toast("Mesaj boş olamaz.", "error");
    if (hasPublicPersonalInfo(values.description)) return toast("Mesajda e-posta, telefon veya IP adresi paylaşmayın.", "error");
    values.evidence_url = values.evidence_url.trim() || null;
    submit.disabled = true;
    try {
      await ensureCommunitySession();
      await insert("support", values);
      form.reset(); supportModal.close(); await refreshCommunityFeeds(); toast("Destek mesajınız yayınlandı.", "success");
    } catch (error) { toast(error.message || "Talep gönderilemedi.", "error"); }
    finally { submit.disabled = false; }
  });
  $("#reportForm").addEventListener("submit", async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const submit = form.querySelector('[type="submit"]');
    const values = Object.fromEntries(new FormData(form).entries());
    if (!values.description.trim() || !values.reported_player.trim()) return toast("Şikâyet alanları boş olamaz.", "error");
    if (hasPublicPersonalInfo(values.description)) return toast("Şikâyette e-posta, telefon veya IP adresi paylaşmayın.", "error");
    values.evidence_url = values.evidence_url.trim() || null;
    submit.disabled = true;
    try {
      await ensureCommunitySession();
      await insert("reports", values);
      form.reset(); reportModal.close(); await refreshCommunityFeeds(); toast("Şikâyetiniz yayınlandı.", "success");
    } catch (error) { toast(error.message || "Şikâyet gönderilemedi.", "error"); }
    finally { submit.disabled = false; }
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
    const status = item.status || "Beklemede";
    return `<article class="panel-item"><div><strong>${escapeHtml(item.author_name || item.minecraft_name)} • ${escapeHtml(item.minecraft_name)} • ${escapeHtml(item.rank)}</strong><p>${escapeHtml(item.reason)}</p><small>${escapeHtml(status)} • ${formatDate(item.created_at)}</small></div><small>${escapeHtml(item.age)} yaş • ${escapeHtml(item.activity)}</small><div class="panel-actions"><button type="button" data-status-id="${item.id}" data-status="Beklemede">Beklemede</button><button type="button" data-status-id="${item.id}" data-status="Kabul Edildi">Kabul et</button><button type="button" data-status-id="${item.id}" data-status="Reddedildi">Reddet</button><button type="button" class="danger" data-delete-table="applications" data-delete-id="${item.id}">Sil</button></div></article>`;
  }
  function panelTicket(item, table) {
    const isReport = table === "reports";
    const player = isReport ? item.reported_player : item.minecraft_name;
    const status = item.status || (isReport ? "Beklemede" : "Açık");
    const ticketStatusClass = status === "Çözüldü" ? "ticket-status resolved" : status === "İnceleniyor" ? "ticket-status reviewing" : "ticket-status";
    const statusActions = isReport
      ? ["Beklemede", "İnceleniyor", "Çözüldü"]
      : ["Açık", "İnceleniyor", "Çözüldü"];
    return `<article class="panel-ticket">
      <div class="ticket-header">
        <div><span>${isReport ? "Şikâyet edilen" : "Gönderen"} · ${escapeHtml(formatDate(item.created_at))}</span><strong>${escapeHtml(item.author_name || player)}${isReport ? ` → ${escapeHtml(player)}` : ""}</strong></div>
        <span class="${ticketStatusClass}">${escapeHtml(status)}</span>
      </div>
      <div class="ticket-fields">
        <div><span>Kategori</span><strong>${escapeHtml(item.category)}</strong></div>
        <div><span>Gönderi durumu</span><strong>${escapeHtml(status)}</strong></div>
      </div>
      <p>${escapeHtml(item.description)}</p>
      <div class="panel-actions">
        ${item.evidence_url ? `<a href="${escapeHtml(item.evidence_url)}" target="_blank" rel="noopener noreferrer"><button type="button">Özel kanıtı aç</button></a>` : ""}
        ${statusActions.map(value => `<button type="button" data-ticket-status-table="${table}" data-ticket-status-id="${item.id}" data-ticket-status="${value}">${value}</button>`).join("")}
        <button type="button" class="danger" data-delete-table="${table}" data-delete-id="${item.id}">Sil</button>
      </div>
    </article>`;
  }
  function bindPanelActions() {
    $$("[data-status-id]").forEach(button => button.addEventListener("click", async () => {
      try {
        await update("applications", button.dataset.statusId, { status:button.dataset.status });
        refreshApplications(); switchPanel("applications"); toast("Başvuru durumu güncellendi.","success");
      } catch (error) { toast(error.message || "Başvuru durumu değiştirilemedi.", "error"); }
    }));
    $$("[data-ticket-status-id]").forEach(button => button.addEventListener("click", async () => {
      const table = button.dataset.ticketStatusTable;
      try {
        await update(table, button.dataset.ticketStatusId, { status:button.dataset.ticketStatus });
        refreshCommunityFeeds();
        switchPanel(table === "support" ? "support" : "reports");
        toast("Talep durumu güncellendi.","success");
      } catch (error) { toast(error.message || "Talep durumu değiştirilemedi.", "error"); }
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
      .on("postgres_changes", { event:"*", schema:"public", table:"announcements" }, refreshAnnouncements)
      .subscribe();
  }
  setInterval(() => { pruneLocal(); refreshCommunityFeeds(); }, 30000);
  setInterval(refreshStatus, 300000);

  $("#year").textContent = new Date().getFullYear();
  refreshApplications();
  refreshAnnouncements();
  renderStaff();
  refreshStatus();
  if (location.hash === "#admin") requireAdmin();
})();
