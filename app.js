const state = {
  viewerId: Number(localStorage.getItem('viewerId')) || 1,
  users: [],
  posts: [],
  filteredUserId: null
};

const els = {
  viewerSelect: document.querySelector('#viewerSelect'),
  currentProfile: document.querySelector('#currentProfile'),
  peopleList: document.querySelector('#peopleList'),
  feed: document.querySelector('#feed'),
  postForm: document.querySelector('#postForm'),
  postContent: document.querySelector('#postContent'),
  postCounter: document.querySelector('#postCounter'),
  profileForm: document.querySelector('#profileForm'),
  profileName: document.querySelector('#profileName'),
  profileHandle: document.querySelector('#profileHandle'),
  profileBio: document.querySelector('#profileBio'),
  showAllPosts: document.querySelector('#showAllPosts'),
  postTemplate: document.querySelector('#postTemplate')
};

async function api(path, options = {}) {
  const response = await fetch(path, {
    headers: { 'Content-Type': 'application/json' },
    ...options
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Request failed.');
  }
  return data;
}

function formatTime(value) {
  return new Intl.RelativeTimeFormat('en', { numeric: 'auto' }).format(
    Math.round((new Date(value).getTime() - Date.now()) / 60000),
    'minute'
  );
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function getViewer() {
  return state.users.find((user) => user.id === state.viewerId) || state.users[0];
}

async function load() {
  const data = await api(`/api/bootstrap?viewerId=${state.viewerId}`);
  state.viewerId = data.viewerId;
  state.users = data.users;
  state.posts = data.posts;
  localStorage.setItem('viewerId', String(state.viewerId));
  render();
}

function render() {
  renderViewerSelect();
  renderCurrentProfile();
  renderPeople();
  renderFeed();
}

function renderViewerSelect() {
  els.viewerSelect.innerHTML = state.users
    .map((user) => `<option value="${user.id}" ${user.id === state.viewerId ? 'selected' : ''}>${user.name}</option>`)
    .join('');
}

function renderCurrentProfile() {
  const viewer = getViewer();
  if (!viewer) return;

  els.currentProfile.innerHTML = `
    <div class="profile-summary">
      <div class="profile-main">
        <span class="avatar">${escapeHtml(viewer.avatar)}</span>
        <div>
          <p class="name">${escapeHtml(viewer.name)}</p>
          <p class="handle">@${escapeHtml(viewer.handle)}</p>
        </div>
      </div>
      <p>${escapeHtml(viewer.bio || 'No bio yet.')}</p>
      <div class="stats">
        <div class="stat"><strong>${viewer.postCount}</strong><span>Posts</span></div>
        <div class="stat"><strong>${viewer.followerCount}</strong><span>Followers</span></div>
        <div class="stat"><strong>${viewer.followingCount}</strong><span>Following</span></div>
      </div>
    </div>
  `;
}

function renderPeople() {
  els.peopleList.innerHTML = state.users
    .map((user) => {
      const isViewer = user.id === state.viewerId;
      return `
        <article class="people-card">
          <button class="avatar" type="button" data-user="${user.id}">${escapeHtml(user.avatar)}</button>
          <div>
            <p class="name">${escapeHtml(user.name)}</p>
            <p class="handle">@${escapeHtml(user.handle)} · ${user.followerCount} followers</p>
          </div>
          ${
            isViewer
              ? '<button class="secondary" type="button" disabled>You</button>'
              : `<button type="button" data-follow="${user.id}">${user.isFollowing ? 'Following' : 'Follow'}</button>`
          }
        </article>
      `;
    })
    .join('');
}

function renderFeed() {
  const posts = state.filteredUserId
    ? state.posts.filter((post) => post.userId === state.filteredUserId)
    : state.posts;

  els.showAllPosts.hidden = !state.filteredUserId;

  if (!posts.length) {
    els.feed.innerHTML = '<div class="empty">No posts to show.</div>';
    return;
  }

  els.feed.innerHTML = '';
  posts.forEach((post) => els.feed.appendChild(createPostNode(post)));
}

function createPostNode(post) {
  const node = els.postTemplate.content.firstElementChild.cloneNode(true);
  node.querySelectorAll('.user-link').forEach((button) => {
    button.dataset.user = post.user.id;
  });
  node.querySelector('.avatar').textContent = post.user.avatar;
  node.querySelector('.name-link').textContent = post.user.name;
  node.querySelector('.post-meta').textContent = `@${post.user.handle} · ${formatTime(post.createdAt)}`;
  node.querySelector('.post-content').textContent = post.content;

  const likeButton = node.querySelector('.like-button');
  likeButton.textContent = `${post.likedByViewer ? 'Liked' : 'Like'} · ${post.likeCount}`;
  likeButton.classList.toggle('active', post.likedByViewer);
  likeButton.dataset.like = post.id;

  node.querySelector('.comment-count').textContent = `${post.commentCount} comments`;
  node.querySelector('.comments').innerHTML = post.comments
    .map(
      (comment) => `
        <div class="comment">
          <strong>${escapeHtml(comment.user.name)}</strong>
          <p>${escapeHtml(comment.content)}</p>
        </div>
      `
    )
    .join('');

  const form = node.querySelector('.comment-form');
  form.dataset.post = post.id;
  return node;
}

function replacePost(updatedPost) {
  state.posts = state.posts.map((post) => (post.id === updatedPost.id ? updatedPost : post));
  renderFeed();
}

els.viewerSelect.addEventListener('change', async (event) => {
  state.viewerId = Number(event.target.value);
  state.filteredUserId = null;
  await load();
});

els.postContent.addEventListener('input', () => {
  els.postCounter.textContent = `${els.postContent.value.length} / 280`;
});

els.postForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const content = els.postContent.value.trim();
  if (!content) return;

  const data = await api('/api/posts', {
    method: 'POST',
    body: JSON.stringify({ viewerId: state.viewerId, content })
  });

  state.posts.unshift(data.post);
  els.postContent.value = '';
  els.postCounter.textContent = '0 / 280';
  state.filteredUserId = null;
  await load();
});

els.profileForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const data = await api('/api/users', {
    method: 'POST',
    body: JSON.stringify({
      name: els.profileName.value,
      handle: els.profileHandle.value,
      bio: els.profileBio.value
    })
  });

  state.viewerId = data.user.id;
  state.filteredUserId = null;
  els.profileForm.reset();
  await load();
});

els.peopleList.addEventListener('click', async (event) => {
  const followId = event.target.dataset.follow;
  const userId = event.target.dataset.user;

  if (followId) {
    const data = await api(`/api/users/${followId}/follow`, {
      method: 'POST',
      body: JSON.stringify({ viewerId: state.viewerId })
    });
    state.users = data.users;
    render();
  }

  if (userId) {
    state.filteredUserId = Number(userId);
    renderFeed();
  }
});

els.feed.addEventListener('click', async (event) => {
  const likeId = event.target.dataset.like;
  const userId = event.target.dataset.user;

  if (likeId) {
    const data = await api(`/api/posts/${likeId}/like`, {
      method: 'POST',
      body: JSON.stringify({ viewerId: state.viewerId })
    });
    replacePost(data.post);
  }

  if (userId) {
    state.filteredUserId = Number(userId);
    renderFeed();
  }
});

els.feed.addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.target.closest('.comment-form');
  if (!form) return;

  const input = form.querySelector('input');
  const content = input.value.trim();
  if (!content) return;

  const data = await api(`/api/posts/${form.dataset.post}/comments`, {
    method: 'POST',
    body: JSON.stringify({ viewerId: state.viewerId, content })
  });
  input.value = '';
  replacePost(data.post);
});

els.showAllPosts.addEventListener('click', () => {
  state.filteredUserId = null;
  renderFeed();
});

load().catch((error) => {
  els.feed.innerHTML = `<div class="empty">${escapeHtml(error.message)}</div>`;
});
