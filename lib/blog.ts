export type BlogPostSummary = {
  id: number | string;
  title: string;
  slug: string;
  excerpt: string | null;
  coverImage: string | null;
  category: string;
  tags: string[];
  publishedAt: string | null;
};

export type BlogPost = BlogPostSummary & {
  content: string;
};

export const BLOG_CATEGORIES = [
  { value: "", label: "All" },
  { value: "ai-news", label: "AI News" },
  { value: "phone-news", label: "Phone News" },
] as const;

export function blogCategoryLabel(category: string): string {
  const match = BLOG_CATEGORIES.find((item) => item.value === category);
  if (match && match.value) return match.label;
  return category
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function blogImageUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  if (/^https?:\/\//i.test(value) || value.startsWith("data:")) return value;
  const base = process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "");
  if (value.startsWith("/")) return base ? base + value : value;
  return value;
}

type BlogListResult = {
  items?: BlogPostSummary[];
  total?: number;
  page?: number;
  limit?: number;
};

function apiBase(): string | null {
  const base = process.env.NEXT_PUBLIC_API_URL;
  return base ? base.replace(/\/$/, "") : null;
}

export async function getBlogPosts(category?: string): Promise<BlogPostSummary[]> {
  const base = apiBase();
  if (!base) return [];
  try {
    const params = new URLSearchParams({ page: "1", limit: "48" });
    if (category) params.set("category", category);
    const response = await fetch(`${base}/api/v1/blog?${params}`, { cache: "no-store" });
    if (!response.ok) return [];
    const data = (await response.json()) as BlogListResult | BlogPostSummary[];
    const items = Array.isArray(data) ? data : data.items ?? [];
    return items.map((post) => ({ ...post, coverImage: blogImageUrl(post.coverImage) }));
  } catch {
    return [];
  }
}

export async function getBlogPost(slug: string): Promise<BlogPost | null> {
  const base = apiBase();
  if (!base) return null;
  try {
    const response = await fetch(`${base}/api/v1/blog/${encodeURIComponent(slug)}`, { cache: "no-store" });
    if (!response.ok) return null;
    const post = (await response.json()) as BlogPost;
    return { ...post, coverImage: blogImageUrl(post.coverImage) };
  } catch {
    return null;
  }
}

export function formatBlogDate(value: string | null | undefined): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" }).format(date);
}
