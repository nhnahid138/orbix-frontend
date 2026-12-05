"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { api, errorMessage } from "../../../../lib/api";
import { blogImageUrl, formatBlogDate } from "../../../../lib/blog";

type BlogPostStatus = "draft" | "published";

type AdminBlogPost = {
  id: number;
  title: string;
  slug: string;
  excerpt: string | null;
  content?: string;
  coverImage: string | null;
  category: string;
  tags: string[];
  status: BlogPostStatus;
  author: string | null;
  publishedAt: string | null;
  createdAt: string;
};

type BlogForm = {
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  coverImage: string;
  category: string;
  tags: string;
  status: BlogPostStatus;
  author: string;
};

const emptyForm: BlogForm = {
  title: "",
  slug: "",
  excerpt: "",
  content: "",
  coverImage: "",
  category: "AI News",
  tags: "",
  status: "published",
  author: "",
};

function slugify(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 260);
}

export default function AdminBlogPage() {
  const [posts, setPosts] = useState<AdminBlogPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [form, setForm] = useState<BlogForm>(emptyForm);
  const [editing, setEditing] = useState<AdminBlogPost | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [slugTouched, setSlugTouched] = useState(false);

  const load = useCallback(() => {
    return api<{ items?: AdminBlogPost[] } | AdminBlogPost[]>("/blog?page=1&limit=100")
      .then((data) => setPosts(Array.isArray(data) ? data : data.items ?? []))
      .catch((e) => setError(errorMessage(e)))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  function update<K extends keyof BlogForm>(key: K, value: BlogForm[K]) {
    setForm((current) => {
      const next = { ...current, [key]: value };
      if (key === "title" && !editing && !slugTouched) next.slug = slugify(String(value));
      return next;
    });
    if (key === "slug") setSlugTouched(true);
  }

  function startCreate() {
    setEditing(null);
    setForm(emptyForm);
    setSlugTouched(false);
    setShowForm(true);
    setError("");
    setNotice("");
  }

  async function startEdit(post: AdminBlogPost) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const full = await api<AdminBlogPost>(`/blog/${encodeURIComponent(post.slug)}`);
      setEditing(full);
      setForm({
        title: full.title ?? "",
        slug: full.slug ?? "",
        excerpt: full.excerpt ?? "",
        content: full.content ?? "",
        coverImage: full.coverImage ?? "",
        category: full.category ?? "",
        tags: (full.tags ?? []).join(", "),
        status: full.status ?? "published",
        author: full.author ?? "",
      });
      setSlugTouched(true);
      setShowForm(true);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const title = form.title.trim();
      if (!title) throw new Error("Title is required.");
      const payload = {
        title,
        slug: form.slug.trim() || slugify(title),
        excerpt: form.excerpt.trim(),
        content: form.content,
        coverImage: form.coverImage.trim() || null,
        category: form.category.trim() || "News",
        tags: form.tags
          .split(",")
          .map((tag) => tag.trim())
          .filter(Boolean),
        status: form.status,
        author: form.author.trim() || null,
      };
      if (editing) {
        await api(`/blog/${editing.id}`, { method: "PATCH", body: JSON.stringify(payload) });
        setNotice(`Updated “${title}”.`);
      } else {
        await api("/blog", { method: "POST", body: JSON.stringify(payload) });
        setNotice(
          payload.status === "published"
            ? `Published “${title}”.`
            : `Saved “${title}” as a draft. Drafts are not shown in the list below.`,
        );
      }
      setShowForm(false);
      setEditing(null);
      await load();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function deletePost(post: AdminBlogPost) {
    if (!window.confirm(`Permanently delete “${post.title}”? This cannot be undone.`)) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await api(`/blog/${post.id}`, { method: "DELETE" });
      setPosts((current) => current.filter((entry) => entry.id !== post.id));
      if (editing?.id === post.id) {
        setEditing(null);
        setShowForm(false);
      }
      setNotice(`Deleted “${post.title}”.`);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  const filtered = posts.filter((post) =>
    JSON.stringify(post).toLowerCase().includes(search.toLowerCase()),
  );
  const coverPreview = blogImageUrl(form.coverImage.trim() || null);

  return (
    <div className="admin-page">
      <div className="admin-page-heading">
        <div>
          <small>CONTENT</small>
          <h1>Blog posts</h1>
          <p>Write, edit and remove posts on the Orbix blog.</p>
        </div>
        <button
          className="admin-primary"
          disabled={busy}
          onClick={() => (showForm ? setShowForm(false) : startCreate())}
        >
          {showForm ? "Close" : "＋ Add post"}
        </button>
      </div>
      {error && (
        <div className="inline-error" role="alert">
          {error}
        </div>
      )}
      {notice && <div className="inline-success">{notice}</div>}
      {showForm && (
        <form className="admin-create-form" onSubmit={submit}>
          <h2 className="span-two">{editing ? `Edit post · ${editing.title}` : "Add a blog post"}</h2>
          <label>
            Title
            <input
              value={form.title}
              onChange={(e) => update("title", e.target.value)}
              required
              minLength={1}
              maxLength={240}
            />
          </label>
          <label>
            URL slug
            <input
              value={form.slug}
              onChange={(e) => update("slug", e.target.value)}
              maxLength={260}
              placeholder="auto-generated from the title"
            />
          </label>
          <label>
            Category
            <input
              value={form.category}
              onChange={(e) => update("category", e.target.value)}
              maxLength={80}
              list="blog-category-suggestions"
            />
            <datalist id="blog-category-suggestions">
              <option value="AI News" />
              <option value="Phone News" />
              <option value="News" />
            </datalist>
          </label>
          <label>
            Status
            <select
              value={form.status}
              onChange={(e) => update("status", e.target.value as BlogPostStatus)}
            >
              <option value="published">Published</option>
              <option value="draft">Draft</option>
            </select>
          </label>
          <label className="span-two">
            Excerpt
            <textarea
              value={form.excerpt}
              onChange={(e) => update("excerpt", e.target.value)}
              rows={2}
              required
              minLength={1}
              maxLength={600}
            />
          </label>
          <label className="span-two">
            Content
            <textarea
              value={form.content}
              onChange={(e) => update("content", e.target.value)}
              rows={12}
              required
              minLength={1}
            />
          </label>
          <label className="span-two">
            Cover image URL or path
            <input
              value={form.coverImage}
              onChange={(e) => update("coverImage", e.target.value)}
              maxLength={2048}
              placeholder="https://… or /media/blog/example.jpg"
            />
          </label>
          {coverPreview && (
            <div className="span-two">
              <img
                src={coverPreview}
                alt="Cover preview"
                style={{ maxWidth: 320, borderRadius: 12 }}
              />
            </div>
          )}
          <label>
            Author
            <input
              value={form.author}
              onChange={(e) => update("author", e.target.value)}
              maxLength={120}
            />
          </label>
          <label>
            Tags (comma separated)
            <input
              value={form.tags}
              onChange={(e) => update("tags", e.target.value)}
              placeholder="AI, Phones, Bangladesh"
            />
          </label>
          <div className="span-two" style={{ display: "flex", gap: 10 }}>
            <button disabled={busy} className="admin-primary">
              {busy ? "Saving…" : editing ? "Save changes" : "Publish post"}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setShowForm(false);
                setEditing(null);
              }}
            >
              Cancel
            </button>
          </div>
          <p className="span-two" style={{ margin: 0 }}>
            Drafts are saved on the server but do not appear in the list below or on the website
            until they are published.
          </p>
        </form>
      )}
      <div className="admin-table-tools">
        <label>
          ⌕{" "}
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search this list"
          />
        </label>
        <span>{filtered.length} records</span>
      </div>
      <div className="admin-table-wrap">
        {loading ? (
          <div className="admin-loading">Loading blog posts…</div>
        ) : (
          <table className="admin-table">
            <thead>
              <tr>
                <th>TITLE</th>
                <th>SLUG</th>
                <th>CATEGORY</th>
                <th>STATUS</th>
                <th>PUBLISHED</th>
                <th>ACTIONS</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((post) => (
                <tr key={post.id}>
                  <td>
                    <span className="admin-product-name">
                      {post.coverImage ? (
                        <img
                          className="admin-list-image"
                          src={blogImageUrl(post.coverImage) ?? undefined}
                          alt={post.title}
                        />
                      ) : (
                        <span className="admin-list-image admin-image-empty">No image</span>
                      )}
                      {post.title}
                    </span>
                  </td>
                  <td>{post.slug}</td>
                  <td>{post.category}</td>
                  <td>{post.status === "draft" ? "Draft" : "Published"}</td>
                  <td>{formatBlogDate(post.publishedAt ?? post.createdAt) || "—"}</td>
                  <td>
                    <div className="row-actions">
                      <button type="button" disabled={busy} onClick={() => startEdit(post)}>
                        Edit
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        className="remove-link"
                        onClick={() => deletePost(post)}
                      >
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {!loading && !filtered.length && <div className="admin-empty">Nothing here yet.</div>}
      </div>
      <div className="admin-note">
        This list shows published posts only — the blog API has no admin list for drafts, so a
        post saved as a draft will not appear here until it is published.
      </div>
    </div>
  );
}
