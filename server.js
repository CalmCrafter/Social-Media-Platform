const express = require('express');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const DATA_DIR = path.join(__dirname, 'data');
const DB_PATH = path.join(DATA_DIR, 'db.json');

const initialData = {
  users: [
    {
      id: 1,
      name: 'Maya Chen',
      handle: 'maya',
      bio: 'Frontend intern building tiny products and documenting the process.',
      avatar: 'MC'
    },
    {
      id: 2,
      name: 'Arjun Rao',
      handle: 'arjun',
      bio: 'Express.js, databases, and clean API contracts.',
      avatar: 'AR'
    },
    {
      id: 3,
      name: 'Sofia Lee',
      handle: 'sofia',
      bio: 'Design systems, coffee notes, and weekend prototypes.',
      avatar: 'SL'
    }
  ],
  posts: [
    {
      id: 1,
      userId: 1,
      content: 'Finished the first version of my social media UI today. The hardest part was keeping the feed simple.',
      createdAt: new Date(Date.now() - 1000 * 60 * 45).toISOString()
    },
    {
      id: 2,
      userId: 2,
      content: 'A small JSON database can still model users, posts, comments, follows, and likes clearly when the app scope is tiny.',
      createdAt: new Date(Date.now() - 1000 * 60 * 150).toISOString()
    }
  ],
  comments: [
    {
      id: 1,
      postId: 1,
      userId: 3,
      content: 'The compose panel feels focused. Nice progress.',
      createdAt: new Date(Date.now() - 1000 * 60 * 32).toISOString()
    }
  ],
  likes: [
    { userId: 2, postId: 1 },
    { userId: 3, postId: 1 },
    { userId: 1, postId: 2 }
  ],
  follows: [
    { followerId: 1, followingId: 2 },
    { followerId: 1, followingId: 3 },
    { followerId: 2, followingId: 1 }
  ],
  counters: {
    users: 4,
    posts: 3,
    comments: 2
  }
};

function ensureDatabase() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  if (!fs.existsSync(DB_PATH)) {
    fs.writeFileSync(DB_PATH, JSON.stringify(initialData, null, 2));
  }
}

function readDb() {
  ensureDatabase();
  return JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
}

function writeDb(db) {
  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2));
}

function nextId(db, collection) {
  const id = db.counters[collection];
  db.counters[collection] += 1;
  return id;
}

function publicUser(db, user, viewerId) {
  const followerCount = db.follows.filter((follow) => follow.followingId === user.id).length;
  const followingCount = db.follows.filter((follow) => follow.followerId === user.id).length;
  const postCount = db.posts.filter((post) => post.userId === user.id).length;
  const isFollowing = db.follows.some(
    (follow) => follow.followerId === viewerId && follow.followingId === user.id
  );

  return {
    ...user,
    followerCount,
    followingCount,
    postCount,
    isFollowing
  };
}

function serializePost(db, post, viewerId) {
  const user = db.users.find((item) => item.id === post.userId);
  const comments = db.comments
    .filter((comment) => comment.postId === post.id)
    .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt))
    .map((comment) => ({
      ...comment,
      user: db.users.find((item) => item.id === comment.userId)
    }));

  return {
    ...post,
    user,
    comments,
    likeCount: db.likes.filter((like) => like.postId === post.id).length,
    commentCount: comments.length,
    likedByViewer: db.likes.some((like) => like.userId === viewerId && like.postId === post.id)
  };
}

function getViewerId(req) {
  const viewerId = Number(req.query.viewerId || req.body.viewerId || 1);
  return Number.isInteger(viewerId) ? viewerId : 1;
}

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.get('/api/bootstrap', (req, res) => {
  const db = readDb();
  const viewerId = getViewerId(req);
  const viewer = db.users.find((user) => user.id === viewerId) || db.users[0];

  res.json({
    viewerId: viewer.id,
    users: db.users.map((user) => publicUser(db, user, viewer.id)),
    posts: db.posts
      .slice()
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .map((post) => serializePost(db, post, viewer.id))
  });
});

app.get('/api/users/:id', (req, res) => {
  const db = readDb();
  const viewerId = getViewerId(req);
  const user = db.users.find((item) => item.id === Number(req.params.id));

  if (!user) {
    return res.status(404).json({ error: 'User not found.' });
  }

  res.json({
    user: publicUser(db, user, viewerId),
    posts: db.posts
      .filter((post) => post.userId === user.id)
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .map((post) => serializePost(db, post, viewerId))
  });
});

app.post('/api/users', (req, res) => {
  const db = readDb();
  const name = String(req.body.name || '').trim();
  const handle = String(req.body.handle || '').trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
  const bio = String(req.body.bio || '').trim();

  if (!name || !handle) {
    return res.status(400).json({ error: 'Name and handle are required.' });
  }

  if (db.users.some((user) => user.handle === handle)) {
    return res.status(409).json({ error: 'That handle is already taken.' });
  }

  const user = {
    id: nextId(db, 'users'),
    name,
    handle,
    bio,
    avatar: name
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0])
      .join('')
      .toUpperCase()
  };

  db.users.push(user);
  writeDb(db);
  res.status(201).json({ user: publicUser(db, user, user.id) });
});

app.post('/api/posts', (req, res) => {
  const db = readDb();
  const viewerId = getViewerId(req);
  const content = String(req.body.content || '').trim();

  if (!db.users.some((user) => user.id === viewerId)) {
    return res.status(404).json({ error: 'User not found.' });
  }

  if (!content) {
    return res.status(400).json({ error: 'Post content is required.' });
  }

  const post = {
    id: nextId(db, 'posts'),
    userId: viewerId,
    content,
    createdAt: new Date().toISOString()
  };

  db.posts.push(post);
  writeDb(db);
  res.status(201).json({ post: serializePost(db, post, viewerId) });
});

app.post('/api/posts/:id/comments', (req, res) => {
  const db = readDb();
  const viewerId = getViewerId(req);
  const postId = Number(req.params.id);
  const content = String(req.body.content || '').trim();

  if (!db.posts.some((post) => post.id === postId)) {
    return res.status(404).json({ error: 'Post not found.' });
  }

  if (!db.users.some((user) => user.id === viewerId)) {
    return res.status(404).json({ error: 'User not found.' });
  }

  if (!content) {
    return res.status(400).json({ error: 'Comment content is required.' });
  }

  const comment = {
    id: nextId(db, 'comments'),
    postId,
    userId: viewerId,
    content,
    createdAt: new Date().toISOString()
  };

  db.comments.push(comment);
  writeDb(db);
  res.status(201).json({ post: serializePost(db, db.posts.find((post) => post.id === postId), viewerId) });
});

app.post('/api/posts/:id/like', (req, res) => {
  const db = readDb();
  const viewerId = getViewerId(req);
  const postId = Number(req.params.id);

  if (!db.posts.some((post) => post.id === postId)) {
    return res.status(404).json({ error: 'Post not found.' });
  }

  const index = db.likes.findIndex((like) => like.userId === viewerId && like.postId === postId);
  if (index >= 0) {
    db.likes.splice(index, 1);
  } else {
    db.likes.push({ userId: viewerId, postId });
  }

  writeDb(db);
  res.json({ post: serializePost(db, db.posts.find((post) => post.id === postId), viewerId) });
});

app.post('/api/users/:id/follow', (req, res) => {
  const db = readDb();
  const viewerId = getViewerId(req);
  const followingId = Number(req.params.id);

  if (viewerId === followingId) {
    return res.status(400).json({ error: 'You cannot follow yourself.' });
  }

  if (!db.users.some((user) => user.id === viewerId) || !db.users.some((user) => user.id === followingId)) {
    return res.status(404).json({ error: 'User not found.' });
  }

  const index = db.follows.findIndex(
    (follow) => follow.followerId === viewerId && follow.followingId === followingId
  );

  if (index >= 0) {
    db.follows.splice(index, 1);
  } else {
    db.follows.push({ followerId: viewerId, followingId });
  }

  writeDb(db);
  res.json({
    users: db.users.map((user) => publicUser(db, user, viewerId))
  });
});

app.listen(PORT, () => {
  ensureDatabase();
  console.log(`Mini social app running at http://localhost:${PORT}`);
});
