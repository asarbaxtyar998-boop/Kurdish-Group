const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const state = {
  supabase: null,
  user: null,
  profile: null,
  posts: [],
  members: [],
  selectedImage: null,
  mode: "login",
  channel: null,
  drawerChannel: null,
};

function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[char]);
}

function safeImageUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.href : "";
  } catch {
    return "";
  }
}

function avatarMarkup(profile, extraClass = "") {
  const name = profile?.display_name || profile?.username || "ک";
  const image = safeImageUrl(profile?.avatar_url);
  const style = image ? ` style="background-image:url('${escapeHtml(image)}')"` : "";
  return `<span class="avatar ${extraClass}"${style}>${image ? "" : escapeHtml(name.slice(0, 1))}</span>`;
}

function formatTime(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("ckb-IQ", { dateStyle: "medium", timeStyle: "short" }).format(date);
}

function toast(message, error = false) {
  const item = document.createElement("div");
  item.className = `toast${error ? " error" : ""}`;
  item.textContent = message;
  $("#toast-region").append(item);
  window.setTimeout(() => item.remove(), 4200);
}

function explainError(error, fallback) {
  console.error(error);
  const message = error?.message || fallback;
  if (/fetch|network|failed to load/i.test(message)) {
    return "پەیوەندی بە خزمەتگوزارییەکەوە نەکرا. ئینتەرنێت و ڕێکخستنەکانت بپشکنە.";
  }
  if (/row-level security|permission denied/i.test(message)) {
    return "دەسەڵاتی ئەم کارە نییە. ڕێکخستنی Supabase بپشکنە.";
  }
  return message;
}

function requireSupabase() {
  if (!state.supabase) {
    toast("سەرەتا ڕێکخستنی Supabase لە config.js تەواو بکە.", true);
    return false;
  }
  return true;
}

function requireUser() {
  if (!state.user) {
    openAuth("signup");
    toast("بۆ بەکارهێنانی ئەم تایبەتمەندییە، هەژمارێک دروست بکە.");
    return false;
  }
  return true;
}

function setLoadingButton(button, loading, label) {
  button.disabled = loading;
  if (loading) {
    button.dataset.originalText = button.innerHTML;
    button.textContent = label;
  } else if (button.dataset.originalText) {
    button.innerHTML = button.dataset.originalText;
    delete button.dataset.originalText;
  }
}

function syncProfile() {
  const loggedIn = Boolean(state.user);
  $("#login-button").classList.toggle("hidden", loggedIn);
  $("#signup-button").classList.toggle("hidden", loggedIn);
  $("#profile-button").classList.toggle("hidden", !loggedIn);
  const profile = state.profile;
  const name = profile?.display_name || "ئەندام";
  $("#header-name").textContent = name;
  $("#header-avatar").textContent = name.slice(0, 1);
  $("#summary-name").textContent = loggedIn ? name : "بەخێربێیت";
  $("#summary-handle").textContent = loggedIn ? `@${profile?.username || ""}` : "بەشێک بە لە کۆمەڵگەکە";
  $("#summary-action").textContent = loggedIn ? "پڕۆفایلی خۆت ببینە ←" : "چوونەژوورەوە بۆ دەستپێکردن ←";
  $("#composer-avatar").textContent = loggedIn ? name.slice(0, 1) : "ک";
  $("#header-avatar").style.backgroundImage = safeImageUrl(profile?.avatar_url) ? `url("${safeImageUrl(profile.avatar_url)}")` : "";
  $("#summary-avatar").style.backgroundImage = safeImageUrl(profile?.avatar_url) ? `url("${safeImageUrl(profile.avatar_url)}")` : "";
  $("#composer-avatar").style.backgroundImage = safeImageUrl(profile?.avatar_url) ? `url("${safeImageUrl(profile.avatar_url)}")` : "";
  $("#composer-hint").classList.toggle("hidden", loggedIn);
  $("#summary-avatar").textContent = loggedIn ? name.slice(0, 1) : "ک";
  $("#composer-avatar").textContent = loggedIn ? name.slice(0, 1) : "ک";
  $("#header-avatar").textContent = loggedIn ? name.slice(0, 1) : "ک";
  updateComposerButton();
}

async function loadProfile() {
  if (!state.user) {
    state.profile = null;
    syncProfile();
    return;
  }
  const { data, error } = await state.supabase.from("profiles").select("*").eq("id", state.user.id).single();
  if (error) throw error;
  state.profile = data;
  syncProfile();
}

function showConfigurationHint() {
  $("#feed-list").innerHTML = `<div class="empty-state panel"><div><strong>وێبسایتەکە ئامادەیە ✨</strong><p>بۆ چالاککردنی ئەکاونت، پۆست و چات، پڕۆژەی Supabase دروست بکە، <code>supabase/schema.sql</code> جێبەجێ بکە و کلیلی گشتییەکەت لە <code>config.js</code> دابنێ.</p></div></div>`;
  $("#active-members").innerHTML = `<span class="muted">بۆ بینینی ئەندامان Supabase ڕێکبخە.</span>`;
}

async function loadPosts() {
  if (!state.supabase) return showConfigurationHint();
  $("#feed-list").innerHTML = `<div class="loading-card panel"><span class="loader"></span><span>پۆستەکان بار دەکرێن...</span></div>`;
  const { data, error } = await state.supabase.from("posts")
    .select("*, profiles(id,username,display_name,avatar_url), likes(user_id), comments(id,body,created_at,user_id,profiles(id,display_name,username,avatar_url))")
    .order("created_at", { ascending: false }).limit(40);
  if (error) {
    $("#feed-list").innerHTML = `<div class="empty-state panel">کێشە لە بارکردنی پۆستەکان: ${escapeHtml(explainError(error, "هەڵەیەک ڕوویدا."))}</div>`;
    return;
  }
  state.posts = data || [];
  renderPosts();
}

function renderPosts() {
  const list = $("#feed-list");
  if (!state.posts.length) {
    list.innerHTML = `<div class="empty-state panel"><div><strong>هێشتا هیچ پۆستێک نییە.</strong><p>یەکەم کەس بە وێنە یان نووسین هاوبەشی بکە.</p></div></div>`;
    return;
  }
  list.innerHTML = state.posts.map((post, index) => {
    const author = post.profiles || {};
    const likes = post.likes || [];
    const comments = post.comments || [];
    const liked = likes.some((like) => like.user_id === state.user?.id);
    const image = safeImageUrl(post.image_url);
    const canDelete = state.user && (state.user.id === post.user_id || state.profile?.role === "admin");
    return `<article class="post-card panel" data-post-id="${escapeHtml(post.id)}" style="animation-delay:${Math.min(index, 6) * 35}ms">
      <header class="post-header">${avatarMarkup(author)}<div class="post-author"><strong>${escapeHtml(author.display_name || "ئەندام")}</strong><small>@${escapeHtml(author.username || "")}</small></div><time class="post-time">${escapeHtml(formatTime(post.created_at))}</time>
      ${canDelete ? `<button class="post-menu" data-delete-post="${escapeHtml(post.id)}" aria-label="سڕینەوەی پۆست">⋯</button>` : ""}</header>
      ${post.body ? `<p class="post-body">${escapeHtml(post.body)}</p>` : ""}
      ${image ? `<img class="post-image" src="${escapeHtml(image)}" alt="وێنەی هاوبەشکراو" loading="lazy">` : ""}
      <div class="post-stats"><span>${likes.length} لایک</span><span>${comments.length} کۆمێنت</span></div>
      <div class="post-actions"><button class="${liked ? "liked" : ""}" data-like-post="${escapeHtml(post.id)}">${liked ? "♥ لایکت کرد" : "♡ لایک"} (${likes.length})</button><button data-toggle-comments="${escapeHtml(post.id)}">◌ کۆمێنت (${comments.length})</button></div>
      <div class="comment-area hidden" id="comments-${escapeHtml(post.id)}">
        <div class="comment-list">${comments.map((comment) => `<div class="comment-item">${avatarMarkup(comment.profiles)}<div class="comment-bubble"><strong>${escapeHtml(comment.profiles?.display_name || "ئەندام")}</strong>${escapeHtml(comment.body)}</div></div>`).join("")}</div>
        <form class="comment-form" data-comment-form="${escapeHtml(post.id)}"><input maxlength="1000" required placeholder="کۆمێنتێک بنووسە..." aria-label="کۆمێنت"><button type="submit">ناردن</button></form>
      </div>
    </article>`;
  }).join("");
}

function updateComposerButton() {
  const text = $("#post-text").value.trim();
  $("#publish-post").disabled = !(state.user && (text || state.selectedImage));
}

async function loadMembers() {
  if (!state.supabase) return;
  const { data, error } = await state.supabase.from("profiles")
    .select("id,username,display_name,avatar_url,role,created_at").order("created_at", { ascending: false }).limit(30);
  if (error) {
    $("#active-members").innerHTML = `<span class="muted">نەتوانرا ئەندامان باربکرێن.</span>`;
    console.error(error);
    return;
  }
  state.members = data || [];
  $("#active-members").innerHTML = state.members.slice(0, 5).map((member) => `
    <div class="member-row">${avatarMarkup(member)}<div><strong>${escapeHtml(member.display_name)}</strong><small>@${escapeHtml(member.username)}</small></div></div>`).join("") || `<span class="muted">هێشتا ئەندامێک نییە.</span>`;
}

async function loadNotifications() {
  if (!state.user) {
    toast("بۆ بینینی ئاگادارکردنەوەکان بچۆ ژوورەوە.");
    openAuth("login");
    return;
  }
  const { data, error } = await state.supabase.from("notifications")
    .select("id,kind,post_id,created_at,read_at,profiles!notifications_actor_id_fkey(display_name)")
    .order("created_at", { ascending: false }).limit(40);
  if (error) return toast(explainError(error, "نەتوانرا ئاگادارکردنەوەکان باربکرێن."), true);
  const notifications = data || [];
  const unread = notifications.filter((item) => !item.read_at);
  $("#notification-dot").classList.toggle("hidden", unread.length === 0);
  const rows = notifications.map((item) => {
    const actor = item.profiles?.display_name || "ئەندامێک";
    const action = item.kind === "like" ? "پۆستەکەت لایک کرد." : "کۆمێنتێکی لەسەر پۆستەکەت نووسی.";
    return `<div class="notification-item ${item.read_at ? "" : "unread"}"><span class="notification-symbol">${item.kind === "like" ? "♥" : "◌"}</span><p><strong>${escapeHtml(actor)}</strong> ${action}<small>${escapeHtml(formatTime(item.created_at))}</small></p></div>`;
  }).join("");
  openDrawer("ئاگادارکردنەوەکان", `<div>${rows || `<div class="empty-state">هێشتا ئاگادارکردنەوەیەکت نییە.</div>`}</div>`);
  if (unread.length) {
    const { error: updateError } = await state.supabase.from("notifications")
      .update({ read_at: new Date().toISOString() }).in("id", unread.map((item) => item.id));
    if (updateError) console.error(updateError);
    $("#notification-dot").classList.add("hidden");
  }
}

function openAuth(mode = "login") {
  if (!requireSupabase()) return;
  state.mode = mode;
  const signup = mode === "signup";
  $("#modal-title").textContent = signup ? "بە کۆمەڵگەکە بگەڕێوە" : "بەخێربێیتەوە";
  $("#modal-intro").textContent = signup ? "هەژمارێک دروست بکە و بەشێک بە لە کۆمەڵگەکە." : "بۆ بەردەوامبوون، زانیارییەکانت بنووسە.";
  $$(".signup-only").forEach((item) => item.classList.toggle("hidden", !signup));
  $("#auth-name").required = signup;
  $("#auth-password").autocomplete = signup ? "new-password" : "current-password";
  $("#auth-submit").innerHTML = signup ? "دروستکردنی هەژمار ←" : "چوونەژوورەوە ←";
  $("#auth-switch").innerHTML = signup
    ? `پێشتر هەژمارت هەیە؟ <button type="button" class="text-button" id="auth-toggle">چوونەژوورەوە</button>`
    : `هێشتا هەژمارت نییە؟ <button type="button" class="text-button" id="auth-toggle">خۆت تۆمار بکە</button>`;
  $("#auth-error").classList.add("hidden");
  $("#modal-backdrop").classList.remove("hidden");
  $("#auth-toggle").addEventListener("click", () => openAuth(signup ? "login" : "signup"), { once: true });
  window.setTimeout(() => $("#auth-email").focus(), 50);
}

function closeModal() {
  $("#modal-backdrop").classList.add("hidden");
  $("#auth-form").reset();
}

function openDrawer(title, content) {
  closeDrawer();
  $("#drawer-title").textContent = title;
  $("#drawer-content").innerHTML = content;
  $("#drawer").classList.remove("hidden");
  $("#drawer-backdrop").classList.remove("hidden");
}

function closeDrawer() {
  if (state.drawerChannel) {
    state.supabase?.removeChannel(state.drawerChannel);
    state.drawerChannel = null;
  }
  $("#drawer").classList.add("hidden");
  $("#drawer-backdrop").classList.add("hidden");
}

async function openMembers() {
  if (!state.supabase) return toast("بۆ بینینی لیستی ئەندامان، Supabase ڕێکبخە.");
  await loadMembers();
  const isAdmin = state.profile?.role === "admin";
  const content = `<div class="member-list">${state.members.map((member) => `
    <div class="member-row">${avatarMarkup(member)}<div><strong>${escapeHtml(member.display_name)}</strong><small>@${escapeHtml(member.username)} · ${escapeHtml(formatTime(member.created_at))}</small></div>
    ${member.role === "admin" ? `<span class="admin-tag">ئەدمین</span>` : ""}
    ${isAdmin && member.id !== state.user?.id ? `<button class="text-button" data-role-member="${escapeHtml(member.id)}" data-role="${member.role}">${member.role === "admin" ? "لابردنی ئەدمین" : "کردنە ئەدمین"}</button>` : ""}
  </div>`).join("") || `<div class="empty-state">هێشتا ئەندامێک نییە.</div>`}</div>`;
  openDrawer(isAdmin ? "ئەندامان و بەڕێوەبەرایەتی" : "ئەندامانی کۆمەڵگە", content);
}

async function openProfile() {
  if (!requireUser()) return;
  const profile = state.profile;
  openDrawer("پڕۆفایلی ئەندام", `<form id="profile-form" class="profile-form">
    ${avatarMarkup(profile)}
    <label for="profile-display-name">ناوی پیشاندان</label><input id="profile-display-name" maxlength="60" required value="${escapeHtml(profile.display_name || "")}">
    <label for="profile-bio">دەربارەی خۆت</label><textarea id="profile-bio" maxlength="240" rows="3" placeholder="خۆت بە کورتی بناسێنە">${escapeHtml(profile.bio || "")}</textarea>
    <label for="profile-avatar">وێنەی پڕۆفایل (هەڵبژاردەیی)</label><input id="profile-avatar" type="file" accept="image/*">
    <p class="form-hint">ناوی بەکارهێنەر: @${escapeHtml(profile.username)}</p>
    <button class="button button-primary" type="submit">پاشەکەوتکردن</button>
    ${profile.role === "admin" ? `<button class="button button-outline" id="admin-view-members" type="button">بەڕێوەبردنی ئەندامان</button>` : ""}
    <button class="button button-outline" id="logout-button" type="button">دەرچوون لە هەژمار</button>
  </form>`);
}

async function saveProfile(event) {
  event.preventDefault();
  if (!requireUser()) return;
  const form = event.currentTarget;
  const button = $("button[type=submit]", form);
  setLoadingButton(button, true, "پاشەکەوت دەکرێت...");
  let avatarUrl = state.profile.avatar_url;
  const file = $("#profile-avatar").files[0];
  try {
    if (file) avatarUrl = await uploadImage(file);
    const { error } = await state.supabase.from("profiles").update({
      display_name: $("#profile-display-name").value.trim(),
      bio: $("#profile-bio").value.trim(),
      avatar_url: avatarUrl,
    }).eq("id", state.user.id);
    if (error) throw error;
    await loadProfile();
    closeDrawer();
    await loadMembers();
    toast("پڕۆفایلەکەت نوێکرایەوە.");
  } catch (error) {
    toast(explainError(error, "نەتوانرا پڕۆفایلەکەت پاشەکەوت بکرێت."), true);
  } finally {
    setLoadingButton(button, false);
  }
}

async function uploadImage(file) {
  if (!file.type.startsWith("image/") || file.size > 5 * 1024 * 1024) {
    throw new Error("وێنە دەبێت کەمتر بێت لە ٥ مێگابایت.");
  }
  const extension = file.name.split(".").pop().toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
  const path = `${state.user.id}/${crypto.randomUUID()}.${extension}`;
  const { data, error } = await state.supabase.storage.from("community-images").upload(path, file, {
    cacheControl: "3600", upsert: false, contentType: file.type,
  });
  if (error) throw error;
  return state.supabase.storage.from("community-images").getPublicUrl(data.path).data.publicUrl;
}

async function publishPost() {
  if (!requireUser()) return;
  const body = $("#post-text").value.trim();
  if (!body && !state.selectedImage) return;
  const button = $("#publish-post");
  setLoadingButton(button, true, "بڵاودەکرێتەوە...");
  try {
    let imageUrl = null;
    if (state.selectedImage) imageUrl = await uploadImage(state.selectedImage);
    const { error } = await state.supabase.from("posts").insert({
      user_id: state.user.id, body, image_url: imageUrl,
    });
    if (error) throw error;
    $("#post-text").value = "";
    $("#post-text").classList.add("hidden");
    $("#image-input").value = "";
    state.selectedImage = null;
    $("#image-preview").classList.add("hidden");
    updateComposerButton();
    await loadPosts();
    toast("پۆستەکەت بڵاوکرایەوە.");
  } catch (error) {
    toast(explainError(error, "نەتوانرا پۆستەکەت بڵاو بکرێتەوە."), true);
  } finally {
    setLoadingButton(button, false);
    updateComposerButton();
  }
}

async function toggleLike(postId) {
  if (!requireUser()) return;
  const post = state.posts.find((item) => item.id === postId);
  const liked = post?.likes?.some((like) => like.user_id === state.user.id);
  const result = liked
    ? await state.supabase.from("likes").delete().eq("post_id", postId).eq("user_id", state.user.id)
    : await state.supabase.from("likes").insert({ post_id: postId, user_id: state.user.id });
  if (result.error) return toast(explainError(result.error, "نەتوانرا لایک بگۆڕدرێت."), true);
  await loadPosts();
}

async function addComment(event, postId) {
  event.preventDefault();
  if (!requireUser()) return;
  const input = $("input", event.currentTarget);
  const body = input.value.trim();
  if (!body) return;
  const { error } = await state.supabase.from("comments").insert({
    post_id: postId, user_id: state.user.id, body,
  });
  if (error) return toast(explainError(error, "نەتوانرا کۆمێنتەکەت بنێردرێت."), true);
  await loadPosts();
  $(`#comments-${CSS.escape(postId)}`)?.classList.remove("hidden");
}

async function deletePost(postId) {
  if (!requireUser() || !window.confirm("دڵنیایت لە سڕینەوەی ئەم پۆستە؟")) return;
  const { error } = await state.supabase.from("posts").delete().eq("id", postId);
  if (error) return toast(explainError(error, "نەتوانرا پۆستەکە بسڕدرێتەوە."), true);
  state.posts = state.posts.filter((post) => post.id !== postId);
  renderPosts();
  toast("پۆستەکە سڕدرایەوە.");
}

async function openChat() {
  if (!requireUser()) return;
  const { data, error } = await state.supabase.from("messages")
    .select("id,body,user_id,created_at,profiles(id,display_name,username,avatar_url)")
    .order("created_at", { ascending: false }).limit(60);
  if (error) return toast(explainError(error, "نەتوانرا چات باربکرێت."), true);
  const messages = (data || []).reverse();
  const markup = `<div class="chat-messages">${messages.map(chatMessageMarkup).join("") || `<div class="empty-state">گفتوگۆکە بەتاڵە؛ یەکەم پەیام بنێرە.</div>`}</div>
    <form class="drawer-form" id="chat-form"><input id="chat-input" maxlength="1000" required placeholder="پەیامەکەت بنووسە..." autocomplete="off"><button type="submit" aria-label="ناردنی پەیام">↑</button></form>`;
  openDrawer("گفتوگۆی گشتی", markup);
  const messagesNode = $(".chat-messages");
  if (messagesNode) messagesNode.scrollTop = messagesNode.scrollHeight;
  state.drawerChannel = state.supabase.channel(`messages-${state.user.id}`)
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, async (payload) => {
      if (payload.new.user_id === state.user.id) return;
      const { data: messageProfile } = await state.supabase.from("profiles")
        .select("id,display_name,username,avatar_url").eq("id", payload.new.user_id).single();
      const currentMessages = $(".chat-messages");
      if (!currentMessages || !messageProfile) return;
      currentMessages.insertAdjacentHTML("beforeend", chatMessageMarkup({ ...payload.new, profiles: messageProfile }));
      currentMessages.scrollTop = currentMessages.scrollHeight;
    }).subscribe();
}

function chatMessageMarkup(message) {
  return `<div class="drawer-message">${avatarMarkup(message.profiles)}<div class="drawer-message-body"><strong>${escapeHtml(message.profiles?.display_name || "ئەندام")}</strong>${escapeHtml(message.body)}<small>${escapeHtml(formatTime(message.created_at))}</small></div></div>`;
}

async function sendChatMessage(event) {
  event.preventDefault();
  const input = $("#chat-input");
  const body = input.value.trim();
  if (!body) return;
  const { data, error } = await state.supabase.from("messages")
    .insert({ user_id: state.user.id, body })
    .select("id,body,user_id,created_at,profiles(id,display_name,username,avatar_url)").single();
  if (error) return toast(explainError(error, "نەتوانرا پەیامەکەت بنێردرێت."), true);
  $(".chat-messages")?.insertAdjacentHTML("beforeend", chatMessageMarkup(data));
  $(".chat-messages").scrollTop = $(".chat-messages").scrollHeight;
  input.value = "";
}

async function toggleMemberRole(button) {
  const newRole = button.dataset.role === "admin" ? "member" : "admin";
  const { error } = await state.supabase.from("profiles").update({ role: newRole }).eq("id", button.dataset.roleMember);
  if (error) return toast(explainError(error, "نەتوانرا ڕۆڵی ئەندام بگۆڕدرێت."), true);
  toast(newRole === "admin" ? "ئەندامەکە بوو بە ئەدمین." : "ڕۆڵی ئەدمین لابرا.");
  await openMembers();
}

async function logout() {
  const { error } = await state.supabase.auth.signOut();
  if (error) return toast(explainError(error, "نەتوانرا لە هەژمارەکەت بچیتە دەرەوە."), true);
  closeDrawer();
  toast("بە سەرکەوتوویی چوویتە دەرەوە.");
}

function navigate(view) {
  $$(".nav-link, .mobile-nav button[data-view]").forEach((link) => link.classList.toggle("active", link.dataset.view === view));
  if (view === "members") openMembers();
  if (view === "chat") openChat();
  if (view === "home") window.scrollTo({ top: $("#feed").offsetTop - 84, behavior: "smooth" });
}

function attachEvents() {
  $("#login-button").addEventListener("click", () => openAuth("login"));
  $("#signup-button").addEventListener("click", () => openAuth("signup"));
  $("#hero-join").addEventListener("click", () => openAuth("signup"));
  $("#community-join").addEventListener("click", () => openAuth("signup"));
  $("#summary-action").addEventListener("click", () => state.user ? openProfile() : openAuth("login"));
  $("#profile-button").addEventListener("click", openProfile);
  $("#mobile-profile").addEventListener("click", () => state.user ? openProfile() : openAuth("login"));
  $("#notifications-button").addEventListener("click", loadNotifications);
  $("#quick-notifications").addEventListener("click", loadNotifications);
  $("#composer-prompt").addEventListener("click", () => {
    if (!requireUser()) return;
    $("#post-text").classList.remove("hidden");
    $("#post-text").focus();
  });
  $("#mobile-create").addEventListener("click", () => {
    if (!requireUser()) return;
    $("#post-text").classList.remove("hidden");
    $("#post-text").focus();
    window.scrollTo({ top: $("#composer").offsetTop - 90, behavior: "smooth" });
  });
  $("#post-text").addEventListener("input", updateComposerButton);
  $("#publish-post").addEventListener("click", publishPost);
  $("#refresh-feed").addEventListener("click", loadPosts);
  $("#attach-image").addEventListener("click", () => {
    if (!requireUser()) return;
    $("#image-input").click();
  });
  $("#image-input").addEventListener("change", (event) => {
    const [file] = event.target.files;
    if (!file) return;
    if (!file.type.startsWith("image/") || file.size > 5 * 1024 * 1024) {
      event.target.value = "";
      return toast("تەنها وێنەی کەمتر لە ٥ مێگابایت ڕێگەپێدراوە.", true);
    }
    state.selectedImage = file;
    $("#image-name").textContent = file.name;
    $("#image-preview").classList.remove("hidden");
    $("#post-text").classList.remove("hidden");
    updateComposerButton();
  });
  $("#remove-image").addEventListener("click", () => {
    state.selectedImage = null;
    $("#image-input").value = "";
    $("#image-preview").classList.add("hidden");
    updateComposerButton();
  });
  $("#modal-close").addEventListener("click", closeModal);
  $("#modal-backdrop").addEventListener("click", (event) => {
    if (event.target === $("#modal-backdrop")) closeModal();
  });
  $("#auth-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!requireSupabase()) return;
    const button = $("#auth-submit");
    setLoadingButton(button, true, "تکایە چاوەڕێ بکە...");
    $("#auth-error").classList.add("hidden");
    const email = $("#auth-email").value.trim();
    const password = $("#auth-password").value;
    let result;
    if (state.mode === "signup") {
      const displayName = $("#auth-name").value.trim();
      result = await state.supabase.auth.signUp({
        email, password, options: { data: { display_name: displayName } },
      });
    } else {
      result = await state.supabase.auth.signInWithPassword({ email, password });
    }
    setLoadingButton(button, false);
    if (result.error) {
      $("#auth-error").textContent = explainError(result.error, "کێشەیەک لە چوونەژوورەوە ڕوویدا.");
      $("#auth-error").classList.remove("hidden");
      return;
    }
    if (state.mode === "signup" && !result.data.session) {
      closeModal();
      toast("هەژمارەکەت دروست بوو. ئیمەیڵەکەت بپشکنە بۆ پشتڕاستکردنەوە.");
      return;
    }
    closeModal();
    toast(state.mode === "signup" ? "بەخێربێیت بۆ کوردش گروپ!" : "بە سەرکەوتوویی چوویتە ژوورەوە.");
  });
  $("#drawer-close").addEventListener("click", closeDrawer);
  $("#drawer-backdrop").addEventListener("click", closeDrawer);
  $("#drawer-content").addEventListener("submit", (event) => {
    if (event.target.id === "profile-form") return saveProfile(event);
    if (event.target.id === "chat-form") return sendChatMessage(event);
    const postId = event.target.dataset.commentForm;
    if (postId) return addComment(event, postId);
  });
  $("#drawer-content").addEventListener("click", (event) => {
    if (event.target.id === "logout-button") logout();
    if (event.target.id === "admin-view-members") openMembers();
    const roleButton = event.target.closest("[data-role-member]");
    if (roleButton) toggleMemberRole(roleButton);
  });
  $("#feed-list").addEventListener("click", (event) => {
    const like = event.target.closest("[data-like-post]");
    if (like) toggleLike(like.dataset.likePost);
    const comments = event.target.closest("[data-toggle-comments]");
    if (comments) $(`#comments-${CSS.escape(comments.dataset.toggleComments)}`)?.classList.toggle("hidden");
    const remove = event.target.closest("[data-delete-post]");
    if (remove) deletePost(remove.dataset.deletePost);
  });
  $$("[data-view]").forEach((button) => button.addEventListener("click", () => navigate(button.dataset.view)));
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      closeModal();
      closeDrawer();
    }
  });
}

async function initialize() {
  attachEvents();
  const url = window.KG_SUPABASE_URL?.trim();
  const key = window.KG_SUPABASE_ANON_KEY?.trim();
  if (!url || !key) {
    showConfigurationHint();
    syncProfile();
    return;
  }
  try {
    const { createClient } = await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm");
    state.supabase = createClient(url, key, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    });
    const { data: { session }, error } = await state.supabase.auth.getSession();
    if (error) throw error;
    state.user = session?.user || null;
    await loadProfile();
    await Promise.all([loadPosts(), loadMembers()]);
    state.supabase.auth.onAuthStateChange((_event, sessionUpdate) => {
      window.setTimeout(async () => {
        state.user = sessionUpdate?.user || null;
        try {
          await loadProfile();
          await Promise.all([loadPosts(), loadMembers()]);
        } catch (profileError) {
          toast(explainError(profileError, "نەتوانرا زانیارییەکانی هەژمار باربکرێن."), true);
        }
      }, 0);
    });
    state.channel = state.supabase.channel("community-updates")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "posts" }, () => {
        window.setTimeout(() => loadPosts(), 500);
      })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications" }, (payload) => {
        if (payload.new.user_id === state.user?.id) $("#notification-dot").classList.remove("hidden");
      }).subscribe();
  } catch (error) {
    $("#feed-list").innerHTML = `<div class="empty-state panel">کێشە لە پەیوەستبوون بە Supabase: ${escapeHtml(explainError(error, "ڕێکخستنەکان بپشکنە."))}</div>`;
    console.error(error);
  }
}

initialize();
